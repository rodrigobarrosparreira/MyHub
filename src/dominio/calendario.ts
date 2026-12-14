import { Feriado } from "../types/feriado";
import { Lembrete } from "../types/lembrete";
import { Exercicio } from "../types/gym";
import { ContaFixa, Renda, Transacao } from "../types/financas";
import { descreverRegistro } from "./registros";
import { formatarMoeda } from "./financas";

// Regras do calendário: junta, num lugar só, tudo o que o app sabe sobre datas
// (feriados, lembretes, treinos, dia do pagamento, contas fixas e gastos de
// cada dia) e transforma em "eventos" por dia. Cada evento sabe para qual tela
// levar quando é tocado. Nada aqui acessa rede ou desenha tela.

export type TipoDeEvento = "feriado" | "pagamento" | "conta" | "lembrete" | "treino" | "gastos";

/** Ordem dos eventos dentro de um dia (e dos pontinhos na grade). */
export const ORDEM_DOS_TIPOS: TipoDeEvento[] = ["feriado", "pagamento", "conta", "lembrete", "treino", "gastos"];

/** Para onde o toque no evento leva. Os nomes são as rotas de RootStackParamList. */
export type Destino =
    | { tela: "Holidays"; params: { ano: number; data: string } }
    | { tela: "Reminders"; params: { destaque: string } }
    | { tela: "Exercise"; params: { id: string; nome: string } }
    | { tela: "Finances"; params: { mes: string; dia?: string } }
    | { tela: "Bills"; params: { destaque: string } };

export type Evento = {
    id: string;
    tipo: TipoDeEvento;
    /** "AAAA-MM-DD". */
    data: string;
    titulo: string;
    detalhe: string | null;
    /** "09:30" para lembretes; null para eventos do dia inteiro. */
    hora: string | null;
    /** Lembrete concluído ou treino já registrado. */
    feito: boolean;
    destino: Destino;
};

export type FontesDoCalendario = {
    feriados: Feriado[];
    lembretes: Lembrete[];
    exercicios: Exercicio[];
    transacoes: Transacao[];
    renda: Renda | null;
    contas: ContaFixa[];
};

export const FONTES_VAZIAS: FontesDoCalendario = {
    feriados: [],
    lembretes: [],
    exercicios: [],
    transacoes: [],
    renda: null,
    contas: [],
};

// ---------------------------------------------------------------- datas

function doisDigitos(numero: number): string {
    return String(numero).padStart(2, "0");
}

