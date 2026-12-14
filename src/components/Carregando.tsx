import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from "react-native";

type Props = {
    texto?: string;
    /** Quantos cartões cinzas desenhar no lugar do conteúdo. */
    linhas?: number;
};

/**
 * Estado de carregamento em forma de "esqueleto" (skeleton screen): em vez de
 * só uma roda girando, a tela já mostra o formato do que vai aparecer (cartões
 * cinzas pulsando). A espera parece menor e o conteúdo não "pula" quando chega.
 *
 * A animação usa o driver nativo (opacidade roda na thread de UI, não na de
 * JavaScript) e é parada ao desmontar, para não ficar rodando à toa. Quem
 * pediu "reduzir movimento" no aparelho vê os cartões parados.
 */
export default function Carregando({ texto = "Carregando...", linhas = 3 }: Props) {
    // Um único Animated.Value por montagem (criado só na primeira renderização).
    const [opacidade] = useState(() => new Animated.Value(0.45));
    const [semMovimento, setSemMovimento] = useState(false);

    useEffect(() => {
        let ativo = true;

        AccessibilityInfo.isReduceMotionEnabled()
            .then((reduzir) => {
                if (ativo) {
                    setSemMovimento(reduzir);
                }
            })
            .catch(() => undefined);

        return () => {
            ativo = false;
        };
    }, []);

    useEffect(() => {
        if (semMovimento) {
            return;
        }

        const pulso = Animated.loop(
            Animated.sequence([
                Animated.timing(opacidade, { toValue: 1, duration: 650, useNativeDriver: true }),
                Animated.timing(opacidade, { toValue: 0.45, duration: 650, useNativeDriver: true }),
            ])
        );

        pulso.start();

        return () => pulso.stop();
    }, [opacidade, semMovimento]);

    return (
        <View
            style={styles.caixa}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={texto}
            testID="carregando"
        >
            {Array.from({ length: linhas }, (_, indice) => (
                <Animated.View key={indice} style={[styles.cartao, { opacity: opacidade }]}>
                    <View style={[styles.barra, styles.barraTitulo]} />
                    <View style={[styles.barra, indice % 2 === 0 ? styles.barraLonga : styles.barraCurta]} />
                </Animated.View>
            ))}

            <Text style={styles.texto}>{texto}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    caixa: {
        gap: 12,
        paddingVertical: 16,
    },
    cartao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 16,
        gap: 10,
    },
    barra: {
        height: 12,
        borderRadius: 6,
        backgroundColor: "#E2E8F0",
    },
    barraTitulo: {
        width: "40%",
        height: 14,
    },
    barraLonga: {
        width: "85%",
    },
    barraCurta: {
        width: "60%",
    },
    texto: {
        color: "#64748B",
        textAlign: "center",
    },
});
