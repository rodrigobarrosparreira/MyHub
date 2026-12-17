import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, Modal, ScrollView, Switch, StyleSheet } from "react-native";
import { vibrar } from "../device/vibracao";
import { alertar } from "../components/alerta";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Categoria, Renda, Sincronizacao, Transacao, TransacaoImportada } from "../types/financas";
import { descreverErro, ficouSemConexao } from "../api/http";
import {
    listarTransacoes,
    importarTransacoes,
    mudarCategoria,
    definirApelido,
    removerTransacao,
    obterRenda,
    salvarRenda,
    listarCategorias,
    criarCategoria,
    removerCategoria,
    obterSincronizacao,
    sincronizarAgora,
} from "../api/financas";
import { escolherCsv } from "../device/arquivos";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import GerenciarCategorias from "../components/GerenciarCategorias";
import {
    avisoDaSincronizacao,
    descreverImportacao,
    descreverResultadoDaImportacao,
    descreverSincronizacao,
    descreverUsoDaRenda,
    filtrarPorCategoria,
    formatarData,
    formatarMoeda,
    importarCsv,
    mesDe,
    nomeDoMes,
    resumirMes,
    somarMeses,
    validarNomeDaCategoria,
    validarRenda,
    filtrarPorDia,
    limparApelido,
    nomeDaTransacao,
    TAMANHO_DO_APELIDO,
} from "../dominio/financas";

type Props = NativeStackScreenProps<RootStackParamList, "Finances">;

const RENDA_VAZIA: Renda = { valorMensal: 0, diaDoPagamento: null };

// Botões desta tela têm no mínimo 48 de altura: é o tamanho de toque
// recomendado para Android (e acima dos 44 pt do iOS). Alvo maior = toque mais
// rápido e com menos erro (Lei de Fitts).
const ALVO_MINIMO = 48;

