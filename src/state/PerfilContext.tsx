import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useReducer,
    useRef,
} from "react";
import type { ReactNode } from "react";
import { Perfil, PERFIL_VAZIO } from "../types/perfil";
import { lerPerfil, gravarPerfil } from "../storage/perfil";
import {
    escolherFoto,
    apagarFotoGuardada,
    fotoAindaExiste,
    OrigemDaFoto,
    ResultadoDaFoto,
} from "../device/fotos";

// ESTADO GLOBAL 1 — PERFIL DO USUÁRIO (nome + foto)
//
// Por que global: o perfil não pertence a nenhuma tela. A foto aparece no botão
// do menu circular (visível em todas as telas), o nome aparece na saudação da
// tela Início, e os dois são editados na tela Perfil. Se cada tela guardasse a
// sua própria cópia com useState, trocar a foto no Perfil não mudaria nada no
// menu nem no Início até alguém recarregar — e as telas ficariam mostrando
// informações diferentes do mesmo usuário ao mesmo tempo.
//
// Mecanismo: Context API + useReducer. O reducer concentra as transições do
// estado e o provider é o único lugar que grava no AsyncStorage, então não
// existe tela escrevendo perfil por fora.

type Estado = {
    perfil: Perfil;
    /** false até o AsyncStorage responder, para a tela não piscar o estado vazio. */
    carregado: boolean;
};

type Acao =
    | { tipo: "carregou"; perfil: Perfil }
    | { tipo: "definiuNome"; nome: string }
    | { tipo: "definiuFoto"; fotoUri: string | null };

const ESTADO_INICIAL: Estado = {
    perfil: PERFIL_VAZIO,
    carregado: false,
};

function reduzir(estado: Estado, acao: Acao): Estado {
    switch (acao.tipo) {
        case "carregou":
            return { perfil: acao.perfil, carregado: true };

        case "definiuNome":
            return { ...estado, perfil: { ...estado.perfil, nome: acao.nome } };

        case "definiuFoto":
            return { ...estado, perfil: { ...estado.perfil, fotoUri: acao.fotoUri } };
    }
}

type ValorDoContexto = {
    perfil: Perfil;
    carregado: boolean;
    /** Grava o nome no estado global e no aparelho. */
    definirNome: (nome: string) => Promise<void>;
    /**
     * Abre a câmera ou a galeria e, se der certo, troca a foto do perfil.
     * Devolve o resultado do recurso nativo para a tela avisar o usuário.
     */
    trocarFoto: (origem: OrigemDaFoto) => Promise<ResultadoDaFoto>;
    /** Remove a foto do perfil e apaga o arquivo guardado. */
    removerFoto: () => Promise<void>;
};

const PerfilContext = createContext<ValorDoContexto | null>(null);

export function PerfilProvider({ children }: { children: ReactNode }) {
    const [estado, despachar] = useReducer(reduzir, ESTADO_INICIAL);

    // Espelho do caminho da foto atual. Serve para as ações saberem qual
    // arquivo apagar sem depender do valor capturado na renderização.
    const fotoAtual = useRef<string | null>(null);

    useEffect(() => {
        fotoAtual.current = estado.perfil.fotoUri;
    }, [estado.perfil.fotoUri]);

    useEffect(() => {
        let ativo = true;

        (async () => {
            const salvo = await lerPerfil();

            if (!ativo) {
                return;
            }

            // O caminho pode estar gravado mas o arquivo já não existir (app
            // reinstalado, armazenamento limpo, foto que ficou só em área
            // temporária). Melhor abrir sem foto do que com um quadro vazio.
            const fotoValida = salvo.fotoUri !== null && fotoAindaExiste(salvo.fotoUri);

            despachar({
                tipo: "carregou",
                perfil: fotoValida ? salvo : { ...salvo, fotoUri: null },
            });
        })();

        return () => {
            ativo = false;
        };
    }, []);

    // O aparelho acompanha o estado global: toda mudança no perfil é gravada,
    // sem cada ação ter de se lembrar disso. Só depois do carregamento, para não
    // escrever o perfil vazio por cima do que estava salvo.
    useEffect(() => {
        if (estado.carregado) {
            gravarPerfil(estado.perfil);
        }
    }, [estado.perfil, estado.carregado]);

    const definirNome = useCallback(async (nome: string) => {
        despachar({ tipo: "definiuNome", nome: nome.trim() });
    }, []);

    const trocarFoto = useCallback(async (origem: OrigemDaFoto): Promise<ResultadoDaFoto> => {
        const resultado = await escolherFoto(origem);

        if (resultado.situacao !== "ok") {
            return resultado;
        }

        const anterior = fotoAtual.current;

        despachar({ tipo: "definiuFoto", fotoUri: resultado.uri });

        // A foto antiga virou lixo: não precisa mais ocupar espaço.
        if (anterior !== null && anterior !== resultado.uri) {
            await apagarFotoGuardada(anterior);
        }

        return resultado;
    }, []);

    const removerFoto = useCallback(async () => {
        const anterior = fotoAtual.current;

        despachar({ tipo: "definiuFoto", fotoUri: null });
        await apagarFotoGuardada(anterior);
    }, []);

    const valor = useMemo<ValorDoContexto>(
        () => ({
            perfil: estado.perfil,
            carregado: estado.carregado,
            definirNome,
            trocarFoto,
            removerFoto,
        }),
        [estado.perfil, estado.carregado, definirNome, trocarFoto, removerFoto]
    );

    return <PerfilContext.Provider value={valor}>{children}</PerfilContext.Provider>;
}

/** Acesso ao perfil global. Só funciona dentro de <PerfilProvider>. */
export function usePerfil(): ValorDoContexto {
    const valor = useContext(PerfilContext);

    if (valor === null) {
        throw new Error("usePerfil precisa estar dentro de <PerfilProvider>.");
    }

    return valor;
}
