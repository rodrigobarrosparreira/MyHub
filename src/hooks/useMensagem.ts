import { useCallback, useEffect, useRef, useState } from "react";
import { vibrar } from "../device/vibracao";

/**
 * Mensagem de sucesso que aparece por alguns segundos e some sozinha.
 * Usada para dar retorno das operações sem travar a tela com um Alert.
 * Junto com o texto, o aparelho dá uma vibração curta de sucesso.
 */
export function useMensagem(duracao = 2500) {
    const [mensagem, setMensagem] = useState<string | null>(null);
    const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);

    const mostrar = useCallback(
        (texto: string) => {
            if (relogio.current !== null) {
                clearTimeout(relogio.current);
            }

            setMensagem(texto);
            vibrar("sucesso");
            relogio.current = setTimeout(() => setMensagem(null), duracao);
        },
        [duracao]
    );

    useEffect(() => {
        return () => {
            if (relogio.current !== null) {
                clearTimeout(relogio.current);
            }
        };
    }, []);

    return { mensagem, mostrar };
}
