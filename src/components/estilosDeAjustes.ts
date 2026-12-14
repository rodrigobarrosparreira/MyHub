import { StyleSheet } from "react-native";

// Estilos compartilhados pelas seções de ajustes da tela Perfil.
export const estilosDeAjustes = StyleSheet.create({
    secao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 16,
        gap: 10,
    },
    texto: {
        color: "#475569",
    },
    detalhe: {
        color: "#64748B",
        fontSize: 12,
    },
    input: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: "#FFFFFF",
        minHeight: 48,
    },
    botao: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        padding: 14,
        minHeight: 48,
    },
    botaoClaro: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    botaoPressionado: {
        opacity: 0.7,
    },
    botaoDesligado: {
        opacity: 0.5,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    botaoTextoEscuro: {
        color: "#0F172A",
    },
});
