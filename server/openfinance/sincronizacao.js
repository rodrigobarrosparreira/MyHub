// Sincronização das transações com o Open Finance (Meu Pluggy).
//
// De tempos em tempos (e quando o app pede), o servidor busca no Pluggy os
// lançamentos da conta corrente e do cartão de cada banco configurado,
// converte para o formato do app e grava com importarTransacoes, a mesma
// função da importação do CSV. Cada transação do Pluggy tem um ID fixo, então
// buscar o mesmo período de novo não duplica nada.
//
// O Open Finance não é em tempo real: o Pluggy atualiza os dados uma vez por
// dia e os bancos mandam com alguns dias de atraso. Por isso cada rodada
// busca de novo os últimos dias (JANELA_DE_REVISAO_DIAS), para pegar o que
// chegou atrasado.
//
// Para não somar duas vezes o mesmo gasto, o servidor guarda a partir de que
// data cada origem (conta, cartão) vem do Open Finance. Antes dessa data
// valem os CSVs já importados; depois dela, só o Open Finance (o CSV do mesmo
// período é ignorado na importação, ver rotas/financas.js).

import { importarTransacoes } from "../repositorios/financas.js";
import * as repositorio from "../repositorios/sincronizacao.js";
import { converterTransacao, ORIGEM_POR_SUBTIPO } from "./converter.js";

/** Quantos dias para trás cada rodada revisa, contados do último sucesso. */
export const JANELA_DE_REVISAO_DIAS = 30;

/** Sem CSV nenhum, a primeira sincronização traz este número de meses (o mês atual incluído). */
export const MESES_NA_PRIMEIRA_VEZ = 6;

/** Intervalo da sincronização automática. O Pluggy atualiza 1 vez por dia; 6 h basta. */
export const INTERVALO_PADRAO_MS = 6 * 60 * 60 * 1000;

/** Situações de conexão do Pluggy que pedem uma nova autorização no Meu Pluggy. */
const PRECISA_RECONECTAR = ["LOGIN_ERROR", "OUTDATED", "WAITING_USER_INPUT", "WAITING_USER_ACTION"];

/** Código COMPE do banco (início de bankData.transferNumber) -> nome. */
const BANCOS = {
    "001": "Banco do Brasil",
    "033": "Santander",
    "077": "Inter",
    102: "XP",
    104: "Caixa",
    208: "BTG Pactual",
    212: "Banco Original",
    237: "Bradesco",
    260: "Nubank",
    290: "PagBank",
    323: "Mercado Pago",
    336: "C6 Bank",
    341: "Itaú",
    380: "PicPay",
};

let configuracao = null;
let rodadaAtual = null;

/**
 * Liga a sincronização. `cliente` é o criado por criarClientePluggy (ou um
 * falso nos testes). `inicioFixo` ("AAAA-MM-DD") substitui a data calculada.
 * null desliga.
 *
 * @param {{ cliente: object, itens: string[], inicioFixo?: string | null } | null} nova
 */
export function configurarSincronizacao(nova) {
    configuracao = nova === null ? null : { inicioFixo: null, ...nova };
}

export function sincronizacaoConfigurada() {
    return configuracao !== null;
}

// ---------------------------------------------------------------- datas

/** Data de hoje em Brasília ("AAAA-MM-DD"). */
export function hojeNoBrasil(agora = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(agora);
}

export function somarDias(data, dias) {
    const dia = new Date(`${data}T00:00:00Z`);

    dia.setUTCDate(dia.getUTCDate() + dias);

    return dia.toISOString().slice(0, 10);
}

