import { useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Linking } from "react-native";
import { alertar } from "../components/alerta";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { usePerfil, useLembretes } from "../state";
import { recursoDeFotosDisponivel, OrigemDaFoto } from "../device/fotos";
import { useMensagem } from "../hooks/useMensagem";
import Avatar from "../components/Avatar";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import ConfigurarServidor from "../components/ConfigurarServidor";
import ConfigurarNotificacoes from "../components/ConfigurarNotificacoes";
import { AvisoDaFoto, avisoDoResultadoDaFoto } from "../dominio/perfil";
import { textoDosPendentes } from "../dominio/lembretes";

type Props = NativeStackScreenProps<RootStackParamList, "Profile">;

export default function Profile(props: Props) {
    const { carregado } = usePerfil();

    if (!carregado) {
        return <Carregando texto="Carregando seu perfil..." />;
    }

    // O formulário só é montado depois que o perfil chegou do AsyncStorage.
    // Assim o campo de nome já nasce com o valor salvo (useState inicial), sem
    // um useEffect copiando o nome para o estado local.
    return <PerfilCarregado {...props} />;
}

function PerfilCarregado({ navigation }: Props) {
    const { perfil, definirNome, trocarFoto, removerFoto } = usePerfil();
    const { pendentes, proximo, recarregar } = useLembretes();
    // Muda a cada troca de servidor, para a seção Notificações consultar o novo.
    const [trocasDeServidor, setTrocasDeServidor] = useState(0);
    const { mensagem, mostrar } = useMensagem();

    const [nome, setNome] = useState(perfil.nome);
    const [ocupado, setOcupado] = useState<OrigemDaFoto | null>(null);
    const [avisoDaFoto, setAvisoDaFoto] = useState<AvisoDaFoto | null>(null);

    const recursoDisponivel = recursoDeFotosDisponivel();

    async function usarFoto(origem: OrigemDaFoto) {
        setOcupado(origem);
        setAvisoDaFoto(null);

        const resultado = await trocarFoto(origem);

        setOcupado(null);

        // O texto de cada situação é decidido em src/dominio/perfil.ts.
        const retorno = avisoDoResultadoDaFoto(resultado, origem);

        if (retorno === null) {
            return;
        }

        if ("sucesso" in retorno) {
            mostrar(retorno.sucesso);
        } else {
            setAvisoDaFoto(retorno.aviso);
        }
    }

    function confirmarRemocao() {
        alertar("Remover foto", "Apagar a foto do perfil deste aparelho?", [
            { text: "Cancelar", style: "cancel" },
            {
                text: "Remover",
                style: "destructive",
                onPress: async () => {
                    await removerFoto();
                    setAvisoDaFoto(null);
                    mostrar("Foto removida.");
                },
            },
        ]);
    }

    async function salvarNome() {
        await definirNome(nome);
        mostrar(nome.trim() === "" ? "Nome apagado." : "Nome salvo.");
    }

    const nomeMudou = nome.trim() !== perfil.nome;

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.conteudo}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            {!recursoDisponivel && (
                <Aviso
                    tipo="atencao"
                    texto="Câmera e galeria não estão disponíveis neste ambiente. Rode o app em um aparelho para usar a foto."
                />
            )}

            {avisoDaFoto !== null && (
                <Aviso
                    tipo={avisoDaFoto.tipo}
                    texto={avisoDaFoto.texto}
                    textoDoBotao="Abrir ajustes"
                    aoTentarNovamente={
                        avisoDaFoto.ajustes ? () => Linking.openSettings() : undefined
                    }
                />
            )}

            <View style={styles.cabecalho}>
                <Avatar
                    uri={perfil.fotoUri}
                    nome={perfil.nome}
                    tamanho={120}
                    aoFalhar={() => {
                        // O arquivo sumiu por fora do app: limpa o estado global
                        // para as outras telas não tentarem exibir o mesmo caminho.
                        removerFoto();
                        setAvisoDaFoto({
                            tipo: "atencao",
                            texto: "A foto salva não pôde ser aberta e foi removida do perfil.",
                            ajustes: false,
                        });
                    }}
                />

                <Text style={styles.nomeExibido}>
                    {perfil.nome === "" ? "Sem nome" : perfil.nome}
                </Text>
            </View>

            <View style={styles.botoes}>
                <Pressable
                    style={[styles.botao, ocupado !== null && styles.botaoDesligado]}
                    onPress={() => usarFoto("camera")}
                    disabled={ocupado !== null}
                    accessibilityRole="button"
                >
                    <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.botaoTexto}>
                        {ocupado === "camera" ? "Abrindo câmera..." : "Tirar foto"}
                    </Text>
                </Pressable>

                <Pressable
                    style={[styles.botao, styles.botaoClaro, ocupado !== null && styles.botaoDesligado]}
                    onPress={() => usarFoto("galeria")}
                    disabled={ocupado !== null}
                    accessibilityRole="button"
                >
                    <Ionicons name="images-outline" size={18} color="#0F172A" />
                    <Text style={[styles.botaoTexto, styles.botaoTextoEscuro]}>
                        {ocupado === "galeria" ? "Abrindo galeria..." : "Escolher da galeria"}
                    </Text>
                </Pressable>

                {perfil.fotoUri !== null && (
                    <Pressable style={styles.remover} onPress={confirmarRemocao}>
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                        <Text style={styles.removerTexto}>Remover foto</Text>
                    </Pressable>
                )}
            </View>

            <Text style={styles.titulo}>Seu nome</Text>

            <TextInput
                style={styles.input}
                placeholder="Como quer ser chamado?"
                accessibilityLabel="Seu nome"
                value={nome}
                onChangeText={setNome}
                onSubmitEditing={salvarNome}
                returnKeyType="done"
            />

            <Pressable
                style={[styles.botao, !nomeMudou && styles.botaoDesligado]}
                onPress={salvarNome}
                disabled={!nomeMudou}
                accessibilityRole="button"
            >
                <Text style={styles.botaoTexto}>Salvar nome</Text>
            </Pressable>

            <Text style={styles.titulo}>Seus lembretes</Text>

            <Pressable style={styles.cartao} onPress={() => navigation.navigate("Reminders")}>
                <View style={styles.cartaoTopo}>
                    <Ionicons name="alarm-outline" size={20} color="#0F172A" />
                    <Text style={styles.cartaoTitulo}>
                        {textoDosPendentes(pendentes)}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color="#64748B" />
                </View>

                <Text style={styles.cartaoTexto}>
                    {proximo === null
                        ? "Nenhum lembrete agendado."
                        : `Próximo: ${proximo.titulo}`}
                </Text>
            </Pressable>

            <Text style={styles.titulo}>Notificações</Text>
            <ConfigurarNotificacoes key={trocasDeServidor} />

            <Text style={styles.titulo}>Servidor</Text>
            <ConfigurarServidor
                aoTrocar={() => {
                    setTrocasDeServidor((n) => n + 1);
                    recarregar(false);
                }}
            />

            <Text style={styles.rodape}>
                A foto e o nome ficam apenas neste aparelho. Os lembretes mostrados aqui vêm do
                mesmo estado global usado nas telas de Início e de Lembretes.
            </Text>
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
    cabecalho: {
        alignItems: "center",
        gap: 12,
        marginBottom: 20,
    },
    nomeExibido: {
        fontSize: 20,
        fontWeight: "bold",
        color: "#0F172A",
    },
    botoes: {
        gap: 8,
    },
    botao: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        padding: 14,
    },
    botaoClaro: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#CBD5E1",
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
    remover: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
    },
    removerTexto: {
        color: "#DC2626",
        fontWeight: "bold",
        fontSize: 13,
    },
    titulo: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 24,
        marginBottom: 8,
    },
    input: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: "#FFFFFF",
        marginBottom: 8,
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
        flex: 1,
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cartaoTexto: {
        color: "#64748B",
        marginTop: 6,
    },
    rodape: {
        marginTop: 24,
        fontSize: 11,
        color: "#94A3B8",
        textAlign: "center",
    },
});
