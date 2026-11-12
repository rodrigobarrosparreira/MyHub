import { useCallback, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Resumo } from "../types/resumo";
import { buscarResumo } from "../api/resumo";
import { API_URL } from "../api/config";
import { descreverErro, ficouSemConexao } from "../api/http";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

function formatarDataHora(iso: string): string {
    const data = new Date(iso);
    const dia = data.toLocaleDateString("pt-BR");
    const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    return dia + " às " + hora;
}

export default function Home({ navigation }: Props) {
    const [resumo, setResumo] = useState<Resumo | null>(null);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    // O resumo é calculado pelo backend, então não tem cópia local: sem
    // servidor, a tela mostra o erro com a opção de tentar de novo.
    const carregar = useCallback(async (mostrarCarregando = true) => {
        if (mostrarCarregando) {
            setCarregando(true);
        }

        try {
            setResumo(await buscarResumo());
            setErro(null);
            setSemConexao(false);
        } catch (problema) {
            setResumo(null);
            setErro(descreverErro(problema));
            setSemConexao(ficouSemConexao(problema));
        } finally {
            setCarregando(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            carregar();
        }, [carregar])
    );

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.conteudo}
            refreshControl={
                <RefreshControl refreshing={false} onRefresh={() => carregar(false)} />
            }
        >
            <Text style={styles.titulo}>MyHub</Text>
            <Text style={styles.subtitulo}>Seu dia a dia em um lugar só.</Text>

            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={erro}
                    aoTentarNovamente={() => carregar()}
                />
            )}

            {carregando && <Carregando texto="Falando com o servidor..." />}

            {resumo !== null && (
                <View style={styles.cartoes}>
                    <Pressable style={styles.cartao} onPress={() => navigation.navigate("Reminders")}>
                        <View style={styles.cartaoTopo}>
                            <Ionicons name="alarm-outline" size={20} color="#0F172A" />
                            <Text style={styles.cartaoTitulo}>Lembretes</Text>
                        </View>

                        <Text style={styles.destaque}>
                            {resumo.lembretesPendentes === 0
                                ? "Nada pendente"
                                : `${resumo.lembretesPendentes} pendente${resumo.lembretesPendentes > 1 ? "s" : ""}`}
                        </Text>

                        <Text style={styles.detalhe}>
                            {resumo.proximoLembrete === null
                                ? "Nenhum lembrete agendado."
                                : `Próximo: ${resumo.proximoLembrete.titulo} — ${formatarDataHora(resumo.proximoLembrete.quando)}`}
                        </Text>
                    </Pressable>

                    <Pressable style={styles.cartao} onPress={() => navigation.navigate("Gym")}>
                        <View style={styles.cartaoTopo}>
                            <Ionicons name="barbell-outline" size={20} color="#0F172A" />
                            <Text style={styles.cartaoTitulo}>Treino</Text>
                        </View>

                        <Text style={styles.destaque}>
                            {resumo.totalExercicios === 0
                                ? "Nenhum exercício"
                                : `${resumo.totalExercicios} exercício${resumo.totalExercicios > 1 ? "s" : ""}`}
                        </Text>

                        <Text style={styles.detalhe}>
                            {resumo.ultimoRegistro === null
                                ? "Nenhum treino registrado ainda."
                                : `Último: ${resumo.ultimoRegistro.exercicio} — ${resumo.ultimoRegistro.peso} kg · ${resumo.ultimoRegistro.series}x${resumo.ultimoRegistro.repeticoes}`}
                        </Text>
                    </Pressable>
                </View>
            )}

            <Text style={styles.rodape}>Servidor: {API_URL}</Text>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    conteudo: {
        padding: 16,
        paddingBottom: 140,
    },
    titulo: {
        fontSize: 28,
        fontWeight: "bold",
        color: "#0F172A",
    },
    subtitulo: {
        color: "#64748B",
        marginBottom: 20,
    },
    cartoes: {
        gap: 12,
    },
    cartao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 16,
    },
    cartaoTopo: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    cartaoTitulo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    destaque: {
        fontSize: 22,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 12,
    },
    detalhe: {
        color: "#64748B",
        marginTop: 4,
    },
    rodape: {
        marginTop: 24,
        fontSize: 11,
        color: "#94A3B8",
        textAlign: "center",
    },
});
