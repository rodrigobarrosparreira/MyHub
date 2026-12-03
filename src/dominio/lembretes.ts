import { Lembrete } from "../types/lembrete";
import { contarComPlural } from "../utils/formatacao";
import { Resultado, falha, sucesso } from "./resultado";

// Regras dos lembretes, sem React e sem rede.
//
// Usadas pela tela de Lembretes (validação do formulário) e pelo estado global
// (src/state/LembretesContext.tsx), que calcula pendentes e próximo lembrete.

const UMA_HORA = 60 * 60 * 1000;

/** Sugestão de horário do formulário: daqui a uma hora, sem segundos. */
export function daquiUmaHora(agora: number = Date.now()): Date {
    const data = new Date(agora + UMA_HORA);
    data.setSeconds(0, 0);

    return data;
}

export type FormularioDoLembrete = {
    titulo: string;
    texto: string;
    quando: Date;
};

/** Confere o formulário e devolve os dados já limpos (sem espaços nas pontas). */
export function validarNovoLembrete(
    formulario: FormularioDoLembrete,
    agora: number = Date.now()
): Resultado<FormularioDoLembrete> {
    const titulo = formulario.titulo.trim();

    if (titulo === "") {
        return falha("O lembrete precisa de um título.");
    }

    if (titulo.length > 80) {
        return falha("O título pode ter no máximo 80 caracteres.");
    }

    if (Number.isNaN(formulario.quando.getTime()) || formulario.quando.getTime() <= agora) {
        return falha("Escolha uma data e hora que ainda não passaram.");
    }

    return sucesso({ titulo, texto: formulario.texto.trim(), quando: formulario.quando });
}

/** Cópia da lista ordenada da data mais próxima para a mais distante. */
export function ordenarPorData(lista: Lembrete[]): Lembrete[] {
    return [...lista].sort((a, b) => new Date(a.quando).getTime() - new Date(b.quando).getTime());
}

export type PanoramaDosLembretes = {
    ordenados: Lembrete[];
    pendentes: number;
    proximo: Lembrete | null;
};

/** Junta o que as telas Início e Perfil mostram sobre os lembretes. */
export function resumirLembretes(lista: Lembrete[], agora: number = Date.now()): PanoramaDosLembretes {
    const ordenados = ordenarPorData(lista);
    const pendentes = ordenados.filter((lembrete) => !lembrete.concluido);
    const proximo = pendentes.find((lembrete) => new Date(lembrete.quando).getTime() > agora);

    return {
        ordenados,
        pendentes: pendentes.length,
        proximo: proximo ?? null,
    };
}

/** "Nada pendente", "1 pendente", "4 pendentes". */
export function textoDosPendentes(pendentes: number): string {
    return pendentes === 0 ? "Nada pendente" : contarComPlural(pendentes, "pendente");
}
