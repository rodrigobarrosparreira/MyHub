// Formatação de textos exibidos nas telas.
//
// Antes desta etapa, `formatarDataHora` estava copiada em Home.tsx e em
// Reminders.tsx, e a regra do plural ("1 pendente" / "2 pendentes") estava
// escrita três vezes. Agora existe uma versão só, coberta por testes.

/** "2026-12-25T12:00:00.000Z" -> "25/12/2026 às 09:00" (no fuso do aparelho). */
export function formatarDataHora(iso: string): string {
    const data = new Date(iso);
    const dia = data.toLocaleDateString("pt-BR");
    const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    return `${dia} às ${hora}`;
}

/** Hora no formato "09:05". */
export function formatarHora(data: Date): string {
    return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** contarComPlural(1, "pendente") -> "1 pendente"; (3, "exercício") -> "3 exercícios". */
export function contarComPlural(quantidade: number, singular: string, plural = `${singular}s`): string {
    return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

/** Converte "12,5" ou "12.5" em número. Texto vazio vira NaN (e não 0). */
export function lerNumero(texto: string): number {
    const limpo = texto.trim();

    return limpo === "" ? Number.NaN : Number(limpo.replace(",", "."));
}
