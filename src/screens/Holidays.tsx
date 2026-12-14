import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, FlatList, StyleSheet } from "react-native";
import { alertar } from "../components/alerta";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../types/navigation";
import { Feriado } from "../types/feriado";
import {
    buscarFeriados,
    descreverErroDoServico,
    servicoForaDeAlcance,
    BRASIL_API_URL,
} from "../api/feriados";
import { descreverErro } from "../api/http";
import { useLembretes } from "../state";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import {
    dataDoFeriado,
    feriadosVisiveis,
    formatarDataDoFeriado,
    montarLembreteDoFeriado,
} from "../dominio/feriados";

type Props = NativeStackScreenProps<RootStackParamList, "Holidays">;

export default function Holidays({ route }: Props) {
    const [ano, setAno] = useState(route.params?.ano ?? new Date().getFullYear());
    // Vindo do calendário com um feriado escolhido, mostra o ano inteiro: o
    // feriado tocado pode já ter passado.
    const [somenteProximos, setSomenteProximos] = useState(route.params?.data === undefined);
    const [destaque, setDestaque] = useState(route.params?.data ?? null);
    const [pedidoAplicado, setPedidoAplicado] = useState(route.params);

    const [feriados, setFeriados] = useState<Feriado[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);
    const [criandoPara, setCriandoPara] = useState<string | null>(null);

    // Novo pedido do calendário com a tela já aberta: aplica durante a
    // renderização, sem efeito extra (como em Finanças).
    if (route.params !== pedidoAplicado) {
        setPedidoAplicado(route.params);

        if (route.params?.data !== undefined) {
            setDestaque(route.params.data);
            setSomenteProximos(false);
        }

        if (route.params?.ano !== undefined && route.params.ano !== ano) {
            setCarregando(true);
            setErro(null);
            setAno(route.params.ano);
        }
    }

    // Criar lembrete a partir do feriado passa pelo estado global.
    const { adicionar } = useLembretes();
    const { mensagem, mostrar } = useMensagem();

    // Só mexe no estado depois da resposta. `aindaValida` descarta respostas
    // atrasadas: se o usuário trocou de ano antes de a BrasilAPI responder, a
    // lista do ano anterior não pode sobrescrever a do ano atual.
    const buscar = useCallback(
        (anoBuscado: number, aindaValida: () => boolean = () => true) =>
            buscarFeriados(anoBuscado)
                .then(
                    (lista) => {
                        if (aindaValida()) {
                            setFeriados(lista);
                            setSemConexao(false);
                        }
                    },
                    (problema) => {
                        if (aindaValida()) {
                            setFeriados([]);
                            setErro(descreverErroDoServico(problema));
                            setSemConexao(servicoForaDeAlcance(problema));
                        }
                    }
                )
                .finally(() => {
                    if (aindaValida()) {
                        setCarregando(false);
                    }
                }),
        []
    );

    useEffect(() => {
        let ativa = true;

        buscar(ano, () => ativa);

        return () => {
            ativa = false;
        };
    }, [ano, buscar]);

    // O indicador de carga é ligado por quem pede a consulta (troca de ano ou
    // "tentar novamente"), e não dentro do efeito.
    function mudarAno(novoAno: number) {
        setCarregando(true);
        setErro(null);
        setAno(novoAno);
    }

    function tentarDeNovo() {
        setCarregando(true);
        setErro(null);
        buscar(ano);
    }

    const visiveis = feriadosVisiveis(feriados, somenteProximos);
    const lista = useRef<FlatList<Feriado>>(null);
    const indiceDoDestaque = visiveis.findIndex((f) => f.date === destaque);

    // Rola até o feriado destacado assim que a lista estiver na tela.
    useEffect(() => {
        if (!carregando && indiceDoDestaque > 0) {
            lista.current?.scrollToIndex({ index: indiceDoDestaque, animated: true, viewPosition: 0.3 });
        }
    }, [carregando, indiceDoDestaque]);

    // Usa o feriado consultado no serviço externo para criar um lembrete no
    // backend do próprio projeto: é aqui que a Etapa 6 encosta na Etapa 5.
    async function criarLembreteDoFeriado(feriado: Feriado) {
        const montado = montarLembreteDoFeriado(feriado);

        if (!montado.ok) {
            alertar("Atenção", montado.mensagem);
            return;
        }

        setCriandoPara(feriado.date);

        try {
            // `adicionar` é a ação do estado global: ela agenda a notificação,
            // grava no backend e atualiza a lista que a tela de Lembretes e o
            // cartão da tela Início estão mostrando. Por isso o contador do
            // Início já muda antes de o usuário sair daqui.
            await adicionar(montado.valor);

            mostrar(`Lembrete criado para ${feriado.name}.`);
        } catch (problema) {
            alertar("Não foi possível criar o lembrete", descreverErro(problema));
        } finally {
            setCriandoPara(null);
        }
    }

    return (
        <View style={styles.container}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            <View style={styles.seletorDeAno}>
                <Pressable
                    style={styles.setaAno}
                    onPress={() => mudarAno(ano - 1)}
                    accessibilityRole="button"
                    accessibilityLabel="Ano anterior"
                >
                    <Ionicons name="chevron-back" size={22} color="#0F172A" />
                </Pressable>

                <Text style={styles.ano}>{ano}</Text>

                <Pressable
                    style={styles.setaAno}
                    onPress={() => mudarAno(ano + 1)}
                    accessibilityRole="button"
                    accessibilityLabel="Próximo ano"
                >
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
                    aoTentarNovamente={tentarDeNovo}
                />
            )}

            {carregando ? (
                <Carregando texto="Consultando os feriados na BrasilAPI..." />
            ) : (
                <FlatList
                    ref={lista}
                    data={visiveis}
                    onScrollToIndexFailed={(info) => {
                        // O item ainda não foi medido: tenta de novo depois do desenho.
                        setTimeout(
                            () => lista.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 }),
                            250
                        );
                    }}
                    keyExtractor={(item) => `${item.date}-${item.name}`}
                    contentContainerStyle={styles.lista}
                    refreshing={false}
                    onRefresh={tentarDeNovo}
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
                            <View style={[styles.card, item.date === destaque && styles.cardDestacado]}>
                                <View style={styles.cardConteudo}>
                                    <Text style={styles.cardTitulo}>{item.name}</Text>
                                    <Text style={styles.cardData}>{formatarDataDoFeriado(data)}</Text>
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
    cardDestacado: {
        borderWidth: 2,
        borderColor: "#7C3AED",
        backgroundColor: "#F5F3FF",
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
