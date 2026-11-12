import { View, Text, ActivityIndicator, StyleSheet } from "react-native";

type Props = {
    texto?: string;
};

/** Estado de carregamento usado enquanto a resposta do servidor não chega. */
export default function Carregando({ texto = "Carregando..." }: Props) {
    return (
        <View style={styles.caixa}>
            <ActivityIndicator color="#0F172A" />
            <Text style={styles.texto}>{texto}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    caixa: {
        alignItems: "center",
        gap: 8,
        paddingVertical: 32,
    },
    texto: {
        color: "#64748B",
    },
});
