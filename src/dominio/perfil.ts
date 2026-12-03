import type { OrigemDaFoto, ResultadoDaFoto } from "../device/fotos";

// Regras do perfil do usuário.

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

/** Saudação do topo da tela Início. */
export function saudacao(nome: string): string {
    return nome === "" ? "Seu dia a dia em um lugar só." : `Olá, ${nome}!`;
}

export type AvisoDaFoto = {
    tipo: "erro" | "atencao";
    texto: string;
    /** true quando só os ajustes do aparelho resolvem (permissão bloqueada). */
    ajustes: boolean;
};

/**
 * Traduz o resultado da câmera/galeria no que a tela de Perfil deve mostrar.
 *
 * - `{ sucesso: texto }`: faixa verde temporária;
 * - `{ aviso }`: faixa amarela/vermelha que fica até a próxima tentativa;
 * - `null`: nada a dizer (o usuário só fechou a câmera).
 */
export function avisoDoResultadoDaFoto(
    resultado: ResultadoDaFoto,
    origem: OrigemDaFoto
): { sucesso: string } | { aviso: AvisoDaFoto } | null {
    switch (resultado.situacao) {
        case "ok":
            if (resultado.guardadaNoApp) {
                return { sucesso: "Foto do perfil atualizada." };
            }

            // A imagem aparece, mas vive em área temporária do sistema.
            return {
                aviso: {
                    tipo: "atencao",
                    texto: "A foto foi aplicada, mas não deu para copiá-la para a pasta do app. Ela pode ser perdida se o aparelho limpar os arquivos temporários.",
                    ajustes: false,
                },
            };

        case "cancelado":
            // Fechar a câmera sem tirar foto é uso normal: nada muda.
            return null;

        case "sem-permissao":
            return {
                aviso: {
                    tipo: "atencao",
                    texto:
                        origem === "camera"
                            ? "Sem permissão de câmera. Você pode liberar o acesso ou escolher uma foto da galeria."
                            : "Sem permissão para ver suas fotos. Você pode liberar o acesso ou tirar uma foto na câmera.",
                    ajustes: !resultado.podePedirDeNovo,
                },
            };

        case "indisponivel":
            return {
                aviso: {
                    tipo: "atencao",
                    texto: "Este ambiente não oferece câmera nem galeria. O resto do perfil funciona normalmente.",
                    ajustes: false,
                },
            };

        case "erro":
            return { aviso: { tipo: "erro", texto: resultado.mensagem, ajustes: false } };
    }
}
