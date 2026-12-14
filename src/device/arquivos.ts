// Recurso nativo do aparelho: escolher um arquivo (o CSV do Nubank).
//
// Mesmo padrão de src/device/fotos.ts: o require é feito sob demanda e toda
// falha volta descrita no retorno, para a tela só decidir o que mostrar.

import { TAMANHO_MAXIMO_DO_ARQUIVO } from "../dominio/financas";

type ModuloDeDocumentos = typeof import("expo-document-picker");
type ModuloDeArquivos = typeof import("expo-file-system");

export type ResultadoDoArquivo =
    | { situacao: "ok"; nome: string; texto: string }
    | { situacao: "cancelado" }
    | { situacao: "indisponivel" }
    | { situacao: "erro"; mensagem: string };

let documentos: ModuloDeDocumentos | null | undefined;
let arquivos: ModuloDeArquivos | null | undefined;

function obterDocumentos(): ModuloDeDocumentos | null {
    if (documentos === undefined) {
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            documentos = require("expo-document-picker");
        } catch {
            documentos = null;
        }
    }

    return documentos ?? null;
}

function obterArquivos(): ModuloDeArquivos | null {
    if (arquivos === undefined) {
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            arquivos = require("expo-file-system");
        } catch {
            arquivos = null;
        }
    }

    return arquivos ?? null;
}

/**
 * Abre o seletor de arquivos do sistema e devolve o conteúdo do CSV escolhido.
 *
 * O tipo aceito é amplo de propósito: cada aparelho classifica CSV de um jeito
 * (text/csv, text/comma-separated-values, application/vnd.ms-excel...). Quem
 * confere se o arquivo serve é importarCsv, pelo cabeçalho.
 */
export async function escolherCsv(): Promise<ResultadoDoArquivo> {
    const seletor = obterDocumentos();
    const sistemaDeArquivos = obterArquivos();

    if (seletor === null || sistemaDeArquivos === null) {
        return { situacao: "indisponivel" };
    }

    try {
        const resposta = await seletor.getDocumentAsync({
            type: ["text/*", "application/vnd.ms-excel", "application/octet-stream"],
            // Sem cópia de propósito. Com a cópia, o seletor grava o arquivo no
            // cache do aparelho, e no Expo Go a API de arquivos recusa ler essa
            // pasta ("Missing 'READ' permission"). Sem ela, o Android devolve uma
            // URI content://, que é lida direto pelo sistema com a permissão que
            // o próprio usuário deu ao escolher o arquivo.
            copyToCacheDirectory: false,
            multiple: false,
        });

        if (resposta.canceled) {
            return { situacao: "cancelado" };
        }

        const escolhido = resposta.assets[0];

        if (escolhido === undefined) {
            return { situacao: "erro", mensagem: "O aparelho não devolveu nenhum arquivo." };
        }

        if (escolhido.size !== undefined && escolhido.size > TAMANHO_MAXIMO_DO_ARQUIVO) {
            return { situacao: "erro", mensagem: "O arquivo é grande demais (máximo de 2 MB)." };
        }

        const texto = await new sistemaDeArquivos.File(escolhido.uri).text();

        return { situacao: "ok", nome: escolhido.name, texto };
    } catch (problema) {
        return {
            situacao: "erro",
            mensagem:
                problema instanceof Error && problema.message !== ""
                    ? problema.message
                    : "Não foi possível abrir o arquivo.",
        };
    }
}
