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