export default function Finances({ navigation, route }: Props) {
    const [mes, setMes] = useState(() => route.params?.mes ?? mesDe());
    const [transacoes, setTransacoes] = useState<Transacao[]>([]);
    const [renda, setRenda] = useState<Renda>(RENDA_VAZIA);

    const [carregando, setCarregando] = useState(true);
    const [importando, setImportando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    /** Open Finance: null = ainda não se sabe (ou servidor antigo, sem a rota). */
    const [sincronizacao, setSincronizacao] = useState<Sincronizacao | null>(null);
    const [sincronizando, setSincronizando] = useState(false);

    const [editandoRenda, setEditandoRenda] = useState(false);
    const [valorDaRenda, setValorDaRenda] = useState("");
    const [diaDaRenda, setDiaDaRenda] = useState("");

    const [categorias, setCategorias] = useState<Categoria[]>([]);
    const [gerenciando, setGerenciando] = useState(false);
    const [novaNoModal, setNovaNoModal] = useState<string | null>(null);

    const [selecionada, setSelecionada] = useState<Transacao | null>(null);
    const [filtro, setFiltro] = useState<string | null>(route.params?.categoria ?? null);
    /** Dia escolhido no calendário ("AAAA-MM-DD"), ou null. */
    const [filtroDia, setFiltroDia] = useState<string | null>(route.params?.dia ?? null);

    // A tela de comparação volta para cá pedindo um mês e uma categoria. Os
    // parâmetros novos são aplicados durante a renderização (padrão do React
    // para "estado que depende de prop"), sem um efeito extra.
    const [pedidoAplicado, setPedidoAplicado] = useState(route.params);

    if (route.params !== pedidoAplicado) {
        setPedidoAplicado(route.params);

        if (route.params?.mes !== undefined) {
            setMes(route.params.mes);
        }

        if (route.params?.categoria !== undefined) {
            setFiltro(route.params.categoria);
        }

        setFiltroDia(route.params?.dia ?? null);
    }
    const lista = useRef<FlatList<Transacao>>(null);
    const [lembrar, setLembrar] = useState(true);
    const [apelido, setApelido] = useState("");
    // Desligado por padrão: "Pix Marketplace" serve para compras diferentes.
    const [lembrarApelido, setLembrarApelido] = useState(false);
    const [salvandoApelido, setSalvandoApelido] = useState(false);

    const { mensagem, mostrar } = useMensagem(3500);

    const resumo = useMemo(() => resumirMes(transacoes, renda), [transacoes, renda]);
    const visiveis = useMemo(
        () => filtrarPorDia(filtrarPorCategoria(transacoes, filtro), filtroDia),
        [transacoes, filtro, filtroDia]
    );
    const totalDoFiltro = visiveis.reduce((soma, t) => soma + (t.tipo === "gasto" ? -t.valor : 0), 0);

    // Ao escolher uma categoria, rola até o começo da lista filtrada, deixando
    // a faixa do filtro à vista: a pessoa vê na hora o que tocou.
    useEffect(() => {
        if ((filtro !== null || filtroDia !== null) && visiveis.length > 0) {
            lista.current?.scrollToIndex({ index: 0, viewOffset: 72, animated: true });
        }
    }, [filtro, filtroDia, visiveis.length]);

    /** Trocar de mês desfaz o filtro de dia (que é de um mês só). */
    function trocarMes(novo: string) {
        setMes(novo);
        setFiltroDia(null);
    }

    function alternarFiltro(categoria: string) {
        vibrar("selecao");
        setFiltro((atual) => (atual === categoria ? null : categoria));
    }

    async function buscarSincronizacao() {
        try {
            setSincronizacao((await obterSincronizacao()) ?? null);
        } catch {
            setSincronizacao(null);
        }
    }

    const carregar = useCallback(
        async (mostrarCarregando = true) => {
            if (mostrarCarregando) {
                setCarregando(true);
            }

            try {
                const [lista, rendaSalva, categoriasSalvas] = await Promise.all([
                    listarTransacoes(mes),
                    obterRenda(),
                    listarCategorias(),
                ]);

                setTransacoes(lista);
                setRenda(rendaSalva);
                setCategorias(categoriasSalvas);
                setErro(null);

                // A situação do Open Finance não segura a tela: vem depois e,
                // se falhar, o cartão dela só não aparece.
                buscarSincronizacao();
                setSemConexao(false);
            } catch (problema) {
                setTransacoes([]);
                setErro(descreverErro(problema));
                setSemConexao(ficouSemConexao(problema));
            } finally {
                setCarregando(false);
            }
        },
        [mes]
    );

    useFocusEffect(
        useCallback(() => {
            carregar();
        }, [carregar])
    );

    // ------------------------------------------------------------ importação

    async function enviar(lidas: TransacaoImportada[]) {
        setImportando(true);

        try {
            mostrar(descreverResultadoDaImportacao(await importarTransacoes(lidas)));

            // Vai para o mês mais recente do arquivo, que é o que a pessoa quer ver.
            const ultimoMes = lidas.map((t) => t.data).sort()[lidas.length - 1].slice(0, 7);

            if (ultimoMes === mes) {
                await carregar(false);
            } else {
                trocarMes(ultimoMes);
            }
        } catch (problema) {
            alertar("Não foi possível importar", descreverErro(problema));
        } finally {
            setImportando(false);
        }
    }

    async function importar() {
        const arquivo = await escolherCsv();

        if (arquivo.situacao === "cancelado") {
            return;
        }

        if (arquivo.situacao === "indisponivel") {
            alertar("Indisponível", "Este aparelho não permite escolher arquivos.");
            return;
        }

        if (arquivo.situacao === "erro") {
            alertar("Não foi possível abrir o arquivo", arquivo.mensagem);
            return;
        }

        const lido = importarCsv(arquivo.texto);

        if (!lido.ok) {
            alertar("Arquivo não reconhecido", lido.mensagem);
            return;
        }

        alertar("Importar arquivo", descreverImportacao(lido.valor), [
            { text: "Cancelar", style: "cancel" },
            { text: "Importar", onPress: () => enviar(lido.valor.transacoes) },
        ]);
    }

    // ------------------------------------------------------------ Open Finance

    async function sincronizarComOBanco() {
        vibrar("leve");
        setSincronizando(true);

        try {
            const { importadas, situacao } = await sincronizarAgora();

            setSincronizacao(situacao);
            mostrar(
                importadas === 0
                    ? "Nada novo no banco por enquanto."
                    : importadas === 1
                    ? "1 transação nova do banco."
                    : `${importadas} transações novas do banco.`
            );
            await carregar(false);
        } catch (problema) {
            alertar("Não foi possível sincronizar", descreverErro(problema));
        } finally {
            setSincronizando(false);
        }
    }

    // ------------------------------------------------------------ renda

    function abrirRenda() {
        setValorDaRenda(renda.valorMensal === 0 ? "" : String(renda.valorMensal).replace(".", ","));
        setDiaDaRenda(renda.diaDoPagamento === null ? "" : String(renda.diaDoPagamento));
        setEditandoRenda(true);
    }

    async function gravarRenda() {
        const validacao = validarRenda(valorDaRenda, diaDaRenda);

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        try {
            setRenda(await salvarRenda(validacao.valor));
            setEditandoRenda(false);
            mostrar("Renda salva.");
        } catch (problema) {
            alertar("Não foi possível salvar", descreverErro(problema));
        }
    }

    // ------------------------------------------------------------ transação

    function abrir(transacao: Transacao) {
        setLembrar(true);
        setNovaNoModal(null);
        setApelido(transacao.apelido ?? "");
        setLembrarApelido(false);
        setSelecionada(transacao);
    }

    const apelidoMudou = selecionada !== null && limparApelido(apelido) !== (selecionada.apelido ?? null);

    async function salvarApelido() {
        if (selecionada === null || !apelidoMudou || salvandoApelido) {
            return;
        }

        const novo = limparApelido(apelido);
        setSalvandoApelido(true);

        try {
            const { transacao, alteradas } = await definirApelido(selecionada.id, novo, lembrarApelido);

            setSelecionada(transacao);
            setApelido(transacao.apelido ?? "");
            setTransacoes((lista) => lista.map((t) => (t.id === transacao.id ? transacao : t)));
            mostrar(
                novo === null
                    ? "Nome original de volta."
                    : alteradas > 1
                    ? `"${novo}" em ${alteradas} transações.`
                    : `Salvo: "${novo}".`
            );

            if (alteradas > 1) {
                await carregar(false);
            }
        } catch (problema) {
            alertar("Não foi possível salvar o nome", descreverErro(problema));
        } finally {
            setSalvandoApelido(false);
        }
    }

    async function escolherCategoria(categoria: string) {
        if (selecionada === null) {
            return;
        }

        try {
            const { alteradas } = await mudarCategoria(selecionada.id, categoria, lembrar);

            setSelecionada(null);
            mostrar(alteradas > 1 ? `${alteradas} transações foram para ${categoria}.` : `Categoria: ${categoria}.`);
            await carregar(false);
        } catch (problema) {
            alertar("Não foi possível mudar a categoria", descreverErro(problema));
        }
    }

    // ------------------------------------------------------------ categorias

    /** Cria a categoria no servidor e devolve o nome salvo, ou null se falhar. */
    async function criarNoServidor(nome: string): Promise<string | null> {
        try {
            const criada = await criarCategoria(nome);

            setCategorias((lista) => [...lista, criada]);
            mostrar(`Categoria "${criada.nome}" criada.`);
            return criada.nome;
        } catch (problema) {
            alertar("Não foi possível criar a categoria", descreverErro(problema));
            return null;
        }
    }

    /** "+ Nova" dentro da transação: cria e já usa na transação aberta. */
    async function criarEUsar() {
        const validacao = validarNomeDaCategoria(
            novaNoModal ?? "",
            categorias.map((c) => c.nome)
        );

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        const nome = await criarNoServidor(validacao.valor);

        if (nome !== null) {
            setNovaNoModal(null);
            await escolherCategoria(nome);
        }
    }

    function confirmarExclusaoDaCategoria(categoria: Categoria) {
        alertar(
            "Excluir categoria",
            `Excluir "${categoria.nome}"? As transações dela vão para "Outros".`,
            [
                { text: "Cancelar", style: "cancel" },
                {
                    text: "Excluir",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            const { movidas } = await removerCategoria(categoria.nome);

                            setCategorias((lista) => lista.filter((c) => c.nome !== categoria.nome));
                            setFiltro((atual) => (atual === categoria.nome ? null : atual));
                            mostrar(
                                movidas === 0
                                    ? `"${categoria.nome}" excluída.`
                                    : `"${categoria.nome}" excluída. ${movidas} ${movidas === 1 ? "transação foi" : "transações foram"} para Outros.`
                            );
                            await carregar(false);
                        } catch (problema) {
                            alertar("Não foi possível excluir", descreverErro(problema));
                        }
                    },
                },
            ]
        );
    }

    function confirmarExclusao() {
        const transacao = selecionada;

        if (transacao === null) {
            return;
        }

        alertar("Apagar transação", `Apagar "${nomeDaTransacao(transacao)}"?`, [
            { text: "Cancelar", style: "cancel" },
            {
                text: "Apagar",
                style: "destructive",
                onPress: async () => {
                    try {
                        await removerTransacao(transacao.id);
                        setSelecionada(null);
                        setTransacoes((lista) => lista.filter((t) => t.id !== transacao.id));
                        mostrar("Transação apagada.");
                    } catch (problema) {
                        alertar("Não foi possível apagar", descreverErro(problema));
                    }
                },
            },
        ]);
    }

    // ------------------------------------------------------------ tela

    const fracao = resumo.fracaoDaRenda;
    const larguraDaBarra = `${Math.min(100, Math.round((fracao ?? 0) * 100))}%` as const;
    const maiorCategoria = resumo.porCategoria[0]?.total ?? 0;

    const cabecalho = (
        <View>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            {erro !== null && (
                <Aviso tipo={semConexao ? "atencao" : "erro"} texto={erro} aoTentarNovamente={() => carregar()} />
            )}

            <View style={styles.seletorDeMes}>
                <Pressable
                    style={styles.seta}
                    onPress={() => trocarMes(somarMeses(mes, -1))}
                    accessibilityRole="button"
                    accessibilityLabel="Mês anterior"
                >
                    <Ionicons name="chevron-back" size={24} color="#0F172A" />
                </Pressable>

                <Text style={styles.mes}>{nomeDoMes(mes)}</Text>

                <Pressable
                    style={styles.seta}
                    onPress={() => trocarMes(somarMeses(mes, 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Próximo mês"
                >
                    <Ionicons name="chevron-forward" size={24} color="#0F172A" />
                </Pressable>
            </View>

            <View style={styles.cartao}>
                <View style={styles.numeros}>
                    <View style={styles.numero}>
                        <Text style={styles.rotulo}>Gastos</Text>
                        <Text style={[styles.valorGrande, styles.saida]}>{formatarMoeda(resumo.gastos)}</Text>
                    </View>
                    <View style={styles.numero}>
                        <Text style={styles.rotulo}>Entradas</Text>
                        <Text style={[styles.valorGrande, styles.entrada]}>{formatarMoeda(resumo.entradas)}</Text>
                    </View>
                </View>

                <View style={styles.barra}>
                    <View
                        style={[
                            styles.barraCheia,
                            { width: larguraDaBarra },
                            fracao !== null && fracao > 1 && styles.barraEstourada,
                        ]}
                    />
                </View>
                <Text style={styles.detalhe}>{descreverUsoDaRenda(fracao)}</Text>

                {editandoRenda ? (
                    <View style={styles.formRenda}>
                        <TextInput
                            style={[styles.input, styles.inputValor]}
                            placeholder="Renda mensal (R$)"
                            keyboardType="decimal-pad"
                            value={valorDaRenda}
                            onChangeText={setValorDaRenda}
                        />
                        <TextInput
                            style={[styles.input, styles.inputDia]}
                            placeholder="Dia"
                            keyboardType="number-pad"
                            maxLength={2}
                            value={diaDaRenda}
                            onChangeText={setDiaDaRenda}
                        />
                        <Pressable style={styles.botaoEscuro} onPress={gravarRenda}>
                            <Text style={styles.botaoEscuroTexto}>Salvar</Text>
                        </Pressable>
                    </View>
                ) : (
                    <Pressable style={styles.linhaRenda} onPress={abrirRenda} accessibilityRole="button">
                        <Ionicons name="cash-outline" size={20} color="#475569" />
                        <Text style={styles.linhaRendaTexto}>
                            {renda.valorMensal === 0
                                ? "Informar quanto você ganha"
                                : `Renda: ${formatarMoeda(renda.valorMensal)}${
                                      renda.diaDoPagamento === null ? "" : ` · cai dia ${renda.diaDoPagamento}`
                                  }`}
                        </Text>
                        <Ionicons name="create-outline" size={20} color="#475569" />
                    </Pressable>
                )}
            </View>

            <Pressable
                style={styles.botaoContorno}
                onPress={() => navigation.navigate("FinanceHistory", { mes })}
                accessibilityRole="button"
            >
                <Ionicons name="bar-chart-outline" size={20} color="#0F172A" />
                <Text style={styles.botaoContornoTexto}>Comparar com outros meses</Text>
            </Pressable>

            {resumo.porCategoria.length > 0 && (
                <View style={styles.cartao}>
                    <Text style={styles.tituloDoCartao}>Gastos por categoria</Text>
                    <Text style={styles.dicaDoCartao}>Toque numa categoria para ver as transações dela.</Text>

                    {resumo.porCategoria.map((item) => (
                        <Pressable
                            key={item.categoria}
                            style={[styles.categoria, filtro === item.categoria && styles.categoriaEscolhida]}
                            onPress={() => alternarFiltro(item.categoria)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: filtro === item.categoria }}
                            accessibilityLabel={`${item.categoria}: ${formatarMoeda(item.total)} em ${
                                item.quantidade === 1 ? "1 transação" : `${item.quantidade} transações`
                            }`}
                        >
                            <View style={styles.categoriaTopo}>
                                <Text style={styles.categoriaNome}>
                                    {item.categoria} <Text style={styles.categoriaQuantidade}>({item.quantidade})</Text>
                                </Text>
                                <Text style={styles.categoriaValor}>{formatarMoeda(item.total)}</Text>
                                <Ionicons
                                    name={filtro === item.categoria ? "close-circle" : "chevron-forward"}
                                    size={18}
                                    color="#64748B"
                                />
                            </View>
                            <View style={styles.barraFina}>
                                <View
                                    style={[
                                        styles.barraFinaCheia,
                                        { width: `${Math.max(2, Math.round((item.total / maiorCategoria) * 100))}%` as const },
                                    ]}
                                />
                            </View>
                        </Pressable>
                    ))}
                </View>
            )}

            {sincronizacao?.configurada === true && (
                <View style={styles.cartao}>
                    <View style={styles.sincronizacaoTopo}>
                        <Ionicons name="sync-outline" size={20} color="#0F172A" />
                        <Text style={[styles.tituloDoCartao, styles.semMargem]}>Sincronização com o banco</Text>
                    </View>
                    <Text style={styles.detalhe}>
                        {sincronizando ? "Sincronizando com o banco..." : descreverSincronizacao(sincronizacao)}
                    </Text>
                    {sincronizacao.bancos.length > 0 && (
                        <Text style={styles.dicaDoCartao}>
                            {sincronizacao.bancos.map((banco) => banco.nome).join(", ")} · pelo Open Finance, atualizado 1
                            vez por dia.
                        </Text>
                    )}
                    {avisoDaSincronizacao(sincronizacao) !== null && (
                        <Aviso tipo="atencao" texto={avisoDaSincronizacao(sincronizacao) ?? ""} />
                    )}
                    <Pressable
                        style={[
                            styles.botaoContorno,
                            styles.botaoDentroDoCartao,
                            (sincronizando || sincronizacao.emAndamento) && styles.desligado,
                        ]}
                        onPress={sincronizarComOBanco}
                        disabled={sincronizando || sincronizacao.emAndamento}
                        accessibilityRole="button"
                    >
                        <Ionicons name="refresh-outline" size={20} color="#0F172A" />
                        <Text style={styles.botaoContornoTexto}>
                            {sincronizando ? "Sincronizando..." : "Sincronizar agora"}
                        </Text>
                    </Pressable>
                </View>
            )}

            <Pressable
                style={[styles.botaoImportar, importando && styles.desligado]}
                onPress={importar}
                disabled={importando}
                accessibilityRole="button"
            >
                <Ionicons name="document-text-outline" size={22} color="#FFFFFF" />
                <Text style={styles.botaoImportarTexto}>
                    {importando ? "Importando..." : "Importar CSV do Nubank"}
                </Text>
            </Pressable>
            <Text style={styles.dica}>Fatura do cartão ou extrato da conta, exportados pelo app do Nubank.</Text>

            <Pressable style={styles.botaoContorno} onPress={() => setGerenciando(true)} accessibilityRole="button">
                <Ionicons name="pricetags-outline" size={20} color="#0F172A" />
                <Text style={styles.botaoContornoTexto}>Criar ou excluir categorias</Text>
            </Pressable>

            {carregando && <Carregando texto="Buscando as transações..." />}

            {(filtro !== null || filtroDia !== null) && !carregando && (
                <View style={styles.faixaDoFiltro}>
                    <View style={styles.faixaDoFiltroTexto}>
                        <Text style={styles.faixaDoFiltroTitulo}>
                            {[filtro, filtroDia === null ? null : formatarData(filtroDia)]
                                .filter((parte) => parte !== null)
                                .join(" · ")}
                        </Text>
                        <Text style={styles.faixaDoFiltroDetalhe}>
                            {visiveis.length === 1 ? "1 transação" : `${visiveis.length} transações`}
                            {totalDoFiltro > 0 ? ` · ${formatarMoeda(totalDoFiltro)}` : ""}
                        </Text>
                    </View>
                    <Pressable
                        style={styles.botaoVerTodas}
                        onPress={() => {
                            setFiltro(null);
                            setFiltroDia(null);
                        }}
                        accessibilityRole="button"
                    >
                        <Text style={styles.botaoEscuroTexto}>Ver todas</Text>
                    </Pressable>
                </View>
            )}
        </View>
    );

    return (
        <View style={styles.container}>
            <FlatList
                ref={lista}
                data={carregando ? [] : visiveis}
                onScrollToIndexFailed={() => lista.current?.scrollToEnd({ animated: true })}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={cabecalho}
                contentContainerStyle={styles.lista}
                refreshing={false}
                onRefresh={() => carregar(false)}
                ListEmptyComponent={
                    carregando || erro !== null ? null : (
                        <Text style={styles.vazio}>
                            {filtroDia !== null
                                ? `Nenhuma transação em ${formatarData(filtroDia)}.`
                                : filtro === null
                                ? `Nenhuma transação em ${nomeDoMes(mes).toLowerCase()}.`
                                : `Nenhuma transação de ${filtro} em ${nomeDoMes(mes).toLowerCase()}.`}
                        </Text>
                    )
                }
                renderItem={({ item }) => (
                    <Pressable
                        style={[styles.transacao, item.tipo === "interno" && styles.transacaoInterna]}
                        onPress={() => abrir(item)}
                        accessibilityRole="button"
                        accessibilityHint="Abre as opções da transação"
                    >
                        <View style={styles.transacaoTexto}>
                            <Text style={styles.transacaoNome} numberOfLines={1}>
                                {nomeDaTransacao(item)}
                            </Text>
                            {nomeDaTransacao(item) !== item.descricao && (
                                <Text style={styles.transacaoOriginal} numberOfLines={1}>
                                    {item.descricao}
                                </Text>
                            )}
                            <Text style={styles.transacaoInfo}>
                                {formatarData(item.data)} · {item.forma} ·{" "}
                                {item.tipo === "interno" ? "não entra na conta" : item.categoria}
                            </Text>
                        </View>
                        <Text style={[styles.transacaoValor, item.valor < 0 ? styles.saida : styles.entrada]}>
                            {formatarMoeda(item.valor)}
                        </Text>
                    </Pressable>
                )}
            />

            <Modal
                visible={selecionada !== null}
                transparent
                animationType="slide"
                onRequestClose={() => setSelecionada(null)}
            >
                <View style={styles.fundoDoModal}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitulo} numberOfLines={2}>
                            {selecionada !== null && nomeDaTransacao(selecionada)}
                        </Text>
                        <Text style={styles.detalhe}>
                            {selecionada !== null &&
                                `${formatarData(selecionada.data)} · ${formatarMoeda(selecionada.valor)} · ${selecionada.forma}`}
                        </Text>
                        {selecionada !== null && nomeDaTransacao(selecionada) !== selecionada.descricao && (
                            <Text style={styles.detalhe} numberOfLines={2}>
                                No banco: {selecionada.descricao}
                            </Text>
                        )}

                        <Text style={styles.modalSecao}>O que foi?</Text>
                        <View style={styles.formNova}>
                            <TextInput
                                style={[styles.input, styles.inputValor]}
                                placeholder="Ex.: capinha do celular"
                                value={apelido}
                                onChangeText={setApelido}
                                maxLength={TAMANHO_DO_APELIDO}
                                onSubmitEditing={salvarApelido}
                                returnKeyType="done"
                                accessibilityLabel="O que foi"
                            />
                            <Pressable
                                style={[styles.botaoEscuro, (!apelidoMudou || salvandoApelido) && styles.desligado]}
                                onPress={salvarApelido}
                                disabled={!apelidoMudou || salvandoApelido}
                                accessibilityRole="button"
                            >
                                <Text style={styles.botaoEscuroTexto}>{salvandoApelido ? "Salvando..." : "Salvar"}</Text>
                            </Pressable>
                        </View>
                        <View style={styles.lembrar}>
                            <Text style={styles.lembrarTexto}>Usar este nome nas próximas deste lugar</Text>
                            <Switch
                                value={lembrarApelido}
                                onValueChange={setLembrarApelido}
                                accessibilityLabel="Lembrar o nome"
                            />
                        </View>

                        <Text style={styles.modalSecao}>Categoria</Text>
                        <ScrollView style={styles.rolagemDasOpcoes} contentContainerStyle={styles.opcoes}>
                            {categorias.map(({ nome: categoria }) => (
                                <Pressable
                                    key={categoria}
                                    style={[styles.opcao, selecionada?.categoria === categoria && styles.opcaoAtual]}
                                    onPress={() => escolherCategoria(categoria)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: selecionada?.categoria === categoria }}
                                >
                                    <Text
                                        style={[
                                            styles.opcaoTexto,
                                            selecionada?.categoria === categoria && styles.opcaoTextoAtual,
                                        ]}
                                    >
                                        {categoria}
                                    </Text>
                                </Pressable>
                            ))}

                            {novaNoModal === null && (
                                <Pressable
                                    style={[styles.opcao, styles.opcaoNova]}
                                    onPress={() => setNovaNoModal("")}
                                    accessibilityRole="button"
                                >
                                    <Text style={styles.opcaoNovaTexto}>+ Nova categoria</Text>
                                </Pressable>
                            )}
                        </ScrollView>

                        {novaNoModal !== null && (
                            <View style={styles.formNova}>
                                <TextInput
                                    style={[styles.input, styles.inputValor]}
                                    placeholder="Nome da nova categoria"
                                    value={novaNoModal}
                                    onChangeText={setNovaNoModal}
                                    autoFocus
                                    onSubmitEditing={criarEUsar}
                                    returnKeyType="done"
                                />
                                <Pressable style={styles.botaoEscuro} onPress={criarEUsar} accessibilityRole="button">
                                    <Text style={styles.botaoEscuroTexto}>Criar e usar</Text>
                                </Pressable>
                            </View>
                        )}

                        <View style={styles.lembrar}>
                            <Text style={styles.lembrarTexto}>Usar também nas outras compras deste lugar</Text>
                            <Switch value={lembrar} onValueChange={setLembrar} accessibilityLabel="Lembrar a categoria" />
                        </View>

                        {/* Apagar fica longe das categorias e de "Fechar", para não ser tocado sem querer. */}
                        <View style={styles.rodapeDoModal}>
                            <Pressable style={styles.botaoApagar} onPress={confirmarExclusao} accessibilityRole="button">
                                <Ionicons name="trash-outline" size={18} color="#DC2626" />
                                <Text style={styles.botaoApagarTexto}>Apagar</Text>
                            </Pressable>
                            <Pressable
                                style={styles.botaoFechar}
                                onPress={() => setSelecionada(null)}
                                accessibilityRole="button"
                            >
                                <Text style={styles.botaoEscuroTexto}>Fechar</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            <GerenciarCategorias
                visivel={gerenciando}
                categorias={categorias}
                aoFechar={() => setGerenciando(false)}
                aoCriar={async (nome) => (await criarNoServidor(nome)) !== null}
                aoExcluir={confirmarExclusaoDaCategoria}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    lista: {
        padding: 16,
        gap: 8,
        paddingBottom: 140,
    },
    seletorDeMes: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },
    seta: {
        width: ALVO_MINIMO,
        height: ALVO_MINIMO,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        backgroundColor: "#FFFFFF",
        alignItems: "center",
        justifyContent: "center",
    },
    mes: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cartao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 16,
        marginBottom: 12,
    },
    tituloDoCartao: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
        marginBottom: 8,
    },
    numeros: {
        flexDirection: "row",
        gap: 12,
    },
    numero: {
        flex: 1,
    },
    rotulo: {
        color: "#64748B",
        fontSize: 13,
    },
    valorGrande: {
        fontSize: 20,
        fontWeight: "bold",
        marginTop: 2,
    },
    saida: {
        color: "#B91C1C",
    },
    entrada: {
        color: "#15803D",
    },
    barra: {
        height: 10,
        borderRadius: 5,
        backgroundColor: "#E2E8F0",
        marginTop: 16,
        overflow: "hidden",
    },
    barraCheia: {
        height: "100%",
        backgroundColor: "#2563EB",
    },
    barraEstourada: {
        backgroundColor: "#DC2626",
    },
    detalhe: {
        color: "#64748B",
        marginTop: 6,
    },
    linhaRenda: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: ALVO_MINIMO,
        marginTop: 8,
        borderTopWidth: 1,
        borderTopColor: "#F1F5F9",
    },
    linhaRendaTexto: {
        flex: 1,
        color: "#0F172A",
        fontWeight: "600",
    },
    formRenda: {
        flexDirection: "row",
        gap: 8,
        marginTop: 12,
    },
    input: {
        minHeight: ALVO_MINIMO,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        backgroundColor: "#FFFFFF",
    },
    inputValor: {
        flex: 1,
    },
    inputDia: {
        width: 64,
        textAlign: "center",
    },
    botaoEscuro: {
        minHeight: ALVO_MINIMO,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        paddingHorizontal: 16,
        justifyContent: "center",
    },
    botaoEscuroTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    dicaDoCartao: {
        color: "#64748B",
        fontSize: 12,
        marginTop: -4,
        marginBottom: 4,
    },
    categoria: {
        minHeight: ALVO_MINIMO,
        justifyContent: "center",
        paddingHorizontal: 8,
        marginHorizontal: -8,
        borderRadius: 8,
    },
    categoriaEscolhida: {
        backgroundColor: "#EFF6FF",
    },
    categoriaTopo: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    categoriaNome: {
        flex: 1,
        color: "#0F172A",
    },
    categoriaQuantidade: {
        color: "#94A3B8",
    },
    faixaDoFiltro: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: "#EFF6FF",
        borderRadius: 8,
        padding: 12,
        marginBottom: 4,
    },
    faixaDoFiltroTexto: {
        flex: 1,
    },
    faixaDoFiltroTitulo: {
        fontWeight: "bold",
        color: "#1E3A8A",
    },
    faixaDoFiltroDetalhe: {
        color: "#1E40AF",
        fontSize: 13,
    },
    botaoVerTodas: {
        minHeight: ALVO_MINIMO,
        paddingHorizontal: 14,
        backgroundColor: "#1E3A8A",
        borderRadius: 8,
        justifyContent: "center",
    },
    categoriaValor: {
        color: "#0F172A",
        fontWeight: "600",
    },
    barraFina: {
        height: 6,
        borderRadius: 3,
        backgroundColor: "#F1F5F9",
        marginTop: 4,
        overflow: "hidden",
    },
    barraFinaCheia: {
        height: "100%",
        backgroundColor: "#64748B",
    },
    botaoImportar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 56,
        borderRadius: 12,
        backgroundColor: "#2563EB",
    },
    botaoImportarTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
        fontSize: 16,
    },
    desligado: {
        opacity: 0.6,
    },
    dica: {
        color: "#64748B",
        fontSize: 12,
        textAlign: "center",
        marginTop: 6,
        marginBottom: 16,
    },
    vazio: {
        textAlign: "center",
        color: "#64748B",
        marginTop: 16,
    },
    transacao: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 64,
        backgroundColor: "#FFFFFF",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    transacaoInterna: {
        opacity: 0.6,
    },
    transacaoTexto: {
        flex: 1,
    },
    transacaoNome: {
        fontSize: 15,
        fontWeight: "bold",
        color: "#0F172A",
    },
    transacaoOriginal: {
        color: "#94A3B8",
        fontSize: 12,
    },
    transacaoInfo: {
        color: "#64748B",
        fontSize: 12,
        marginTop: 2,
    },
    transacaoValor: {
        fontWeight: "bold",
    },
    fundoDoModal: {
        flex: 1,
        justifyContent: "flex-end",
        backgroundColor: "rgba(15, 23, 42, 0.4)",
    },
    modal: {
        backgroundColor: "#FFFFFF",
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        padding: 20,
        paddingBottom: 32,
    },
    modalTitulo: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
    },
    modalSecao: {
        marginTop: 16,
        marginBottom: 8,
        fontWeight: "bold",
        color: "#475569",
    },
    rolagemDasOpcoes: {
        maxHeight: 260,
        flexGrow: 0,
    },
    opcaoNova: {
        borderStyle: "dashed",
        borderColor: "#2563EB",
    },
    opcaoNovaTexto: {
        color: "#2563EB",
        fontWeight: "bold",
    },
    formNova: {
        flexDirection: "row",
        gap: 8,
        marginTop: 12,
    },
    sincronizacaoTopo: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 8,
    },
    semMargem: {
        marginBottom: 0,
    },
    botaoDentroDoCartao: {
        marginTop: 12,
        marginBottom: 0,
    },
    botaoContorno: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: ALVO_MINIMO,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        backgroundColor: "#FFFFFF",
        marginBottom: 16,
    },
    botaoContornoTexto: {
        color: "#0F172A",
        fontWeight: "600",
    },
    opcoes: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    opcao: {
        minHeight: ALVO_MINIMO,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    opcaoAtual: {
        backgroundColor: "#0F172A",
        borderColor: "#0F172A",
    },
    opcaoTexto: {
        color: "#0F172A",
    },
    opcaoTextoAtual: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    lembrar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: ALVO_MINIMO,
        marginTop: 12,
    },
    lembrarTexto: {
        flex: 1,
        color: "#475569",
    },
    rodapeDoModal: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginTop: 20,
    },
    botaoApagar: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: ALVO_MINIMO,
        paddingHorizontal: 12,
    },
    botaoApagarTexto: {
        color: "#DC2626",
        fontWeight: "bold",
    },
    botaoFechar: {
        minHeight: ALVO_MINIMO,
        minWidth: 120,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
});
