import { Exercicio } from "../types/gym";
import { contarComPlural } from "../utils/formatacao";
import { descreverRegistro } from "./registros";
import { Resultado, falha, sucesso } from "./resultado";

// Regras dos exercícios (tela de Treino e cartão da tela Início).

const TAMANHO_MAXIMO_DO_NOME = 80;

export function validarNomeDoExercicio(nome: string): Resultado<string> {
    const limpo = nome.trim();

    if (limpo === "") {
        return falha("Escreva o nome do exercício.");
    }

    if (limpo.length > TAMANHO_MAXIMO_DO_NOME) {
        return falha(`O nome pode ter no máximo ${TAMANHO_MAXIMO_DO_NOME} caracteres.`);
    }

    return sucesso(limpo);
}

/** "Último: 80 kg · 3x10" ou "Sem registros". */
export function descreverUltimoRegistro(exercicio: Exercicio): string {
    const ultimo = exercicio.registros[exercicio.registros.length - 1];

    return ultimo === undefined ? "Sem registros" : `Último: ${descreverRegistro(ultimo)}`;
}

/** "Nenhum exercício", "1 exercício", "5 exercícios". */
export function textoDosExercicios(total: number): string {
    return total === 0 ? "Nenhum exercício" : contarComPlural(total, "exercício");
}
