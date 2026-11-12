import { Resumo } from "../types/resumo";
import { requisitar } from "./http";

// Panorama mostrado na tela inicial, montado pelo backend em uma consulta só.

export function buscarResumo(): Promise<Resumo> {
    return requisitar<Resumo>("/api/resumo");
}
