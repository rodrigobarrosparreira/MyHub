import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, FlatList, StyleSheet, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Feriado } from "../types/feriado";
import {
    buscarFeriados,
    descreverErroDoServico,
    servicoForaDeAlcance,
    BRASIL_API_URL,
} from "../api/feriados";
import { criarLembrete } from "../api/lembretes";
import { descreverErro } from "../api/http";
import { agendarNotificacao, cancelarNotificacao } from "../notifications/lembretes";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";

const DIAS_DA_SEMANA = [
    "domingo",
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
];

const HORA_DO_LEMBRETE = 9;

/**
 * Converte o "2026-12-25" da API em uma data local.
 *
 * `new Date("2026-12-25")` seria interpretado como meia-noite em UTC, o que no
 * horário de Brasília cai no dia 24. Por isso os pedaços são separados na mão.
 */
function dataDoFeriado(iso: string): Date {
    const [ano, mes, dia] = iso.split("-").map(Number);

    return new Date(ano, mes - 1, dia, HORA_DO_LEMBRETE, 0, 0, 0);
}

function formatar(data: Date): string {
    const dia = String(data.getDate()).padStart(2, "0");
    const mes = String(data.getMonth() + 1).padStart(2, "0");

    return `${dia}/${mes}/${data.getFullYear()} · ${DIAS_DA_SEMANA[data.getDay()]}`;
}

