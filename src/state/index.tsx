import type { ReactNode } from "react";
import { PerfilProvider } from "./PerfilContext";
import { LembretesProvider } from "./LembretesContext";

export { usePerfil } from "./PerfilContext";
export { useLembretes } from "./LembretesContext";
export type { DadosDoLembrete } from "./LembretesContext";

/**
 * Reúne os provedores de estado global do aplicativo.
 *
 * Fica por fora do NavigationContainer, em App.tsx: assim o estado sobrevive à
 * troca de telas (o React Navigation desmonta e remonta telas o tempo todo) e
 * continua o mesmo para o menu circular, que é desenhado fora da navegação.
 */
export function EstadoGlobal({ children }: { children: ReactNode }) {
    return (
        <PerfilProvider>
            <LembretesProvider>{children}</LembretesProvider>
        </PerfilProvider>
    );
}
