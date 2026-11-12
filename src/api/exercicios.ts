import { Exercicio, Registro } from "../types/gym";
import { requisitar } from "./http";

// Chamadas de exercícios e de registros de treino no backend.

export type DadosDoRegistro = {
    peso: number;
    series: number;
    repeticoes: number;
};

export function listarExercicios(): Promise<Exercicio[]> {
    return requisitar<Exercicio[]>("/api/exercicios");
}

export function obterExercicio(id: string): Promise<Exercicio> {
    return requisitar<Exercicio>(`/api/exercicios/${id}`);
}

export function criarExercicio(nome: string): Promise<Exercicio> {
    return requisitar<Exercicio>("/api/exercicios", { metodo: "POST", corpo: { nome } });
}

export function renomearExercicio(id: string, nome: string): Promise<Exercicio> {
    return requisitar<Exercicio>(`/api/exercicios/${id}`, { metodo: "PUT", corpo: { nome } });
}

export function removerExercicio(id: string): Promise<void> {
    return requisitar<void>(`/api/exercicios/${id}`, { metodo: "DELETE" });
}

export function criarRegistro(exercicioId: string, dados: DadosDoRegistro): Promise<Registro> {
    return requisitar<Registro>(`/api/exercicios/${exercicioId}/registros`, {
        metodo: "POST",
        corpo: dados,
    });
}

export function atualizarRegistro(
    exercicioId: string,
    registroId: string,
    dados: DadosDoRegistro
): Promise<Registro> {
    return requisitar<Registro>(`/api/exercicios/${exercicioId}/registros/${registroId}`, {
        metodo: "PUT",
        corpo: dados,
    });
}

export function removerRegistro(exercicioId: string, registroId: string): Promise<void> {
    return requisitar<void>(`/api/exercicios/${exercicioId}/registros/${registroId}`, {
        metodo: "DELETE",
    });
}