export default function Holidays() {
    const [ano, setAno] = useState(new Date().getFullYear());
    const [somenteProximos, setSomenteProximos] = useState(true);

    const [feriados, setFeriados] = useState<Feriado[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);
    const [criandoPara, setCriandoPara] = useState<string | null>(null);

    const { mensagem, mostrar } = useMensagem();

    const carregar = useCallback(async (anoBuscado: number) => {
        setCarregando(true);
        setErro(null);

        try {
            const lista = await buscarFeriados(anoBuscado);

            setFeriados(lista);
            setSemConexao(false);
        } catch (problema) {
            setFeriados([]);
            setErro(descreverErroDoServico(problema));
            setSemConexao(servicoForaDeAlcance(problema));
        } finally {
            setCarregando(false);
        }
    }, []);

    useEffect(() => {
        carregar(ano);
    }, [ano, carregar]);

    const visiveis = somenteProximos
        ? feriados.filter((feriado) => dataDoFeriado(feriado.date).getTime() > Date.now())
        : feriados;

    // Usa o feriado consultado no serviço externo para criar um lembrete no
    // backend do próprio projeto: é aqui que a Etapa 6 encosta na Etapa 5.
    async function criarLembreteDoFeriado(feriado: Feriado) {
        const quando = dataDoFeriado(feriado.date);

        if (quando.getTime() <= Date.now()) {
            Alert.alert("Atenção", "Esse feriado já passou, não dá para criar um lembrete.");
            return;
        }

        const titulo = `Feriado: ${feriado.name}`;
        const texto = `Feriado nacional em ${formatar(quando)}.`;

        setCriandoPara(feriado.date);

        const notificacaoId = await agendarNotificacao(titulo, texto, quando);

        try {
            await criarLembrete({
                titulo,
                texto,
                quando: quando.toISOString(),
                notificacaoId,
            });

            mostrar(`Lembrete criado para ${feriado.name}.`);
        } catch (problema) {
            if (notificacaoId !== null) {
                await cancelarNotificacao(notificacaoId);
            }

            Alert.alert("Não foi possível criar o lembrete", descreverErro(problema));
        } finally {
            setCriandoPara(null);
        }
    }

    return (
        <View style={styles.container}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            <View style={styles.seletorDeAno}>
                <Pressable style={styles.setaAno} onPress={() => setAno(ano - 1)}>
                    <Ionicons name="chevron-back" size={22} color="#0F172A" />
                </Pressable>

                <Text style={styles.ano}>{ano}</Text>

                <Pressable style={styles.setaAno} onPress={() => setAno(ano + 1)}>
                    <Ionicons name="chevron-forward" size={22} color="#0F172A" />
                </Pressable>
            </View>

            <Pressable
                style={styles.filtro}
                onPress={() => setSomenteProximos(!somenteProximos)}
            >
                <Ionicons
                    name={somenteProximos ? "checkbox" : "square-outline"}
                    size={20}
                    color="#0F172A"
                />
                <Text style={styles.filtroTexto}>Mostrar apenas os que ainda vão acontecer</Text>
            </Pressable>

            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={erro}
                    aoTentarNovamente={() => carregar(ano)}
                />
            )}

            {carregando ? (
                <Carregando texto="Consultando os feriados na BrasilAPI..." />
            ) : (
                <FlatList
                    data={visiveis}
                    keyExtractor={(item) => `${item.date}-${item.name}`}
                    contentContainerStyle={styles.lista}
                    refreshing={false}
                    onRefresh={() => carregar(ano)}
                    ListEmptyComponent={
                        erro === null ? (
                            <View style={styles.vazio}>
                                <Ionicons name="calendar-clear-outline" size={32} color="#94A3B8" />
                                <Text style={styles.vazioTitulo}>
                                    {somenteProximos
                                        ? `Nenhum feriado ainda por vir em ${ano}.`
                                        : `Nenhum feriado encontrado para ${ano}.`}
                                </Text>
                                {somenteProximos && (
                                    <Text style={styles.vazioTexto}>
                                        Desmarque o filtro acima para ver o ano inteiro.
                                    </Text>
                                )}
                            </View>
                        ) : null
                    }
                    renderItem={({ item }) => {
                        const data = dataDoFeriado(item.date);
                        const criando = criandoPara === item.date;

                        return (
                            <View style={styles.card}>
                                <View style={styles.cardConteudo}>
                                    <Text style={styles.cardTitulo}>{item.name}</Text>
                                    <Text style={styles.cardData}>{formatar(data)}</Text>
                                </View>

                                <Pressable
                                    style={[styles.botao, criando && styles.botaoDesligado]}
                                    onPress={() => criarLembreteDoFeriado(item)}
                                    disabled={criando}
                                >
                                    <Ionicons name="alarm-outline" size={16} color="#FFFFFF" />
                                    <Text style={styles.botaoTexto}>
                                        {criando ? "Criando..." : "Lembrete"}
                                    </Text>
                                </Pressable>
                            </View>
                        );
                    }}
                />
            )}

            <Text style={styles.rodape}>Fonte: {BRASIL_API_URL}/feriados/v1/{ano}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 16,
    },
    seletorDeAno: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        marginBottom: 8,
    },
    setaAno: {
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        padding: 8,
        backgroundColor: "#FFFFFF",
    },
    ano: {
        fontSize: 22,
        fontWeight: "bold",
        color: "#0F172A",
        minWidth: 70,
        textAlign: "center",
    },
    filtro: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 10,
        marginBottom: 4,
    },
    filtroTexto: {
        color: "#475569",
        fontSize: 13,
    },
    lista: {
        gap: 8,
        paddingBottom: 120,
    },
    vazio: {
        alignItems: "center",
        gap: 8,
        marginTop: 32,
        paddingHorizontal: 24,
    },
    vazioTitulo: {
        color: "#475569",
        fontWeight: "bold",
        textAlign: "center",
    },
    vazioTexto: {
        color: "#64748B",
        fontSize: 13,
        textAlign: "center",
    },
    card: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 14,
        gap: 8,
    },
    cardConteudo: {
        flex: 1,
    },
    cardTitulo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cardData: {
        color: "#64748B",
        marginTop: 2,
    },
    botao: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: "#0F172A",
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    botaoDesligado: {
        opacity: 0.6,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
        fontSize: 13,
    },
    rodape: {
        fontSize: 11,
        color: "#94A3B8",
        textAlign: "center",
        paddingTop: 8,
    },
});
