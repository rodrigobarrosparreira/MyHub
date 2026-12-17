import {
    Categoria,
    ContaFixa,
    MesDoHistorico,
    Renda,
    ResultadoDaImportacao,
    Sincronizacao,
    Transacao,
    TransacaoImportada,
} from "../types/financas";
import { requisitar } from "./http";

// Chamadas do módulo de Finanças no backend.

/** O servidor aceita até 300 por envio (limite de tamanho do corpo). */
const POR_ENVIO = 200;

export function listarTransacoes(mes: string): Promise<Transacao[]> {
    return requisitar<Transacao[]>(`/api/financas/transacoes?mes=${encodeURIComponent(mes)}`);
}

/**
 * Envia as transações lidas do CSV em partes e soma o resultado.
 *
 * Se uma parte falhar, as anteriores já ficaram salvas; reenviar o mesmo
 * arquivo é seguro, porque o servidor ignora as transações repetidas.
 */
export async function importarTransacoes(transacoes: TransacaoImportada[]): Promise<ResultadoDaImportacao> {
    const total: ResultadoDaImportacao = { importadas: 0, repetidas: 0, daSincronizacao: 0 };

    for (let inicio = 0; inicio < transacoes.length; inicio += POR_ENVIO) {
        const parte = await requisitar<ResultadoDaImportacao>("/api/financas/importacoes", {
            metodo: "POST",
            corpo: { transacoes: transacoes.slice(inicio, inicio + POR_ENVIO) },
        });

        total.importadas += parte.importadas;
        total.repetidas += parte.repetidas;
        // Servidor de versão anterior não manda o campo.
        total.daSincronizacao += parte.daSincronizacao ?? 0;
    }

    return total;
}

// ---------------------------------------------------------------- Open Finance

export function obterSincronizacao(): Promise<Sincronizacao> {
    return requisitar<Sincronizacao>("/api/financas/sincronizacao");
}

/**
 * Pede ao servidor uma sincronização agora e espera ela terminar. Pode levar
 * alguns segundos (vários bancos e páginas), por isso o tempo limite é maior.
 */
export function sincronizarAgora(): Promise<{ importadas: number; falhas: number; situacao: Sincronizacao }> {
    return requisitar("/api/financas/sincronizacao", { metodo: "POST", tempoLimite: 60_000 });
}

export function mudarCategoria(
    id: string,
    categoria: string,
    lembrar: boolean
): Promise<{ transacao: Transacao; alteradas: number }> {
    return requisitar(`/api/financas/transacoes/${encodeURIComponent(id)}`, {
        metodo: "PUT",
        corpo: { categoria, lembrar },
    });
}

/** "O que foi?": null apaga. Com `lembrar`, vale para as outras do mesmo lugar e as próximas. */
export function definirApelido(
    id: string,
    apelido: string | null,
    lembrar: boolean
): Promise<{ transacao: Transacao; alteradas: number }> {
    return requisitar(`/api/financas/transacoes/${encodeURIComponent(id)}/apelido`, {
        metodo: "PUT",
        corpo: { apelido, lembrar },
    });
}

export function removerTransacao(id: string): Promise<void> {
    return requisitar<void>(`/api/financas/transacoes/${encodeURIComponent(id)}`, { metodo: "DELETE" });
}

export function apagarMes(mes: string): Promise<{ apagadas: number }> {
    return requisitar(`/api/financas/transacoes?mes=${encodeURIComponent(mes)}`, { metodo: "DELETE" });
}

export function obterRenda(): Promise<Renda> {
    return requisitar<Renda>("/api/financas/renda");
}

export function salvarRenda(renda: Renda): Promise<Renda> {
    return requisitar<Renda>("/api/financas/renda", { metodo: "PUT", corpo: renda });
}

export function listarCategorias(): Promise<Categoria[]> {
    return requisitar<Categoria[]>("/api/financas/categorias");
}

export function criarCategoria(nome: string): Promise<Categoria> {
    return requisitar<Categoria>("/api/financas/categorias", { metodo: "POST", corpo: { nome } });
}

/** Exclui a categoria; as transações dela vão para "Outros". */
export function removerCategoria(nome: string): Promise<{ movidas: number }> {
    return requisitar(`/api/financas/categorias/${encodeURIComponent(nome)}`, { metodo: "DELETE" });
}

/** Totais dos `meses` meses que terminam em `ate` ("AAAA-MM"), do mais antigo ao mais recente. */
export function buscarHistorico(ate: string, meses = 6): Promise<MesDoHistorico[]> {
    return requisitar<MesDoHistorico[]>(
        `/api/financas/historico?ate=${encodeURIComponent(ate)}&meses=${meses}`
    );
}

// ---------------------------------------------------------------- contas fixas

export type DadosDaConta = Omit<ContaFixa, "id">;

export function listarContas(): Promise<ContaFixa[]> {
    return requisitar<ContaFixa[]>("/api/financas/contas");
}

export function criarConta(dados: DadosDaConta): Promise<ContaFixa> {
    return requisitar<ContaFixa>("/api/financas/contas", { metodo: "POST", corpo: dados });
}

export function atualizarConta(id: string, dados: DadosDaConta): Promise<ContaFixa> {
    return requisitar<ContaFixa>(`/api/financas/contas/${encodeURIComponent(id)}`, { metodo: "PUT", corpo: dados });
}

export function removerConta(id: string): Promise<void> {
    return requisitar<void>(`/api/financas/contas/${encodeURIComponent(id)}`, { metodo: "DELETE" });
}
