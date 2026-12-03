// Recurso nativo do aparelho: câmera e galeria de fotos.
//
// Todo o contato com o hardware fica neste arquivo. As telas não importam
// `expo-image-picker` nem `expo-file-system` diretamente — elas chamam
// `escolherFoto()` e recebem de volta um resultado já classificado
// (deu certo, usuário cancelou, permissão negada, recurso indisponível, erro).
// Assim o tratamento de falha fica em um lugar só e a tela só decide o que
// mostrar para cada caso.
//
// O require é feito sob demanda, dentro de try/catch, pelo mesmo motivo de
// src/notifications/lembretes.ts: em ambientes onde o módulo nativo não existe
// (Expo Go sem o módulo, navegador, build antigo) o app precisa continuar
// funcionando em vez de quebrar na importação.

type ModuloDeImagens = typeof import("expo-image-picker");
type ModuloDeArquivos = typeof import("expo-file-system");

export type OrigemDaFoto = "camera" | "galeria";

export type ResultadoDaFoto =
    /** Foto escolhida. `guardadaNoApp` é false quando a cópia falhou e a URI é temporária. */
    | { situacao: "ok"; uri: string; guardadaNoApp: boolean }
    /** O usuário fechou a câmera/galeria sem escolher nada. */
    | { situacao: "cancelado" }
    /** O sistema negou o acesso. `podePedirDeNovo` false = só resolve nos ajustes do aparelho. */
    | { situacao: "sem-permissao"; origem: OrigemDaFoto; podePedirDeNovo: boolean }
    /** Este aparelho/ambiente não oferece o recurso. */
    | { situacao: "indisponivel" }
    /** Qualquer outra falha (câmera ocupada, arquivo ilegível, erro do sistema). */
    | { situacao: "erro"; mensagem: string };

const PASTA_DAS_FOTOS = "perfil";

let imagens: ModuloDeImagens | null | undefined;
let arquivos: ModuloDeArquivos | null | undefined;

function obterImagens(): ModuloDeImagens | null {
    if (imagens === undefined) {
        try {
            // require sob demanda de propósito: o módulo nativo pode não existir no ambiente.
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            imagens = require("expo-image-picker");
        } catch {
            imagens = null;
        }
    }

    return imagens ?? null;
}

function obterArquivos(): ModuloDeArquivos | null {
    if (arquivos === undefined) {
        try {
            // require sob demanda de propósito: o módulo nativo pode não existir no ambiente.
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            arquivos = require("expo-file-system");
        } catch {
            arquivos = null;
        }
    }

    return arquivos ?? null;
}

/** true quando câmera/galeria podem ser usadas neste ambiente. */
export function recursoDeFotosDisponivel(): boolean {
    return obterImagens() !== null;
}

/**
 * Pede a permissão necessária para a origem escolhida.
 *
 * Câmera e galeria são permissões diferentes: negar uma não impede a outra, e é
 * por isso que a tela oferece os dois caminhos.
 */
async function pedirPermissao(
    modulo: ModuloDeImagens,
    origem: OrigemDaFoto
): Promise<{ liberado: boolean; podePedirDeNovo: boolean }> {
    const resposta =
        origem === "camera"
            ? await modulo.requestCameraPermissionsAsync()
            : await modulo.requestMediaLibraryPermissionsAsync();

    return {
        liberado: resposta.granted,
        // false quando o usuário marcou "não perguntar novamente": nesse caso
        // nem o sistema mostra o pedido de novo, só os ajustes resolvem.
        podePedirDeNovo: resposta.canAskAgain,
    };
}

function extensaoDe(uri: string): string {
    const caminho = uri.split("?")[0];
    const ponto = caminho.lastIndexOf(".");

    if (ponto === -1) {
        return "jpg";
    }

    const extensao = caminho.slice(ponto + 1).toLowerCase();

    return /^[a-z0-9]{3,4}$/.test(extensao) ? extensao : "jpg";
}

/**
 * Copia a imagem escolhida para a pasta permanente do app.
 *
 * A câmera e a galeria devolvem um arquivo em área temporária, que o sistema
 * operacional pode apagar quando precisar de espaço. Sem essa cópia, a foto do
 * perfil sumiria sozinha depois de algum tempo.
 *
 * O nome do arquivo leva a hora da cópia porque o componente `Image` guarda a
 * imagem em memória pela URI: reusar o mesmo nome faria a tela continuar
 * mostrando a foto antiga.
 */