function primeiroDiaMesesAtras(hoje, meses) {
    const [ano, mes] = hoje.split("-").map(Number);
    const total = ano * 12 + (mes - 1) - meses;

    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

/**
 * A partir de quando cada origem vem do Open Finance.
 *
 * Com PLUGGY_INICIO, é essa data. Senão, é calculada na primeira vez: o
 * dia seguinte à última transação importada por CSV daquela origem ou, sem
 * nenhuma, o começo do mês de 5 meses atrás (6 meses de histórico, o que a
 * tela de comparação mostra).
 *
 * `nova` = calculada agora e ainda não guardada. Ela só é guardada depois de
 * uma rodada que deu certo: se a primeira falhar inteira, a pessoa ainda pode
 * importar CSVs e o cálculo é refeito na próxima.
 */
export function definirInicio(hoje) {
    if (configuracao?.inicioFixo) {
        return { inicio: { cartao: configuracao.inicioFixo, conta: configuracao.inicioFixo }, nova: false };
    }

    const salvo = repositorio.obterInicio();

    if (salvo !== null) {
        return { inicio: salvo, nova: false };
    }

    const ultimas = repositorio.ultimaDataImportadaPorOrigem();
    const padrao = primeiroDiaMesesAtras(hoje, MESES_NA_PRIMEIRA_VEZ - 1);

    return {
        inicio: {
            cartao: ultimas.cartao === null ? padrao : somarDias(ultimas.cartao, 1),
            conta: ultimas.conta === null ? padrao : somarDias(ultimas.conta, 1),
        },
        nova: true,
    };
}

/**
 * Data de início que vale para a importação de CSV: antes de sincronizar pela
 * primeira vez não há nenhuma (o CSV é aceito inteiro).
 */
export function inicioParaImportacao() {
    if (configuracao === null) {
        return null;
    }

    if (configuracao.inicioFixo) {
        return { cartao: configuracao.inicioFixo, conta: configuracao.inicioFixo };
    }

    return repositorio.obterInicio();
}

// ---------------------------------------------------------------- nomes

function nomeDoBanco(contas, posicao) {
    for (const conta of contas) {
        const codigo = String(conta?.bankData?.transferNumber ?? "").split("/")[0];

        if (BANCOS[codigo] !== undefined) {
            return BANCOS[codigo];
        }
    }

    const comNome = contas.find((conta) => typeof conta?.marketingName === "string" || typeof conta?.name === "string");

    return comNome?.marketingName ?? comNome?.name ?? `Banco ${posicao + 1}`;
}

function situacaoDoItem(item) {
    if (PRECISA_RECONECTAR.includes(item?.status)) {
        return "reconectar";
    }

    if (item?.status === "UPDATING") {
        return "atualizando";
    }

    return "ok";
}

// ---------------------------------------------------------------- rodada

async function sincronizarItem(cliente, itemId, posicao, { inicio, hoje, anterior }) {
    const item = await cliente.item(itemId);
    const contas = await cliente.contas(itemId);
    const transacoes = [];
    let ignoradas = 0;

    // Revisa os últimos dias desde o último sucesso deste banco; na primeira
    // vez, desde o início.
    const revisarDesde =
        typeof anterior?.ultimoSucesso === "string"
            ? somarDias(hojeNoBrasil(new Date(anterior.ultimoSucesso)), -JANELA_DE_REVISAO_DIAS)
            : null;

    for (const conta of contas) {
        const origem = ORIGEM_POR_SUBTIPO[conta?.subtype];

        if (origem === undefined || typeof conta.id !== "string") {
            continue;
        }

        const de = revisarDesde !== null && revisarDesde > inicio[origem] ? revisarDesde : inicio[origem];

        if (de > hoje) {
            continue;
        }

        for (const bruta of await cliente.transacoes(conta.id, { de, ate: hoje })) {
            const convertida = converterTransacao(bruta, conta);

            // Pendente, incompleta ou de antes do início (esse período veio do CSV).
            if (convertida === null || convertida.data < inicio[origem] || convertida.data > hoje) {
                ignoradas += 1;
                continue;
            }

            transacoes.push(convertida);
        }
    }

    const resultado = transacoes.length === 0 ? { importadas: 0, repetidas: 0 } : importarTransacoes(transacoes);

    return {
        ...resultado,
        ignoradas,
        nome: nomeDoBanco(contas, posicao),
        situacao: situacaoDoItem(item),
        atualizadoNoBanco: typeof item?.lastUpdatedAt === "string" ? item.lastUpdatedAt : null,
    };
}

async function rodar(agora) {
    const { cliente, itens } = configuracao;
    const hoje = hojeNoBrasil(agora);
    const { inicio, nova } = definirInicio(hoje);
    const situacao = repositorio.obterSituacao();
    const resultado = { importadas: 0, repetidas: 0, ignoradas: 0, falhas: 0 };
    const problemas = [];
    const novosItens = {};

    situacao.ultimaTentativa = agora.toISOString();

    for (const [posicao, itemId] of itens.entries()) {
        const anterior = situacao.itens?.[itemId] ?? null;

        try {
            const doItem = await sincronizarItem(cliente, itemId, posicao, { inicio, hoje, anterior });

            resultado.importadas += doItem.importadas;
            resultado.repetidas += doItem.repetidas;
            resultado.ignoradas += doItem.ignoradas;
            novosItens[itemId] = {
                nome: doItem.nome,
                situacao: doItem.situacao,
                atualizadoNoBanco: doItem.atualizadoNoBanco,
                ultimoSucesso: agora.toISOString(),
                erro: null,
            };
        } catch (erro) {
            resultado.falhas += 1;

            const mensagem = erro?.name === "ErroDoPluggy" ? erro.message : "Erro inesperado ao sincronizar.";

            if (erro?.name !== "ErroDoPluggy") {
                console.error("Sincronização com o Open Finance:", erro);
            }

            novosItens[itemId] = {
                nome: anterior?.nome ?? `Banco ${posicao + 1}`,
                situacao: "erro",
                atualizadoNoBanco: anterior?.atualizadoNoBanco ?? null,
                ultimoSucesso: anterior?.ultimoSucesso ?? null,
                erro: mensagem,
            };
            problemas.push(mensagem);
        }
    }

    // Só os itens configurados agora: um ID removido do .env some da tela.
    situacao.itens = novosItens;
    situacao.importadas = resultado.importadas;
    situacao.erro = problemas.length === 0 ? null : [...new Set(problemas)].join(" ");

    if (resultado.falhas < itens.length) {
        situacao.ultimoSucesso = agora.toISOString();

        if (nova) {
            repositorio.salvarInicio(inicio);
        }
    }

    repositorio.salvarSituacao(situacao);

    return resultado;
}

/**
 * Faz uma rodada de sincronização. Se já houver uma em andamento, espera por
 * ela em vez de começar outra (o botão do app e o agendador podem coincidir).
 */
export function sincronizar({ agora = new Date() } = {}) {
    if (configuracao === null) {
        return Promise.reject(new Error("A sincronização com o Open Finance não está configurada."));
    }

    if (rodadaAtual === null) {
        rodadaAtual = rodar(agora).finally(() => {
            rodadaAtual = null;
        });
    }

    return rodadaAtual;
}

/** O que o app mostra: sem IDs das conexões nem nada sensível. */
export function situacaoParaOApp() {
    if (configuracao === null) {
        return {
            configurada: false,
            emAndamento: false,
            ultimaTentativa: null,
            ultimoSucesso: null,
            importadas: 0,
            erro: null,
            inicio: null,
            bancos: [],
        };
    }

    const situacao = repositorio.obterSituacao();

    return {
        configurada: true,
        emAndamento: rodadaAtual !== null,
        ultimaTentativa: situacao.ultimaTentativa,
        ultimoSucesso: situacao.ultimoSucesso,
        importadas: situacao.importadas,
        erro: situacao.erro,
        inicio: inicioParaImportacao(),
        bancos: configuracao.itens.map((itemId, posicao) => {
            const item = situacao.itens?.[itemId];

            return {
                nome: item?.nome ?? `Banco ${posicao + 1}`,
                situacao: item?.situacao ?? "pendente",
                atualizadoNoBanco: item?.atualizadoNoBanco ?? null,
                erro: item?.erro ?? null,
            };
        }),
    };
}

/**
 * Sincroniza ao subir o servidor e depois a cada `intervaloMs`.
 * Devolve a função que para o agendamento.
 */
export function iniciarSincronizacaoPeriodica({ intervaloMs = INTERVALO_PADRAO_MS, registrar = console.log } = {}) {
    async function rodada() {
        try {
            const { importadas, falhas } = await sincronizar();

            registrar(
                `Open Finance: ${importadas} transação(ões) nova(s)${falhas > 0 ? `, ${falhas} banco(s) com erro` : ""}.`
            );
        } catch (erro) {
            console.error("Falha na sincronização com o Open Finance:", erro);
        }
    }

    const relogio = setInterval(rodada, intervaloMs);

    relogio.unref();
    rodada();

    return () => clearInterval(relogio);
}
