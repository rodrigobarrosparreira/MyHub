import { Registro } from "../types/gym";
import { lerNumero } from "../utils/formatacao";
import { Resultado, falha, sucesso } from "./resultado";

// Regras dos registros de treino (peso, séries e repetições).
//
// A validação estava dentro de src/screens/Exercise.tsx, misturada com
// Alert.alert. Separada aqui, ela fica igual à do backend
// (server/validacao.js) e pode ser testada sem montar a tela.

export type DadosDoRegistro = {
    peso: number;
    series: number;
    repeticoes: number;
};

export type FormularioDoRegistro = {
    peso: string;
    series: string;
    repeticoes: string;
};

const PESO_MAXIMO = 1000;
const SERIES_MAXIMAS = 100;
const REPETICOES_MAXIMAS = 1000;

export function validarRegistro(formulario: FormularioDoRegistro): Resultado<DadosDoRegistro> {
    const { peso, series, repeticoes } = formulario;

    if (peso.trim() === "" || series.trim() === "" || repeticoes.trim() === "") {
        return falha("Preencha peso, séries e repetições.");
    }

    const dados = {
        peso: lerNumero(peso),
        series: lerNumero(series),
        repeticoes: lerNumero(repeticoes),
    };

    if (Object.values(dados).some((valor) => !Number.isFinite(valor))) {
        return falha("Peso, séries e repetições precisam ser números.");
    }

    if (dados.peso <= 0 || dados.series <= 0 || dados.repeticoes <= 0) {
        return falha("Os valores precisam ser maiores que zero.");
    }

    if (!Number.isInteger(dados.series) || !Number.isInteger(dados.repeticoes)) {
        return falha("Séries e repetições precisam ser números inteiros.");
    }

    if (
        dados.peso > PESO_MAXIMO ||
        dados.series > SERIES_MAXIMAS ||
        dados.repeticoes > REPETICOES_MAXIMAS
    ) {
        return falha(
            `Limites: até ${PESO_MAXIMO} kg, ${SERIES_MAXIMAS} séries e ${REPETICOES_MAXIMAS} repetições.`
        );
    }

    return sucesso(dados);
}

/** Preenche o formulário com um registro existente (para edição). */
export function formularioDoRegistro(registro: Registro): FormularioDoRegistro {
    return {
        peso: String(registro.peso),
        series: String(registro.series),
        repeticoes: String(registro.repeticoes),
    };
}

/** "80 kg · 3x10" */
export function descreverRegistro(registro: Pick<Registro, "peso" | "series" | "repeticoes">): string {
    return `${registro.peso} kg · ${registro.series}x${registro.repeticoes}`;
}

/**
 * Quanto o peso mudou em relação ao treino anterior, com duas casas.
 * Sem treino anterior, a diferença é zero.
 */
export function diferencaDePeso(atual: Registro, anterior: Registro | undefined): number {
    if (anterior === undefined) {
        return 0;
    }

    return Math.round((atual.peso - anterior.peso) * 100) / 100;
}

/** "+2.5 kg" / "-1 kg" */
export function textoDaDiferenca(diferenca: number): string {
    return `${diferenca > 0 ? "+" : ""}${diferenca} kg`;
}