async function guardarNaPastaDoApp(origem: string): Promise<string | null> {
    const modulo = obterArquivos();

    if (modulo === null) {
        return null;
    }

    try {
        const { File, Directory, Paths } = modulo;

        const pasta = new Directory(Paths.document, PASTA_DAS_FOTOS);

        if (!pasta.exists) {
            pasta.create({ intermediates: true });
        }

        const destino = new File(pasta, `foto-${Date.now()}.${extensaoDe(origem)}`);

        await new File(origem).copy(destino, { overwrite: true });

        return destino.uri;
    } catch {
        return null;
    }
}

/**
 * Abre a câmera ou a galeria e devolve a foto já guardada na pasta do app.
 *
 * Nunca lança exceção: toda falha volta descrita no retorno, para a tela poder
 * explicar o que aconteceu ao usuário.
 */
export async function escolherFoto(origem: OrigemDaFoto): Promise<ResultadoDaFoto> {
    const modulo = obterImagens();

    if (modulo === null) {
        return { situacao: "indisponivel" };
    }

    try {
        const permissao = await pedirPermissao(modulo, origem);

        if (!permissao.liberado) {
            return {
                situacao: "sem-permissao",
                origem,
                podePedirDeNovo: permissao.podePedirDeNovo,
            };
        }

        const opcoes: Parameters<ModuloDeImagens["launchCameraAsync"]>[0] = {
            // Só imagens: vídeo não serve para foto de perfil.
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1] as [number, number],
            // Qualidade reduzida de propósito: é um avatar pequeno, não vale
            // ocupar vários megabytes do aparelho.
            quality: 0.6,
        };

        const resposta =
            origem === "camera"
                ? await modulo.launchCameraAsync(opcoes)
                : await modulo.launchImageLibraryAsync(opcoes);

        if (resposta.canceled) {
            return { situacao: "cancelado" };
        }

        const escolhida = resposta.assets[0];

        if (escolhida === undefined || escolhida.uri === "") {
            return { situacao: "erro", mensagem: "O aparelho não devolveu nenhuma imagem." };
        }

        const guardada = await guardarNaPastaDoApp(escolhida.uri);

        // Se a cópia falhou, a foto ainda pode ser usada — ela só mora em área
        // temporária. A tela avisa o usuário disso.
        return guardada === null
            ? { situacao: "ok", uri: escolhida.uri, guardadaNoApp: false }
            : { situacao: "ok", uri: guardada, guardadaNoApp: true };
    } catch (problema) {
        return {
            situacao: "erro",
            mensagem:
                problema instanceof Error && problema.message !== ""
                    ? problema.message
                    : "Não foi possível acessar a câmera ou a galeria.",
        };
    }
}

/**
 * Diz se o arquivo da foto ainda está lá.
 *
 * O caminho salvo no AsyncStorage pode apontar para um arquivo que não existe
 * mais (app reinstalado, armazenamento limpo, foto que ficou só em área
 * temporária). Conferir na abertura evita a tela mostrar um quadrado vazio.
 *
 * Quando o módulo de arquivos não está disponível, devolve true: sem como
 * verificar, é melhor tentar exibir do que descartar a foto do usuário.
 */
export function fotoAindaExiste(uri: string): boolean {
    const modulo = obterArquivos();

    if (modulo === null) {
        return true;
    }

    try {
        return new modulo.File(uri).exists;
    } catch {
        return true;
    }
}

/**
 * Apaga um arquivo que o app tinha guardado.
 *
 * Usado ao trocar ou remover a foto, para não acumular imagens órfãs na pasta
 * do aplicativo. Falha de propósito em silêncio: se o arquivo já não existe, o
 * objetivo (não ter o arquivo) está cumprido.
 */
export async function apagarFotoGuardada(uri: string | null): Promise<void> {
    const modulo = obterArquivos();

    if (modulo === null || uri === null) {
        return;
    }

    // Só mexe no que é nosso: uma URI temporária da galeria não deve ser apagada.
    if (!uri.includes(`/${PASTA_DAS_FOTOS}/`)) {
        return;
    }

    try {
        const arquivo = new modulo.File(uri);

        if (arquivo.exists) {
            arquivo.delete();
        }
    } catch {
        // Nada a fazer: é limpeza, não faz parte do fluxo principal.
    }
}
