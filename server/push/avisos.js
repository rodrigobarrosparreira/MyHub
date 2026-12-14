// Avisos do dia: o que o servidor manda por push sem o app estar aberto.
//
// Função pura (recebe os dados, devolve a lista), para ser testada sem banco.
// Os lembretes não entram aqui: eles já viram notificação local agendada no
// próprio aparelho, e mandar de novo por push duplicaria o aviso.

const formatoDeMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function moeda(valor) {
    return formatoDeMoeda.format(valor).replace(/\u00a0/g, " ");
}

function dataLocal(data) {
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");

    return `${data.getFullYear()}-${mes}-${dia}`;
}

/** Dia efetivo no mês: dia 31 em fevereiro vira o último dia (igual ao app). */
function diaNoMes(dia, ano, mesIndice) {
    const ultimo = new Date(ano, mesIndice + 1, 0).getDate();

    return Math.min(dia, ultimo);
}

function venceEm(conta, data) {
    return diaNoMes(conta.dia, data.getFullYear(), data.getMonth()) === data.getDate();
}

/**
 * @param {Date} agora
 * @param {{ contas: Array<{id: string, nome: string, valor: number, dia: number, categoria: string}>,
 *           renda: { valorMensal: number, diaDoPagamento: number | null },
 *           exercicios: Array<{ id: string, nome: string, diasDaSemana?: number[] }> }} dados
 */
export function avisosDoDia(agora, { contas, renda, exercicios }) {
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
    const chaveDoDia = dataLocal(hoje);
    const avisos = [];

    if (
        renda.diaDoPagamento !== null &&
        renda.valorMensal > 0 &&
        diaNoMes(renda.diaDoPagamento, hoje.getFullYear(), hoje.getMonth()) === hoje.getDate()
    ) {
        avisos.push({
            chave: `pagamento:${chaveDoDia}`,
            titulo: "Hoje é dia do pagamento",
            texto: `Sua renda de ${moeda(renda.valorMensal)} deve cair hoje.`,
            destino: { tela: "Finances", params: {} },
        });
    }

    for (const conta of contas) {
        const quando = venceEm(conta, hoje) ? "hoje" : venceEm(conta, amanha) ? "amanhã" : null;

        if (quando === null) {
            continue;
        }

        avisos.push({
            chave: `conta:${conta.id}:${chaveDoDia}`,
            titulo: `${conta.nome} vence ${quando}`,
            texto: `${moeda(conta.valor)} · ${conta.categoria}`,
            destino: { tela: "Bills", params: { destaque: conta.id } },
        });
    }

    const treinos = exercicios.filter((exercicio) => (exercicio.diasDaSemana ?? []).includes(hoje.getDay()));

    if (treinos.length > 0) {
        avisos.push({
            chave: `treino:${chaveDoDia}`,
            titulo: "Treino de hoje",
            texto: treinos.map((exercicio) => exercicio.nome).join(", "),
            destino: { tela: "Gym", params: {} },
        });
    }

    return avisos;
}
