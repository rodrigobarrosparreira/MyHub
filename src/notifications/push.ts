import { Platform } from "react-native";
import { obterModulo, notificacoesDisponiveis } from "./lembretes";
import { registrarDispositivo } from "../api/notificacoes";
import { descreverErro } from "../api/http";
import { Resultado, falha, sucesso } from "../dominio/resultado";
import { RootStackParamList } from "../types/navigation";

// Notificações push (vindas do servidor, com o app fechado).
//
// Fluxo:
//   1. o app pede permissão e obtém o token do aparelho no Firebase Cloud
//      Messaging (FCM) — o "endereço" do celular para o push;
//   2. manda o token ao backend (POST /api/dispositivos);
//   3. o backend envia os avisos pelo FCM; o Android mostra a notificação
//      mesmo com o app fechado;
//   4. tocar na notificação abre o app direto na tela do aviso.
//
// No Expo Go do Android o push não existe (limitação do Expo desde o SDK 53):
// é preciso o app instalado (APK). As funções daqui devolvem a explicação em
// vez de quebrar.

export const CANAL_DOS_AVISOS = "avisos";

// A plataforma não muda com o app aberto: lida uma vez.
const PLATAFORMA = Platform.OS;

/** Telas que uma notificação pode abrir. Qualquer outra vira "Início". */
const TELAS_PERMITIDAS: (keyof RootStackParamList)[] = [
    "Home",
    "Gym",
    "Reminders",
    "Finances",
    "Bills",
    "Calendar",
    "Profile",
];

export type DestinoDaNotificacao = { tela: keyof RootStackParamList; params: Record<string, unknown> | undefined };

/**
 * Lê o destino gravado nos dados da notificação ({ tela, params: "JSON" }).
 * Dados estranhos não quebram o app: viram a tela inicial.
 */
export function destinoDaNotificacao(dados: unknown): DestinoDaNotificacao {
    const inicio: DestinoDaNotificacao = { tela: "Home", params: undefined };

    if (dados === null || typeof dados !== "object") {
        return inicio;
    }

    const { tela, params } = dados as { tela?: unknown; params?: unknown };

    if (typeof tela !== "string" || !TELAS_PERMITIDAS.includes(tela as keyof RootStackParamList)) {
        return inicio;
    }

    let lidos: Record<string, unknown> | undefined;

    try {
        const objeto = typeof params === "string" ? JSON.parse(params) : params;

        lidos =
            objeto !== null && typeof objeto === "object" && Object.keys(objeto).length > 0
                ? (objeto as Record<string, unknown>)
                : undefined;
    } catch {
        lidos = undefined;
    }

    return { tela: tela as keyof RootStackParamList, params: lidos };
}

/** Motivo de o push não funcionar neste ambiente, ou null se funciona. */
export function motivoDePushIndisponivel(): string | null {
    if (!notificacoesDisponiveis || obterModulo() === null) {
        return "No Expo Go do Android não há notificações push. Use o app instalado (APK).";
    }

    if (PLATAFORMA !== "android" && PLATAFORMA !== "ios") {
        return "Notificações push só funcionam no celular.";
    }

    return null;
}

/**
 * Ativa o push: permissão, canal do Android, token do FCM e registro no
 * servidor. Com `pedirPermissao` false, só registra se a permissão já foi
 * dada (usado na abertura do app, sem incomodar com o pedido).
 */
export async function ativarPush({ pedirPermissao = true } = {}): Promise<Resultado<string>> {
    const motivo = motivoDePushIndisponivel();
    const notificacoes = obterModulo();

    if (motivo !== null || notificacoes === null) {
        return falha(motivo ?? "Notificações indisponíveis.");
    }

    let { status } = await notificacoes.getPermissionsAsync();

    if (status !== "granted" && pedirPermissao) {
        ({ status } = await notificacoes.requestPermissionsAsync());
    }

    if (status !== "granted") {
        return falha("Sem permissão para notificações. Ative em Configurações > Apps > MyHub > Notificações.");
    }

    if (PLATAFORMA === "android") {
        await notificacoes.setNotificationChannelAsync(CANAL_DOS_AVISOS, {
            name: "Avisos do MyHub",
            importance: notificacoes.AndroidImportance.HIGH,
            vibrationPattern: [0, 200, 100, 200],
        });
    }

    let token: string;

    try {
        token = (await notificacoes.getDevicePushTokenAsync()).data as string;
    } catch {
        return falha(
            "O aparelho não conseguiu se registrar no Firebase. Confira se o APK foi gerado com o google-services.json."
        );
    }

    try {
        await registrarDispositivo(token, PLATAFORMA === "ios" ? "ios" : "android");
    } catch (problema) {
        return falha(`Não foi possível registrar o aparelho no servidor: ${descreverErro(problema)}`);
    }

    return sucesso(token);
}

/**
 * Chama `abrir` quando a pessoa toca numa notificação — inclusive a que abriu
 * o app fechado. Devolve a função que para de ouvir (chamada ao desmontar).
 */
export function ouvirToquesNasNotificacoes(abrir: (destino: DestinoDaNotificacao) => void): () => void {
    const notificacoes = obterModulo();

    if (notificacoes === null) {
        return () => undefined;
    }

    let ativo = true;

    notificacoes
        .getLastNotificationResponseAsync()
        .then((resposta) => {
            if (ativo && resposta !== null) {
                abrir(destinoDaNotificacao(resposta.notification.request.content.data));
            }
        })
        .catch(() => undefined);

    const inscricao = notificacoes.addNotificationResponseReceivedListener((resposta) => {
        abrir(destinoDaNotificacao(resposta.notification.request.content.data));
    });

    return () => {
        ativo = false;
        inscricao.remove();
    };
}
