import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, StyleSheet } from "react-native";
import { alertar } from "../components/alerta";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Exercicio } from "../types/gym";
import { lerCache, gravarCache } from "../storage/exercicios";
import { descreverErro, ficouSemConexao } from "../api/http";
import {
    listarExercicios,
    criarExercicio,
    renomearExercicio,
    removerExercicio,
} from "../api/exercicios";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import { descreverUltimoRegistro, validarNomeDoExercicio } from "../dominio/exercicios";
import { descreverDiasDaSemana } from "../dominio/calendario";

type Props = NativeStackScreenProps<RootStackParamList, "Gym">;

export default function Gym({ navigation }: Props) {
    const [exercicios, setExercicios] = useState<Exercicio[]>([]);
    const [nome, setNome] = useState("");
    const [editandoId, setEditandoId] = useState<string | null>(null);

    const [carregando, setCarregando] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    const { mensagem, mostrar } = useMensagem();

    // Busca a lista no backend. Se o servidor não responder, mostra a última
    // cópia salva no aparelho e avisa que os dados podem estar desatualizados.
    const carregar = useCallback(async (mostrarCarregando = true) => {
        if (mostrarCarregando) {
            setCarregando(true);
        }

        try {
            const lista = await listarExercicios();

            setExercicios(lista);
            setErro(null);
            setSemConexao(false);
            await gravarCache(lista);
        } catch (problema) {
            setExercicios(await lerCache());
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

    async function salvar() {
        const validacao = validarNomeDoExercicio(nome);

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        const nomeLimpo = validacao.valor;

        setSalvando(true);

        try {
            if (editandoId === null) {
                const criado = await criarExercicio(nomeLimpo);
                const lista = [...exercicios, criado];

                setExercicios(lista);
                await gravarCache(lista);
                mostrar(`"${criado.nome}" adicionado.`);
            } else {
                const alterado = await renomearExercicio(editandoId, nomeLimpo);
                const lista = exercicios.map((e) => (e.id === alterado.id ? alterado : e));

                setExercicios(lista);
                await gravarCache(lista);
                mostrar("Exercício renomeado.");
            }

            setErro(null);
            setSemConexao(false);
            cancelarEdicao();
        } catch (problema) {
            alertar("Não foi possível salvar", descreverErro(problema));
        } finally {
            setSalvando(false);
        }
    }

    function comecarEdicao(exercicio: Exercicio) {
        setNome(exercicio.nome);
        setEditandoId(exercicio.id);
    }

    function cancelarEdicao() {
        setNome("");
        setEditandoId(null);
    }

    async function apagar(exercicio: Exercicio) {
        try {
            await removerExercicio(exercicio.id);

            const lista = exercicios.filter((e) => e.id !== exercicio.id);

            setExercicios(lista);
            await gravarCache(lista);
            mostrar("Exercício apagado.");

            if (editandoId === exercicio.id) {
                cancelarEdicao();
            }
        } catch (problema) {
            alertar("Não foi possível apagar", descreverErro(problema));
        }
    }

    function confirmarExclusao(exercicio: Exercicio) {
        alertar("Apagar exercício", `Apagar "${exercicio.nome}" e todo o histórico?`, [
            { text: "Cancelar", style: "cancel" },
            { text: "Apagar", style: "destructive", onPress: () => apagar(exercicio) },
        ]);
    }

    return (
        <View style={styles.container}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={
                        semConexao
                            ? "Sem conexão com o servidor. Mostrando os dados salvos no aparelho."
                            : erro
                    }
                    aoTentarNovamente={() => carregar()}
                />
            )}

            <View style={styles.form}>
                <TextInput
                    style={styles.input}
                    placeholder="Novo exercício (ex.: Supino)"
                    value={nome}
                    onChangeText={setNome}
                    onSubmitEditing={salvar}
                    editable={!salvando}
                />
                <Pressable
                    style={[styles.botao, salvando && styles.botaoDesligado]}
                    onPress={salvar}
                    disabled={salvando}
                >
                    <Text style={styles.botaoTexto}>
                        {salvando ? "..." : editandoId === null ? "Adicionar" : "Salvar"}
                    </Text>
                </Pressable>
                {editandoId !== null && (
                    <Pressable
                        style={styles.botaoCancelar}
                        onPress={cancelarEdicao}
                        accessibilityRole="button"
                        accessibilityLabel="Cancelar edição"
                    >
                        <Ionicons name="close" size={20} color="#0F172A" />
                    </Pressable>
                )}
            </View>

            {carregando ? (
                <Carregando texto="Buscando exercícios no servidor..." />
            ) : (
                <FlatList
                    data={exercicios}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.lista}
                    refreshing={false}
                    onRefresh={() => carregar(false)}
                    ListEmptyComponent={
                        <Text style={styles.vazio}>Nenhum exercício cadastrado ainda.</Text>
                    }
                    renderItem={({ item }) => {
                        return (
                            <View style={[styles.card, item.id === editandoId && styles.cardEditando]}>
                                <Pressable
                                    style={styles.cardConteudo}
                                    onPress={() =>
                                        navigation.navigate("Exercise", { id: item.id, nome: item.nome })
                                    }
                                >
                                    <Text style={styles.cardTitulo}>{item.nome}</Text>
                                    <Text style={styles.cardInfo}>
                                        {descreverUltimoRegistro(item)}
                                    </Text>
                                    <Text style={styles.cardInfo}>
                                        Dias: {descreverDiasDaSemana(item.diasDaSemana)}
                                    </Text>
                                </Pressable>

                                <Pressable
                                    style={styles.icone}
                                    onPress={() => comecarEdicao(item)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Renomear ${item.nome}`}
                                >
                                    <Ionicons name="create-outline" size={22} color="#475569" />
                                </Pressable>
                                <Pressable
                                    style={styles.icone}
                                    onPress={() => confirmarExclusao(item)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Apagar ${item.nome}`}
                                >
                                    <Ionicons name="trash-outline" size={22} color="#DC2626" />
                                </Pressable>
                            </View>
                        );
                    }}
                />
            )}
        </View>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 16,
    },
    form: {
        flexDirection: "row",
        gap: 8,
        marginBottom: 16,
    },
    input: {
        flex: 1,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: "#FFFFFF",
    },
    botao: {
        backgroundColor: "#0F172A",
        borderRadius: 8,
        paddingHorizontal: 16,
        justifyContent: "center",
    },
    botaoDesligado: {
        opacity: 0.6,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    botaoCancelar: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 10,
        justifyContent: "center",
    },
    lista: {
        gap: 8,
        paddingBottom: 120,
    },
    vazio: {
        textAlign: "center",
        color: "#64748B",
        marginTop: 32,
    },
    card: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    cardEditando: {
        borderColor: "#0F172A",
    },
    cardConteudo: {
        flex: 1,
        padding: 14,
    },
    cardTitulo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cardInfo: {
        marginTop: 4,
        color: "#64748B",
    },
    icone: {
        padding: 12,
    },
});
