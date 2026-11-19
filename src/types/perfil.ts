/**
 * Perfil do usuário do aplicativo.
 *
 * É um dado do aparelho, não do backend: a foto é um arquivo que vive na pasta
 * do app e o nome é usado só para personalizar as telas. Por isso ele não tem
 * rota na API — quem guarda é o AsyncStorage (src/storage/perfil.ts).
 */
export type Perfil = {
    /** Nome exibido nas saudações. Vazio quando o usuário ainda não escreveu. */
    nome: string;
    /** Caminho (`file://...`) da foto salva na pasta do app, ou null. */
    fotoUri: string | null;
};

export const PERFIL_VAZIO: Perfil = {
    nome: "",
    fotoUri: null,
};

/**
 * Iniciais usadas no lugar da foto quando não existe imagem.
 * "Rodrigo Barros" -> "RB"; sem nome -> "?".
 */
export function iniciaisDoNome(nome: string): string {
    const partes = nome.trim().split(/\s+/).filter((parte) => parte !== "");

    if (partes.length === 0) {
        return "?";
    }

    const primeira = partes[0][0];
    const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";

    return (primeira + ultima).toUpperCase();
}
