import * as Haptics from "expo-haptics";

// Feedback tátil (vibração curta) das ações do app.
//
// A vibração reforça o retorno visual, nunca o substitui: toda ação que vibra
// também muda algo na tela (mensagem, alerta, item destacado). Por isso uma
// falha aqui (aparelho sem motor de vibração, web, módulo nativo ausente) é
// ignorada em silêncio.

export type TipoDeVibracao =
    /** Abrir/fechar o menu, trocar de item: toque bem leve. */
    | "leve"
    /** Escolher uma opção (dia, filtro, categoria). */
    | "selecao"
    /** Operação concluída (salvou, importou, enviou). */
    | "sucesso"
    /** Pedido de confirmação de algo destrutivo (apagar, excluir). */
    | "aviso"
    /** Algo deu errado ou o formulário tem erro. */
    | "erro";

function disparar(tipo: TipoDeVibracao): Promise<void> {
    switch (tipo) {
        case "leve":
            return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        case "selecao":
            return Haptics.selectionAsync();
        case "sucesso":
            return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        case "aviso":
            return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        case "erro":
            return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
}

/** Vibra sem esperar e sem lançar erro. */
export function vibrar(tipo: TipoDeVibracao): void {
    try {
        disparar(tipo).catch(() => undefined);
    } catch {
        // Módulo nativo indisponível: o retorno visual já basta.
    }
}
