import { useState } from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { iniciaisDoNome } from "../dominio/perfil";

type Props = {
    /** Caminho da foto escolhida na câmera/galeria, ou null. */
    uri: string | null;
    nome: string;
    tamanho?: number;
    /**
     * Chamado quando a imagem existe no estado mas o aparelho não consegue
     * exibi-la (arquivo apagado por fora, formato inválido, permissão perdida).
     */
    aoFalhar?: () => void;
};

/**
 * Foto do perfil, com as iniciais do nome como reserva.
 *
 * Usado na tela Perfil, na tela Início e no botão do menu circular — os três
 * leem a mesma foto do estado global, então trocar a imagem muda os três.
 */
export default function Avatar({ uri, nome, tamanho = 48, aoFalhar }: Props) {
    // Guarda QUAL foto falhou, e não um simples true/false: quando chega uma
    // foto nova, `falhou` volta a ser false sozinho, sem precisar de um
    // useEffect para "resetar" o estado.
    const [uriQueFalhou, setUriQueFalhou] = useState<string | null>(null);
    const falhou = uri !== null && uri === uriQueFalhou;

    const circulo = {
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
    };

    if (uri === null || falhou) {
        return (
            <View style={[styles.reserva, circulo]}>
                <Text style={[styles.iniciais, { fontSize: tamanho * 0.38 }]}>
                    {iniciaisDoNome(nome)}
                </Text>
            </View>
        );
    }

    return (
        <Image
            testID="avatar-foto"
            accessibilityLabel={`Foto de ${nome === "" ? "perfil" : nome}`}
            source={{ uri }}
            style={[styles.foto, circulo]}
            onError={() => {
                setUriQueFalhou(uri);
                aoFalhar?.();
            }}
        />
    );
}

const styles = StyleSheet.create({
    foto: {
        backgroundColor: "#E2E8F0",
    },
    reserva: {
        backgroundColor: "#1E293B",
        alignItems: "center",
        justifyContent: "center",
    },
    iniciais: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
});
