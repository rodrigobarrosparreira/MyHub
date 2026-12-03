import { Perfil, PERFIL_VAZIO } from "../types/perfil";

// Transições do estado global do perfil, separadas de PerfilContext.tsx para
// serem testadas como função pura.

export type EstadoDoPerfil = {
    perfil: Perfil;
    /** false até o AsyncStorage responder, para a tela não piscar o estado vazio. */
    carregado: boolean;
};

export type AcaoDoPerfil =
    | { tipo: "carregou"; perfil: Perfil }
    | { tipo: "definiuNome"; nome: string }
    | { tipo: "definiuFoto"; fotoUri: string | null };

export const ESTADO_INICIAL_DO_PERFIL: EstadoDoPerfil = {
    perfil: PERFIL_VAZIO,
    carregado: false,
};

export function reduzirPerfil(estado: EstadoDoPerfil, acao: AcaoDoPerfil): EstadoDoPerfil {
    switch (acao.tipo) {
        case "carregou":
            return { perfil: acao.perfil, carregado: true };

        case "definiuNome":
            return { ...estado, perfil: { ...estado.perfil, nome: acao.nome } };

        case "definiuFoto":
            return { ...estado, perfil: { ...estado.perfil, fotoUri: acao.fotoUri } };
    }
}
