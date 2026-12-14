import { requisitar } from "./http";

// Notificações push no backend: registrar o aparelho e pedir envios.

export type EstadoDoPushNoServidor = {
    /** O servidor tem a conta do Firebase configurada. */
    configurado: boolean;
    /** Quantos aparelhos recebem os avisos. */
    dispositivos: number;
};

export type ResultadoDoEnvio = { enviados: number; falhas: number };

export function registrarDispositivo(token: string, plataforma: "android" | "ios") {
    return requisitar<{ registrado: boolean; configurado: boolean }>("/api/dispositivos", {
        metodo: "POST",
        corpo: { token, plataforma },
    });
}

export function removerDispositivo(token: string) {
    return requisitar<void>("/api/dispositivos", { metodo: "DELETE", corpo: { token } });
}

export function estadoDoPush() {
    return requisitar<EstadoDoPushNoServidor>("/api/notificacoes");
}

export function enviarNotificacaoDeTeste() {
    return requisitar<ResultadoDoEnvio>("/api/notificacoes/teste", { metodo: "POST" });
}

/** Manda agora os avisos de hoje (contas, pagamento, treino), mesmo se já foram. */
export function enviarAvisosDeHoje() {
    return requisitar<ResultadoDoEnvio & { avisos: number }>("/api/notificacoes/avisos-do-dia", { metodo: "POST" });
}
