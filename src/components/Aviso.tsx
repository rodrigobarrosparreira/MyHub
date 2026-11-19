import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export type TipoDeAviso = "erro" | "atencao" | "sucesso";

type Props = {
    tipo: TipoDeAviso;
    texto: string;
    /** Quando informado, mostra o botão de ação da faixa. */
    aoTentarNovamente?: () => void;
    /** Texto desse botão. Padrão: "Tentar novamente". */
    textoDoBotao?: string;
};

const APARENCIA: Record<
    TipoDeAviso,
    { fundo: string; texto: string; icone: keyof typeof Ionicons.glyphMap }
> = {
    erro: { fundo: "#FEE2E2", texto: "#991B1B", icone: "alert-circle-outline" },
    atencao: { fundo: "#FEF3C7", texto: "#92400E", icone: "warning-outline" },
    sucesso: { fundo: "#DCFCE7", texto: "#166534", icone: "checkmark-circle-outline" },
};

/** Faixa de feedback usada no topo das telas (erro, aviso ou sucesso). */
export default function Aviso({
    tipo,
    texto,
    aoTentarNovamente,
    textoDoBotao = "Tentar novamente",
}: Props) {
    const aparencia = APARENCIA[tipo];

    return (
        <View style={[styles.caixa, { backgroundColor: aparencia.fundo }]}>
            <Ionicons name={aparencia.icone} size={18} color={aparencia.texto} />

            <Text style={[styles.texto, { color: aparencia.texto }]}>{texto}</Text>

            {aoTentarNovamente !== undefined && (
                <Pressable style={styles.botao} onPress={aoTentarNovamente}>
                    <Text style={[styles.botaoTexto, { color: aparencia.texto }]}>{textoDoBotao}</Text>
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    caixa: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
    },
    texto: {
        flex: 1,
        fontSize: 13,
    },
    botao: {
        borderWidth: 1,
        borderColor: "rgba(0, 0, 0, 0.15)",
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    botaoTexto: {
        fontSize: 12,
        fontWeight: "bold",
    },
});
