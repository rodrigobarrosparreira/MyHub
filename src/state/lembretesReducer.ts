import { Lembrete } from "../types/lembrete";

// Transições do estado global de lembretes.
//
// Fica separado de LembretesContext.tsx para poder ser testado como função pura:
// recebe o estado e uma ação, devolve o estado novo, sem rede nem React.

export type EstadoDosLembretes = {
    lista: Lembrete[];
    carregando: boolean;
    /** Mensagem do último erro de comunicação, ou null. */
    erro: string | null;
    /** true quando o erro foi o servidor não responder (aí vale o cache local). */
    semConexao: boolean;
    /** false até a primeira busca terminar; evita gravar cache vazio por cima do salvo. */
    sincronizado: boolean;
};

export type AcaoDosLembretes =
    | { tipo: "comecouCarregar" }
    | { tipo: "recebeuDoServidor"; lista: Lembrete[] }
    | { tipo: "falhou"; lista: Lembrete[]; erro: string; semConexao: boolean }
    | { tipo: "adicionou"; lembrete: Lembrete }
    | { tipo: "atualizou"; lembrete: Lembrete }
    | { tipo: "removeu"; id: string };

export const ESTADO_INICIAL_DOS_LEMBRETES: EstadoDosLembretes = {
    lista: [],
    carregando: true,
    erro: null,
    semConexao: false,
    sincronizado: false,
};

export function reduzirLembretes(
    estado: EstadoDosLembretes,
    acao: AcaoDosLembretes
): EstadoDosLembretes {
    switch (acao.tipo) {
        case "comecouCarregar":
            return { ...estado, carregando: true };

        case "recebeuDoServidor":
            return {
                lista: acao.lista,
                carregando: false,
                erro: null,
                semConexao: false,
                sincronizado: true,
            };

        case "falhou":
            return {
                lista: acao.lista,
                carregando: false,
                erro: acao.erro,
                semConexao: acao.semConexao,
                sincronizado: true,
            };

        case "adicionou":
            return { ...estado, lista: [...estado.lista, acao.lembrete] };

        case "atualizou":
            return {
                ...estado,
                lista: estado.lista.map((l) => (l.id === acao.lembrete.id ? acao.lembrete : l)),
            };

        case "removeu":
            return { ...estado, lista: estado.lista.filter((l) => l.id !== acao.id) };
    }
}
