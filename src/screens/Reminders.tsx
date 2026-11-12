import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, StyleSheet, Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { RootStackParamList } from "../types/navigation";
import { Lembrete } from "../types/lembrete";
import { lerCache, gravarCache } from "../storage/lembretes";
import { descreverErro, ficouSemConexao } from "../api/http";
import {
    listarLembretes,
    criarLembrete,
    atualizarLembrete,
    removerLembrete,
} from "../api/lembretes";
import {
    pedirPermissao,
    agendarNotificacao,
    cancelarNotificacao,
    notificacoesDisponiveis,
} from "../notifications/lembretes";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";

function daquiUmaHora(): Date {
    const data = new Date(Date.now() + 60 * 60 * 1000);
    data.setSeconds(0, 0);
    return data;
}

function formatarData(iso: string): string {
    const data = new Date(iso);
    const dia = data.toLocaleDateString("pt-BR");
    const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    return dia + " às " + hora;
}

type Props = NativeStackScreenProps<RootStackParamList, "Reminders">;

export default function Reminders({ navigation }: Props) {
    const [lembretes, setLembretes] = useState<Lembrete[]>([]);
    const [titulo, setTitulo] = useState("");
    const [texto, setTexto] = useState("");
    const [quando, setQuando] = useState<Date>(daquiUmaHora());
    const [seletorAberto, setSeletorAberto] = useState<"date" | "time" | null>(null);

    const [carregando, setCarregando] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    const { mensagem, mostrar } = useMensagem();

    const carregar = useCallback(async (mostrarCarregando = true) => {
        if (mostrarCarregando) {
            setCarregando(true);
        }

        try {
            const lista = await listarLembretes();

            setLembretes(lista);
            setErro(null);
            setSemConexao(false);
            await gravarCache(lista);
        } catch (problema) {
            setLembretes(await lerCache());
            setErro(descreverErro(problema));
            setSemConexao(ficouSemConexao(problema));
        } finally {
            setCarregando(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            carregar();
            pedirPermissao();
        }, [carregar])
    );

    const ordenados = [...lembretes].sort(
        (a, b) => new Date(a.quando).getTime() - new Date(b.quando).getTime()
    );

    async function guardar(lista: Lembrete[]) {
        setLembretes(lista);
        await gravarCache(lista);
    }

    async function adicionar() {
        const tituloLimpo = titulo.trim();

        if (tituloLimpo === "") {
            Alert.alert("Atenção", "O lembrete precisa de um título.");
            return;
        }

        if (quando.getTime() <= Date.now()) {
            Alert.alert("Atenção", "Escolha uma data e hora que ainda não passaram.");
            return;
        }

        const textoLimpo = texto.trim();

        setSalvando(true);

        // A notificação é agendada no próprio aparelho; o backend só guarda o
        // identificador devolvido pelo sistema para conseguir cancelá-la depois.
        const notificacaoId = await agendarNotificacao(tituloLimpo, textoLimpo, quando);

        try {
            const criado = await criarLembrete({
                titulo: tituloLimpo,
                texto: textoLimpo,
                quando: quando.toISOString(),
                notificacaoId,
            });

            await guardar([...lembretes, criado]);
            setErro(null);
            setSemConexao(false);
            limparFormulario();
            mostrar("Lembrete salvo no servidor.");
        } catch (problema) {
            // Se o servidor recusou, o aviso agendado não deve sobrar no aparelho.
            if (notificacaoId !== null) {
                await cancelarNotificacao(notificacaoId);
            }

            Alert.alert("Não foi possível salvar", descreverErro(problema));
        } finally {
            setSalvando(false);
        }
    }

    function limparFormulario() {
        setTitulo("");
        setTexto("");
        setQuando(daquiUmaHora());
    }

    function aoEscolher(evento: DateTimePickerEvent, escolhida?: Date) {
        setSeletorAberto(null);

        if (evento.type === "set" && escolhida !== undefined) {
            setQuando(escolhida);
        }
    }

    async function alternarConcluido(lembrete: Lembrete) {
        const concluindo = !lembrete.concluido;

        try {
            const alterado = await atualizarLembrete(lembrete.id, {
                concluido: concluindo,
                notificacaoId: concluindo ? null : lembrete.notificacaoId,
            });

            if (concluindo && lembrete.notificacaoId !== null) {
                await cancelarNotificacao(lembrete.notificacaoId);
            }

            await guardar(lembretes.map((l) => (l.id === alterado.id ? alterado : l)));
            mostrar(concluindo ? "Lembrete concluído." : "Lembrete reaberto.");
        } catch (problema) {
            Alert.alert("Não foi possível atualizar", descreverErro(problema));
        }
    }

    async function apagar(lembrete: Lembrete) {
        try {
            await removerLembrete(lembrete.id);

            if (lembrete.notificacaoId !== null) {
                await cancelarNotificacao(lembrete.notificacaoId);
            }

            await guardar(lembretes.filter((l) => l.id !== lembrete.id));
            mostrar("Lembrete apagado.");
        } catch (problema) {
            Alert.alert("Não foi possível apagar", descreverErro(problema));
        }
    }

    function confirmarExclusao(lembrete: Lembrete) {
        Alert.alert("Apagar lembrete", 'Apagar "' + lembrete.titulo + '"?', [
            { text: "Cancelar", style: "cancel" },
            { text: "Apagar", style: "destructive", onPress: () => apagar(lembrete) },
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
                            ? "Sem conexão com o servidor. Mostrando os lembretes salvos no aparelho."
                            : erro
                    }
                    aoTentarNovamente={() => carregar()}
                />
            )}

            {!notificacoesDisponiveis && (
                <Aviso
                    tipo="atencao"
                    texto="Neste ambiente os avisos não disparam. Os lembretes são salvos normalmente."
                />
            )}

            <TextInput
                style={styles.input}
                placeholder="Título (ex.: Tomar remédio)"
                value={titulo}
                onChangeText={setTitulo}
            />

            <TextInput
                style={[styles.input, styles.inputTexto]}
                placeholder="Detalhes (opcional)"
                value={texto}
                onChangeText={setTexto}
                multiline
            />

            <View style={styles.linha}>
                <View style={styles.campo}>
                    <Text style={styles.label}>Data</Text>
                    <Pressable
                        style={[styles.input, styles.seletor]}
                        onPress={() => setSeletorAberto("date")}
                    >
                        <Ionicons name="calendar-outline" size={18} color="#475569" />
                        <Text>{quando.toLocaleDateString("pt-BR")}</Text>
                    </Pressable>
                </View>
                <View style={styles.campo}>
                    <Text style={styles.label}>Hora</Text>
                    <Pressable
                        style={[styles.input, styles.seletor]}
                        onPress={() => setSeletorAberto("time")}
                    >
                        <Ionicons name="time-outline" size={18} color="#475569" />
                        <Text>
                            {quando.toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                            })}
                        </Text>
                    </Pressable>
                </View>
            </View>

            {seletorAberto !== null && (
                <DateTimePicker
                    value={quando}
                    mode={seletorAberto}
                    is24Hour
                    minimumDate={new Date()}
                    onChange={aoEscolher}
                />
            )}

            <Pressable
                style={[styles.botao, salvando && styles.botaoDesligado]}
                onPress={adicionar}
                disabled={salvando}
            >
                <Text style={styles.botaoTexto}>
                    {salvando ? "Salvando..." : "Adicionar lembrete"}
                </Text>
            </Pressable>

            <Pressable style={styles.atalho} onPress={() => navigation.navigate("Holidays")}>
                <Ionicons name="calendar-outline" size={16} color="#0F172A" />
                <Text style={styles.atalhoTexto}>Criar a partir de um feriado nacional</Text>
                <Ionicons name="chevron-forward" size={16} color="#64748B" />
            </Pressable>

            <Text style={styles.titulo}>Próximos</Text>

            {carregando ? (
                <Carregando texto="Buscando lembretes no servidor..." />
            ) : (
                <FlatList
                    data={ordenados}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.lista}
                    refreshing={false}
                    onRefresh={() => carregar(false)}
                    ListEmptyComponent={<Text style={styles.vazio}>Nenhum lembrete ainda.</Text>}
                    renderItem={({ item }) => (
                        <View style={[styles.card, item.concluido && styles.cardConcluido]}>
                            <Pressable style={styles.icone} onPress={() => alternarConcluido(item)}>
                                <Ionicons
                                    name={item.concluido ? "checkmark-circle" : "ellipse-outline"}
                                    size={26}
                                    color={item.concluido ? "#16A34A" : "#94A3B8"}
                                />
                            </Pressable>

                            <View style={styles.cardConteudo}>
                                <Text style={[styles.cardTitulo, item.concluido && styles.textoConcluido]}>
                                    {item.titulo}
                                </Text>
                                {item.texto !== "" && <Text style={styles.cardTexto}>{item.texto}</Text>}
                                <Text style={styles.cardData}>{formatarData(item.quando)}</Text>
                            </View>

                            <Pressable style={styles.icone} onPress={() => confirmarExclusao(item)}>
                                <Ionicons name="trash-outline" size={22} color="#DC2626" />
                            </Pressable>
                        </View>
                    )}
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
    input: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: "#FFFFFF",
        marginBottom: 8,
    },
    inputTexto: {
        minHeight: 60,
        textAlignVertical: "top",
    },
    linha: {
        flexDirection: "row",
        gap: 8,
    },
    campo: {
        flex: 1,
    },
    seletor: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    label: {
        color: "#475569",
        marginBottom: 4,
    },
    botao: {
        backgroundColor: "#0F172A",
        borderRadius: 8,
        padding: 14,
        alignItems: "center",
        marginTop: 4,
    },
    botaoDesligado: {
        opacity: 0.6,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    atalho: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 10,
        paddingVertical: 10,
    },
    atalhoTexto: {
        flex: 1,
        color: "#0F172A",
        fontSize: 13,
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
    cardConcluido: {
        backgroundColor: "#F8FAFC",
    },
    cardConteudo: {
        flex: 1,
        paddingVertical: 14,
    },
    cardTitulo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    textoConcluido: {
        textDecorationLine: "line-through",
        color: "#94A3B8",
    },
    cardTexto: {
        color: "#475569",
        marginTop: 2,
    },
    cardData: {
        color: "#64748B",
        marginTop: 4,
    },
    icone: {
        padding: 12,
    },
});