/** Data local "AAAA-MM-DD" (no fuso do aparelho). */
export function dataLocal(data: Date): string {
    return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

/** "2026-11-05T12:30:00.000Z" -> dia local em que isso acontece no aparelho. */
export function diaDeUmInstante(iso: string): string {
    return dataLocal(new Date(iso));
}

function horaDeUmInstante(iso: string): string {
    const data = new Date(iso);

    return `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
}

/** Quantos dias tem o mês "AAAA-MM". */
export function diasNoMes(mes: string): number {
    const [ano, numero] = mes.split("-").map(Number);

    return new Date(ano, numero, 0).getDate();
}

/** Dia 31 em fevereiro vira 28 (ou 29): a conta vence no último dia do mês. */
export function diaNoMes(mes: string, dia: number): string {
    return `${mes}-${doisDigitos(Math.min(dia, diasNoMes(mes)))}`;
}

export type DiaDaGrade = { data: string; doMes: boolean };

/**
 * Semanas do mês para a grade, de domingo a sábado (como o calendário do
 * Google no Brasil). Os dias do mês anterior e do seguinte completam a
 * primeira e a última semana, com `doMes: false`.
 */
export function semanasDoMes(mes: string): DiaDaGrade[][] {
    const [ano, numero] = mes.split("-").map(Number);
    const primeiro = new Date(ano, numero - 1, 1);
    const inicio = new Date(ano, numero - 1, 1 - primeiro.getDay());
    const semanas: DiaDaGrade[][] = [];

    for (let semana = 0; semana < 6; semana++) {
        const dias: DiaDaGrade[] = [];

        for (let i = 0; i < 7; i++) {
            const data = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + semana * 7 + i);
            dias.push({ data: dataLocal(data), doMes: data.getMonth() === numero - 1 });
        }

        // Não desenha uma sexta semana inteira do mês seguinte.
        if (semana > 3 && !dias.some((d) => d.doMes)) {
            break;
        }

        semanas.push(dias);
    }

    return semanas;
}

const DIAS_DA_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MESES = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
];

/** "2026-12-25" -> "sexta-feira, 25 de dezembro". */
export function descreverDia(data: string): string {
    const [ano, mes, dia] = data.split("-").map(Number);
    const semana = DIAS_DA_SEMANA[new Date(ano, mes - 1, dia).getDay()];

    return `${semana}, ${dia} de ${MESES[mes - 1]}`;
}

/** Siglas da semana de um treino: [1, 3, 5] -> "seg, qua, sex". */
export function descreverDiasDaSemana(dias: number[] | undefined): string {
    const siglas = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

    return dias === undefined || dias.length === 0
        ? "Sem dia fixo"
        : [...dias].sort((a, b) => a - b).map((dia) => siglas[dia]).join(", ");
}

// ---------------------------------------------------------------- eventos

function adicionar(mapa: Map<string, Evento[]>, evento: Evento) {
    const lista = mapa.get(evento.data);

    if (lista === undefined) {
        mapa.set(evento.data, [evento]);
    } else {
        lista.push(evento);
    }
}

function eventosDeTreino(exercicios: Exercicio[], mes: string, mapa: Map<string, Evento[]>) {
    const [ano, numero] = mes.split("-").map(Number);

    for (const exercicio of exercicios) {
        const planejados = new Set(exercicio.diasDaSemana ?? []);
        const destino: Destino = { tela: "Exercise", params: { id: exercicio.id, nome: exercicio.nome } };

        // Registros do mês, pelo dia local (o último do dia é o que aparece).
        const feitosNoDia = new Map<string, Exercicio["registros"][number]>();
        for (const registro of exercicio.registros) {
            const dia = diaDeUmInstante(registro.data);

            if (dia.startsWith(`${mes}-`)) {
                feitosNoDia.set(dia, registro);
            }
        }

        for (let dia = 1; dia <= diasNoMes(mes); dia++) {
            const data = `${mes}-${doisDigitos(dia)}`;
            const planejado = planejados.has(new Date(ano, numero - 1, dia).getDay());
            const feito = feitosNoDia.get(data);

            if (!planejado && feito === undefined) {
                continue;
            }

            adicionar(mapa, {
                id: `treino-${exercicio.id}-${data}`,
                tipo: "treino",
                data,
                titulo: exercicio.nome,
                detalhe: feito === undefined ? "Treino planejado" : `Feito: ${descreverRegistro(feito)}`,
                hora: null,
                feito: feito !== undefined,
                destino,
            });
        }
    }
}

function eventosDeGastos(transacoes: Transacao[], mes: string, mapa: Map<string, Evento[]>) {
    const porDia = new Map<string, { total: number; quantidade: number }>();

    for (const transacao of transacoes) {
        if (transacao.tipo !== "gasto" || !transacao.data.startsWith(`${mes}-`)) {
            continue;
        }

        const atual = porDia.get(transacao.data) ?? { total: 0, quantidade: 0 };
        porDia.set(transacao.data, { total: atual.total - transacao.valor, quantidade: atual.quantidade + 1 });
    }

    for (const [data, { total, quantidade }] of porDia) {
        if (total <= 0) {
            continue;
        }

        adicionar(mapa, {
            id: `gastos-${data}`,
            tipo: "gastos",
            data,
            titulo: "Gastos do dia",
            detalhe: `${formatarMoeda(total)} · ${quantidade === 1 ? "1 transação" : `${quantidade} transações`}`,
            hora: null,
            feito: false,
            destino: { tela: "Finances", params: { mes, dia: data } },
        });
    }
}

/**
 * Monta os eventos de cada dia do mês ("AAAA-MM") a partir de todas as fontes.
 * Devolve um mapa dia -> eventos, já em ordem (tipo e, dentro do tipo, hora).
 */
export function montarEventos(fontes: FontesDoCalendario, mes: string): Map<string, Evento[]> {
    const mapa = new Map<string, Evento[]>();
    const ano = Number(mes.slice(0, 4));

    for (const feriado of fontes.feriados) {
        if (feriado.date.startsWith(`${mes}-`)) {
            adicionar(mapa, {
                id: `feriado-${feriado.date}`,
                tipo: "feriado",
                data: feriado.date,
                titulo: feriado.name,
                detalhe: "Feriado nacional",
                hora: null,
                feito: false,
                destino: { tela: "Holidays", params: { ano, data: feriado.date } },
            });
        }
    }

    if (fontes.renda !== null && fontes.renda.diaDoPagamento !== null) {
        adicionar(mapa, {
            id: `pagamento-${mes}`,
            tipo: "pagamento",
            data: diaNoMes(mes, fontes.renda.diaDoPagamento),
            titulo: "Dia do pagamento",
            detalhe: fontes.renda.valorMensal > 0 ? formatarMoeda(fontes.renda.valorMensal) : null,
            hora: null,
            feito: false,
            destino: { tela: "Finances", params: { mes } },
        });
    }

    for (const conta of fontes.contas) {
        adicionar(mapa, {
            id: `conta-${conta.id}-${mes}`,
            tipo: "conta",
            data: diaNoMes(mes, conta.dia),
            titulo: conta.nome,
            detalhe: `${formatarMoeda(conta.valor)} · ${conta.categoria}`,
            hora: null,
            feito: false,
            destino: { tela: "Bills", params: { destaque: conta.id } },
        });
    }

    for (const lembrete of fontes.lembretes) {
        const data = diaDeUmInstante(lembrete.quando);

        if (data.startsWith(`${mes}-`)) {
            adicionar(mapa, {
                id: `lembrete-${lembrete.id}`,
                tipo: "lembrete",
                data,
                titulo: lembrete.titulo,
                detalhe: lembrete.texto === "" ? null : lembrete.texto,
                hora: horaDeUmInstante(lembrete.quando),
                feito: lembrete.concluido,
                destino: { tela: "Reminders", params: { destaque: lembrete.id } },
            });
        }
    }

    eventosDeTreino(fontes.exercicios, mes, mapa);
    eventosDeGastos(fontes.transacoes, mes, mapa);

    for (const lista of mapa.values()) {
        lista.sort(
            (a, b) =>
                ORDEM_DOS_TIPOS.indexOf(a.tipo) - ORDEM_DOS_TIPOS.indexOf(b.tipo) ||
                (a.hora ?? "").localeCompare(b.hora ?? "") ||
                a.titulo.localeCompare(b.titulo, "pt-BR")
        );
    }

    return mapa;
}

/** Tipos presentes no dia, sem repetir, na ordem padrão (para os pontinhos da grade). */
export function tiposDoDia(eventos: Evento[] | undefined): TipoDeEvento[] {
    if (eventos === undefined) {
        return [];
    }

    return ORDEM_DOS_TIPOS.filter((tipo) => eventos.some((evento) => evento.tipo === tipo));
}

/** Resumo do mês para o topo do calendário: quanto as contas fixas somam. */
export function totalDasContas(contas: ContaFixa[]): number {
    return Math.round(contas.reduce((soma, conta) => soma + conta.valor, 0) * 100) / 100;
}
