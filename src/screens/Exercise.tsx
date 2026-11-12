import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, StyleSheet, Alert } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Registro } from "../types/gym";
import { lerCache, gravarCache } from "../storage/exercicios";
import { descreverErro, ficouSemConexao } from "../api/http";
import {
    obterExercicio,
    criarRegistro,
    atualizarRegistro,
    removerRegistro,
} from "../api/exercicios";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";

type Props = NativeStackScreenProps<RootStackParamList, "Exercise">;

export default function Exercise({ route }: Props) {
    const { id } = route.params;

    const [registros, setRegistros] = useState<Registro[]>([]);
    const [peso, setPeso] = useState("");
    const [series, setSeries] = useState("");
    const [repeticoes, setRepeticoes] = useState("");
    const [editandoId, setEditandoId] = useState<string | null>(null);

    const [carregando, setCarregando] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    const { mensagem, mostrar } = useMensagem();

    const carregar = useCallback(async () => {
        setCarregando(true);

        try {
            const exercicio = await obterExercicio(id);

            setRegistros(exercicio.registros);
            setErro(null);
            setSemConexao(false);
        } catch (problema) {
            // Sem servidor, o histórico sai do cache gravado na tela de Treino.
            const cache = await lerCache();
            const salvo = cache.find((e) => e.id === id);

            setRegistros(salvo === undefined ? [] : salvo.registros);
            setErro(descreverErro(problema));
            setSemConexao(ficouSemConexao(problema));
        } finally {
            setCarregando(false);
        }
    }, [id]);

    useEffect(() => {
        carregar();
    }, [carregar]);

    // Mantém o cache coerente com o que a tela acabou de mudar no servidor.
    async function atualizarCache(novosRegistros: Registro[]) {
        const cache = await lerCache();

        if (cache.some((e) => e.id === id)) {
            await gravarCache(
                cache.map((e) => (e.id === id ? { ...e, registros: novosRegistros } : e))
            );
        }
    }

    function lerFormulario(): { peso: number; series: number; repeticoes: number } | null {
        const pesoNumero = Number(peso.replace(",", "."));
        const seriesNumero = Number(series);
        const repeticoesNumero = Number(repeticoes);

        if (peso.trim() === "" || series.trim() === "" || repeticoes.trim() === "") {
            Alert.alert("Atenção", "Preencha peso, séries e repetições.");
            return null;
        }

        if (
            Number.isNaN(pesoNumero) ||
            Number.isNaN(seriesNumero) ||
            Number.isNaN(repeticoesNumero)
        ) {
            Alert.alert("Atenção", "Peso, séries e repetições precisam ser números.");
            return null;
        }

        if (pesoNumero <= 0 || seriesNumero <= 0 || repeticoesNumero <= 0) {
            Alert.alert("Atenção", "Os valores precisam ser maiores que zero.");
            return null;
        }

        if (!Number.isInteger(seriesNumero) || !Number.isInteger(repeticoesNumero)) {
            Alert.alert("Atenção", "Séries e repetições precisam ser números inteiros.");
            return null;
        }

        return { peso: pesoNumero, series: seriesNumero, repeticoes: repeticoesNumero };
    }

    async function salvar() {
        const dados = lerFormulario();

        if (dados === null) {
            return;
        }

        setSalvando(true);

        try {
            let lista: Registro[];

            if (editandoId === null) {
                const criado = await criarRegistro(id, dados);
                lista = [...registros, criado];
                mostrar("Treino registrado.");
            } else {
                const alterado = await atualizarRegistro(id, editandoId, dados);
                lista = registros.map((r) => (r.id === alterado.id ? alterado : r));
                mostrar("Registro alterado.");
            }

            setRegistros(lista);
            await atualizarCache(lista);
            setErro(null);
            setSemConexao(false);
            cancelarEdicao();
        } catch (problema) {
            Alert.alert("Não foi possível salvar", descreverErro(problema));
        } finally {
            setSalvando(false);
        }
    }

    function comecarEdicao(registro: Registro) {
        setPeso(String(registro.peso));
        setSeries(String(registro.series));
        setRepeticoes(String(registro.repeticoes));
        setEditandoId(registro.id);
    }

    function cancelarEdicao() {
        setPeso("");
        setSeries("");
        setRepeticoes("");
        setEditandoId(null);
    }

    async function apagar(registro: Registro) {
        try {
            await removerRegistro(id, registro.id);

            const lista = registros.filter((r) => r.id !== registro.id);

            setRegistros(lista);
            await atualizarCache(lista);
            mostrar("Registro apagado.");

            if (editandoId === registro.id) {
                cancelarEdicao();
            }
        } catch (problema) {
            Alert.alert("Não foi possível apagar", descreverErro(problema));
        }
    }

    function confirmarExclusao(registro: Registro) {
        Alert.alert("Apagar registro", "Tem certeza que quer apagar este registro?", [
            { text: "Cancelar", style: "cancel" },
            { text: "Apagar", style: "destructive", onPress: () => apagar(registro) },
        ]);
    }

    const historico = [...registros].reverse();

    return (
        <View style={styles.container}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={
                        semConexao
                            ? "Sem conexão com o servidor. Mostrando o histórico salvo no aparelho."
                            : erro
                    }
                    aoTentarNovamente={carregar}
                />
            )}

            <View style={styles.form}>
                <View style={styles.campo}>
                    <Text style={styles.label}>Peso (kg)</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        value={peso}
                        onChangeText={setPeso}
                    />
                </View>
                <View style={styles.campo}>
                    <Text style={styles.label}>Séries</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        value={series}
                        onChangeText={setSeries}
                    />
                </View>
                <View style={styles.campo}>
                    <Text style={styles.label}>Repetições</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        value={repeticoes}
                        onChangeText={setRepeticoes}
                    />
                </View>
            </View>

            <View style={styles.botoes}>
                <Pressable
                    style={[styles.botao, salvando && styles.botaoDesligado]}
                    onPress={salvar}
                    disabled={salvando}
                >
                    <Text style={styles.botaoTexto}>
                        {salvando
                            ? "Salvando..."
                            : editandoId === null
                              ? "Registrar treino"
                              : "Salvar alteração"}
                    </Text>
                </Pressable>
                {editandoId !== null && (
                    <Pressable style={styles.botaoCancelar} onPress={cancelarEdicao}>
                        <Text style={styles.botaoCancelarTexto}>Cancelar</Text>
                    </Pressable>
                )}
            </View>

            <Text style={styles.titulo}>Histórico</Text>

            {carregando ? (
                <Carregando texto="Buscando o histórico no servidor..." />
            ) : (
                <FlatList
                    data={historico}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.lista}
                    ListEmptyComponent={<Text style={styles.vazio}>Nenhum registro ainda.</Text>}
                    renderItem={({ item, index }) => {
                        const anterior = historico[index + 1];
                        const diferenca = anterior
                            ? Math.round((item.peso - anterior.peso) * 100) / 100
                            : 0;

                        return (
                            <View style={[styles.card, item.id === editandoId && styles.cardEditando]}>
                                <View style={styles.cardConteudo}>
                                    <Text style={styles.cardData}>
                                        {new Date(item.data).toLocaleDateString("pt-BR")}
                                    </Text>
                                    <Text style={styles.cardInfo}>
                                        {item.peso} kg · {item.series}x{item.repeticoes}
                                        {diferenca !== 0 && (
                                            <Text style={diferenca > 0 ? styles.subiu : styles.desceu}>
                                                {"  "}
                                                {diferenca > 0 ? "+" : ""}
                                                {diferenca} kg
                                            </Text>
                                        )}
                                    </Text>
                                </View>

                                <Pressable style={styles.icone} onPress={() => comecarEdicao(item)}>
                                    <Ionicons name="create-outline" size={22} color="#475569" />
                                </Pressable>
                                <Pressable style={styles.icone} onPress={() => confirmarExclusao(item)}>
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
    },
    campo: {
        flex: 1,
    },
    label: {
        color: "#475569",
        marginBottom: 4,
    },
    input: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: "#FFFFFF",
    },
    botoes: {
        flexDirection: "row",
        gap: 8,
        marginTop: 12,
    },
    botao: {
        flex: 1,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        padding: 14,
        alignItems: "center",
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
        padding: 14,
        alignItems: "center",
    },
    botaoCancelarTexto: {
        color: "#0F172A",
        fontWeight: "bold",
    },
    titulo: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 24,
        marginBottom: 8,
    },
    lista: {
        gap: 8,
        paddingBottom: 120,
    },
    vazio: {
        textAlign: "center",
        color: "#64748B",
        marginTop: 16,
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
    cardData: {
        color: "#64748B",
    },
    cardInfo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 2,
    },
    subiu: {
        color: "#16A34A",
        fontWeight: "bold",
    },
    desceu: {
        color: "#DC2626",
        fontWeight: "bold",
    },
    icone: {
        padding: 12,
    },
});
