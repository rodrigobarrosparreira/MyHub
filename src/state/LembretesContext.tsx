import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import type { ReactNode } from "react";
import { Lembrete } from "../types/lembrete";
import { lerCache, gravarCache } from "../storage/lembretes";
import { descreverErro, ficouSemConexao } from "../api/http";
import {
    listarLembretes,
    criarLembrete,
    atualizarLembrete,
    removerLembrete,
} from "../api/lembretes";
import { agendarNotificacao, cancelarNotificacao } from "../notifications/lembretes";
import { resumirLembretes } from "../dominio/lembretes";
import { ESTADO_INICIAL_DOS_LEMBRETES, reduzirLembretes } from "./lembretesReducer";

// ESTADO GLOBAL 2 — LEMBRETES
//
// Por que global: três telas mexem na mesma lista.
//
//   - Lembretes (src/screens/Reminders.tsx) cria, conclui e apaga;
//   - Feriados (src/screens/Holidays.tsx) cria lembrete a partir de um feriado;
//   - Início (src/screens/Home.tsx) mostra quantos estão pendentes e qual é o
//     próximo (a tela de Perfil também mostra o contador).
//
// Antes da Etapa 7 cada uma dessas telas tinha a sua própria lista em useState
// e buscava tudo de novo no backend ao receber o foco. Resultado: a mesma
// informação carregada três vezes e telas desencontradas — criar um lembrete em
// Feriados não mexia no contador do Início até o usuário entrar e sair da tela.
//
// Agora a lista mora aqui, e junto com ela as regras do lembrete: agendar a
// notificação no aparelho antes de salvar e cancelá-la quando o lembrete é
// concluído, apagado ou quando o servidor recusa a gravação. As telas só
// chamam as ações e desenham o resultado.
//
// Mecanismo: Context API + useReducer, o mesmo de PerfilContext. O reducer fica
// em ./lembretesReducer.ts (função pura, testada à parte). Cada operação
// despacha uma ação descrevendo o que mudou (adicionou, atualizou, removeu) em
// vez de montar a lista nova na tela — assim duas operações disparadas quase ao
// mesmo tempo não sobrescrevem uma à outra.

export type DadosDoLembrete = {
    titulo: string;
    texto: string;
    quando: Date;
};

type ValorDoContexto = {
    /** Lista completa, já ordenada da data mais próxima para a mais distante. */
    lembretes: Lembrete[];
    carregando: boolean;
    erro: string | null;
    semConexao: boolean;
    /** Quantos ainda não foram concluídos (usado nos cartões de Início e Perfil). */
    pendentes: number;
    /** Próximo lembrete pendente ainda no futuro, ou null. */
    proximo: Lembrete | null;
    recarregar: (mostrarCarregando?: boolean) => Promise<void>;
    /** Cria o lembrete e agenda a notificação. Lança erro se o servidor recusar. */
    adicionar: (dados: DadosDoLembrete) => Promise<Lembrete>;
    /** Marca como concluído (ou reabre), cancelando a notificação quando conclui. */
    alternarConcluido: (lembrete: Lembrete) => Promise<boolean>;
    apagar: (lembrete: Lembrete) => Promise<void>;
};

const LembretesContext = createContext<ValorDoContexto | null>(null);

export function LembretesProvider({ children }: { children: ReactNode }) {
    const [estado, despachar] = useReducer(reduzirLembretes, ESTADO_INICIAL_DOS_LEMBRETES);

    // Busca no backend. Se o servidor não responder, cai para a última cópia
    // gravada no aparelho e marca `semConexao` para a tela avisar.
    const recarregar = useCallback(async (mostrarCarregando = true) => {
        if (mostrarCarregando) {
            despachar({ tipo: "comecouCarregar" });
        }

        try {
            const lista = await listarLembretes();

            despachar({ tipo: "recebeuDoServidor", lista });
        } catch (problema) {
            despachar({
                tipo: "falhou",
                lista: await lerCache(),
                erro: descreverErro(problema),
                semConexao: ficouSemConexao(problema),
            });
        }
    }, []);

    useEffect(() => {
        recarregar();
    }, [recarregar]);

    // O cache local acompanha o estado global: qualquer mudança na lista é
    // gravada no aparelho, sem cada ação ter de se lembrar disso.
    useEffect(() => {
        if (estado.sincronizado) {
            gravarCache(estado.lista);
        }
    }, [estado.lista, estado.sincronizado]);

    const adicionar = useCallback(async (dados: DadosDoLembrete): Promise<Lembrete> => {
        const { titulo, texto, quando } = dados;

        // A notificação é agendada no próprio aparelho; o backend só guarda o
        // identificador devolvido pelo sistema para conseguir cancelá-la depois.
        // Em ambiente sem notificações, `notificacaoId` vem null e o lembrete
        // continua sendo salvo.
        const notificacaoId = await agendarNotificacao(titulo, texto, quando);

        try {
            const criado = await criarLembrete({
                titulo,
                texto,
                quando: quando.toISOString(),
                notificacaoId,
            });

            despachar({ tipo: "adicionou", lembrete: criado });

            return criado;
        } catch (problema) {
            // Se o servidor recusou, o aviso agendado não deve sobrar no aparelho.
            if (notificacaoId !== null) {
                await cancelarNotificacao(notificacaoId);
            }

            throw problema;
        }
    }, []);

    const alternarConcluido = useCallback(async (lembrete: Lembrete): Promise<boolean> => {
        const concluindo = !lembrete.concluido;

        const alterado = await atualizarLembrete(lembrete.id, {
            concluido: concluindo,
            notificacaoId: concluindo ? null : lembrete.notificacaoId,
        });

        if (concluindo && lembrete.notificacaoId !== null) {
            await cancelarNotificacao(lembrete.notificacaoId);
        }

        despachar({ tipo: "atualizou", lembrete: alterado });

        return concluindo;
    }, []);

    const apagar = useCallback(async (lembrete: Lembrete) => {
        await removerLembrete(lembrete.id);

        if (lembrete.notificacaoId !== null) {
            await cancelarNotificacao(lembrete.notificacaoId);
        }

        despachar({ tipo: "removeu", id: lembrete.id });
    }, []);

    const valor = useMemo<ValorDoContexto>(() => {
        // As contas (ordenar, contar pendentes, achar o próximo) são regras de
        // negócio puras e ficam em src/dominio/lembretes.ts.
        const { ordenados, pendentes, proximo } = resumirLembretes(estado.lista);

        return {
            lembretes: ordenados,
            carregando: estado.carregando,
            erro: estado.erro,
            semConexao: estado.semConexao,
            pendentes,
            proximo,
            recarregar,
            adicionar,
            alternarConcluido,
            apagar,
        };
    }, [estado, recarregar, adicionar, alternarConcluido, apagar]);

    return <LembretesContext.Provider value={valor}>{children}</LembretesContext.Provider>;
}

/** Acesso à lista global de lembretes. Só funciona dentro de <LembretesProvider>. */
export function useLembretes(): ValorDoContexto {
    const valor = useContext(LembretesContext);

    if (valor === null) {
        throw new Error("useLembretes precisa estar dentro de <LembretesProvider>.");
    }

    return valor;
}
