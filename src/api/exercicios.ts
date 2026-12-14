import { Exercicio, Registro } from "../types/gym";
import { DadosDoRegistro } from "../dominio/registros";
import { requisitar } from "./http";

// Chamadas de exercícios e de registros de treino no backend.
// Os ids vão codificados na URL (encodeURIComponent) para nunca alterarem o caminho.

export type { DadosDoRegistro };

export function listarExercicios(): Promise<Exercicio[]> {
    return requisitar<Exercicio[]>("/api/exercicios");
}

export function obterExercicio(id: string): Promise<Exercicio> {
    return requisitar<Exercicio>(`/api/exercicios/${encodeURIComponent(id)}`);
}

export function criarExercicio(nome: string): Promise<Exercicio> {
    return requisitar<Exercicio>("/api/exercicios", { metodo: "POST", corpo: { nome } });
}

export function renomearExercicio(id: string, nome: string): Promise<Exercicio> {
    return requisitar<Exercicio>(`/api/exercicios/${encodeURIComponent(id)}`, { metodo: "PUT", corpo: { nome } });
}

/** Dias da semana do treino (0 = domingo ... 6 = sábado). */
export function definirDiasDaSemana(id: string, diasDaSemana: number[]): Promise<Exercicio> {
    return requisitar<Exercicio>(`/api/exercicios/${encodeURIComponent(id)}/dias`, {
        metodo: "PUT",
        corpo: { diasDaSemana },
    });
}

export function removerExercicio(id: string): Promise<void> {
    return requisitar<void>(`/api/exercicios/${encodeURIComponent(id)}`, { metodo: "DELETE" });
}

export function criarRegistro(exercicioId: string, dados: DadosDoRegistro): Promise<Registro> {
    return requisitar<Registro>(`/api/exercicios/${encodeURIComponent(exercicioId)}/registros`, {
        metodo: "POST",
        corpo: dados,
    });
}

export function atualizarRegistro(
    exercicioId: string,
    registroId: string,
    dados: DadosDoRegistro
): Promise<Registro> {
    return requisitar<Registro>(`/api/exercicios/${encodeURIComponent(exercicioId)}/registros/${encodeURIComponent(registroId)}`, {
        metodo: "PUT",
        corpo: dados,
    });
}

export function removerRegistro(exercicioId: string, registroId: string): Promise<void> {
    return requisitar<void>(`/api/exercicios/${encodeURIComponent(exercicioId)}/registros/${encodeURIComponent(registroId)}`, {
        metodo: "DELETE",
    });
}
