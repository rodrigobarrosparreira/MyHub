import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, StyleSheet } from "react-native";
import { alertar } from "../components/alerta";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { RootStackParamList } from "../types/navigation";
import { Lembrete } from "../types/lembrete";
import { descreverErro } from "../api/http";
import { useLembretes } from "../state";
import { pedirPermissao, notificacoesDisponiveis } from "../notifications/lembretes";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import { daquiUmaHora, validarNovoLembrete } from "../dominio/lembretes";
import { formatarDataHora, formatarHora } from "../utils/formatacao";

type Props = NativeStackScreenProps<RootStackParamList, "Reminders">;

export default function Reminders({ navigation, route }: Props) {
    // A lista, o carregamento e as operações vêm do estado global: as mesmas
    // informações alimentam a tela Início e a tela de Feriados.
    const {
        lembretes,
        carregando,
        erro,
        semConexao,
        recarregar,
        adicionar,
        alternarConcluido,
        apagar,
    } = useLembretes();

    const [titulo, setTitulo] = useState("");
    const [texto, setTexto] = useState("");
    const [quando, setQuando] = useState<Date>(daquiUmaHora());
    const [seletorAberto, setSeletorAberto] = useState<"date" | "time" | null>(null);
    const [salvando, setSalvando] = useState(false);

    const { mensagem, mostrar } = useMensagem();

    // Lembrete tocado no calendário: fica destacado e a lista rola até ele.
    const destaque = route.params?.destaque ?? null;
    const lista = useRef<FlatList<Lembrete>>(null);
    const indiceDoDestaque = lembretes.findIndex((l) => l.id === destaque);

    useEffect(() => {
        if (!carregando && indiceDoDestaque > 0) {
            lista.current?.scrollToIndex({ index: indiceDoDestaque, animated: true, viewPosition: 0.3 });
        }
    }, [carregando, indiceDoDestaque]);

    useFocusEffect(
        useCallback(() => {
            // Sincroniza com o servidor sem o indicador de carga: a lista do
            // estado global já está na tela.
            recarregar(false);
            pedirPermissao();
        }, [recarregar])
    );

    async function salvarNovo() {
        // A regra (título obrigatório, data no futuro) mora em
        // src/dominio/lembretes.ts; a tela só decide como avisar.
        const validacao = validarNovoLembrete({ titulo, texto, quando });

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        setSalvando(true);

        try {
            // O agendamento da notificação e a gravação no backend ficam no
            // provider (src/state/LembretesContext.tsx), não na tela.
            await adicionar(validacao.valor);

            limparFormulario();
            mostrar("Lembrete salvo no servidor.");
        } catch (problema) {
            alertar("Não foi possível salvar", descreverErro(problema));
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

    async function alternar(lembrete: Lembrete) {
        try {
            const concluiu = await alternarConcluido(lembrete);

            mostrar(concluiu ? "Lembrete concluído." : "Lembrete reaberto.");
        } catch (problema) {
            alertar("Não foi possível atualizar", descreverErro(problema));
        }
    }

    async function apagarLembrete(lembrete: Lembrete) {
        try {
            await apagar(lembrete);
            mostrar("Lembrete apagado.");
        } catch (problema) {
            alertar("Não foi possível apagar", descreverErro(problema));
        }
    }

    function confirmarExclusao(lembrete: Lembrete) {
        alertar("Apagar lembrete", 'Apagar "' + lembrete.titulo + '"?', [
            { text: "Cancelar", style: "cancel" },
            { text: "Apagar", style: "destructive", onPress: () => apagarLembrete(lembrete) },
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
                    aoTentarNovamente={() => recarregar()}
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
                            {formatarHora(quando)}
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
                onPress={salvarNovo}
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
                    ref={lista}
                    data={lembretes}
                    onScrollToIndexFailed={(info) => {
                        // O item ainda não foi medido: tenta de novo depois do desenho.
                        setTimeout(
                            () => lista.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 }),
                            250
                        );
                    }}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.lista}
                    refreshing={false}
                    onRefresh={() => recarregar(false)}
                    ListEmptyComponent={<Text style={styles.vazio}>Nenhum lembrete ainda.</Text>}
                    renderItem={({ item }) => (
                        <View
                            testID={`lembrete-${item.id}`}
                            style={[
                                styles.card,
                                item.concluido && styles.cardConcluido,
                                item.id === destaque && styles.cardDestacado,
                            ]}
                        >
                            <Pressable
                                style={styles.icone}
                                onPress={() => alternar(item)}
                                accessibilityRole="button"
                                accessibilityLabel={
                                    item.concluido
                                        ? `Reabrir ${item.titulo}`
                                        : `Concluir ${item.titulo}`
                                }
                            >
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
                                <Text style={styles.cardData}>{formatarDataHora(item.quando)}</Text>
                            </View>

                            <Pressable
                                style={styles.icone}
                                onPress={() => confirmarExclusao(item)}
                                accessibilityRole="button"
                                accessibilityLabel={`Apagar ${item.titulo}`}
                            >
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
    cardDestacado: {
        borderWidth: 2,
        borderColor: "#2563EB",
        backgroundColor: "#EFF6FF",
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
