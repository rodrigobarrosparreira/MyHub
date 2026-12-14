import { useCallback, useMemo, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { MesDoHistorico } from "../types/financas";
import { buscarHistorico } from "../api/financas";
import { descreverErro, ficouSemConexao } from "../api/http";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import {
    SituacaoNaMedia,
    categoriasDoHistorico,
    compararMeses,
    descreverFatia,
    serieMensal,
    descreverComparacao,
    descreverDiferenca,
    formatarMoeda,
    nomeDoMes,
    somarMeses,
} from "../dominio/financas";

type Props = NativeStackScreenProps<RootStackParamList, "FinanceHistory">;

const MESES_NO_GRAFICO = 6;
const ALTURA_DO_GRAFICO = 160;
const ALVO_MINIMO = 48;

const NOMES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// Uma só cor (azul) para a magnitude: o mês escolhido no tom escuro, os outros
// no claro. A situação de cada categoria nunca é só cor: vem com ícone e texto.
const BARRA = "#93C5FD";
const BARRA_ESCOLHIDA = "#1D4ED8";

const APARENCIA: Record<
    SituacaoNaMedia,
    { icone: keyof typeof Ionicons.glyphMap; cor: string; rotulo: string }
> = {
    acima: { icone: "arrow-up", cor: "#B91C1C", rotulo: "acima da média" },
    nova: { icone: "sparkles-outline", cor: "#1D4ED8", rotulo: "não tinha antes" },
    "na-media": { icone: "remove", cor: "#475569", rotulo: "na média" },
    abaixo: { icone: "arrow-down", cor: "#15803D", rotulo: "abaixo da média" },
};

function nomeCurto(mes: string): string {
    return NOMES_CURTOS[Number(mes.slice(5, 7)) - 1] ?? mes;
}

export default function FinanceHistory({ navigation, route }: Props) {
    const [mes, setMes] = useState(route.params.mes);
    const [historico, setHistorico] = useState<MesDoHistorico[]>([]);
    const [tocado, setTocado] = useState<string | null>(null);
    /** Categoria mostrada no gráfico; null = todos os gastos. */
    const [categoriaDoGrafico, setCategoriaDoGrafico] = useState<string | null>(null);

    const rolagem = useRef<ScrollView>(null);
    const posicaoDoGrafico = useRef(0);

    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    const carregar = useCallback(
        async (mostrarCarregando = true) => {
            if (mostrarCarregando) {
                setCarregando(true);
            }

            try {
                setHistorico(await buscarHistorico(mes, MESES_NO_GRAFICO));
                setErro(null);
                setSemConexao(false);
            } catch (problema) {
                setHistorico([]);
                setErro(descreverErro(problema));
                setSemConexao(ficouSemConexao(problema));
            } finally {
                setCarregando(false);
            }
        },
        [mes]
    );

    useFocusEffect(
        useCallback(() => {
            carregar();
        }, [carregar])
    );

    const comparacao = useMemo(() => compararMeses(historico, mes), [historico, mes]);
    const serie = useMemo(() => serieMensal(historico, categoriaDoGrafico, mes), [historico, categoriaDoGrafico, mes]);
    const opcoesDoGrafico = useMemo(() => categoriasDoHistorico(historico), [historico]);
    const fatia = descreverFatia(serie, mes);

    function mudarMes(quantidade: number) {
        setTocado(null);
        setMes((atual) => somarMeses(atual, quantidade));
    }

    function escolherNoGrafico(categoria: string | null) {
        setTocado(null);
        setCategoriaDoGrafico(categoria);
    }

    /** Toque numa linha de "Por categoria": mostra essa categoria mês a mês no gráfico. */
    function verMesAMes(categoria: string) {
        escolherNoGrafico(categoria);
        rolagem.current?.scrollTo({ y: posicaoDoGrafico.current, animated: true });
    }

    function verTransacoes(categoria: string) {
        navigation.navigate("Finances", { mes, categoria });
    }

    const maiorValor = Math.max(1, ...serie.pontos.map((p) => p.valor), serie.media ?? 0);
    const alturaDe = (valor: number) => Math.round((Math.max(0, valor) / maiorValor) * ALTURA_DO_GRAFICO);
    const pontoTocado = serie.pontos.find((p) => p.mes === tocado) ?? null;

    const aparenciaDoTotal = comparacao.situacao === null ? null : APARENCIA[comparacao.situacao];

    return (
        <ScrollView
            ref={rolagem}
            style={styles.container}
            contentContainerStyle={styles.conteudo}
            refreshControl={<RefreshControl refreshing={false} onRefresh={() => carregar(false)} />}
        >
            {erro !== null && (
                <Aviso tipo={semConexao ? "atencao" : "erro"} texto={erro} aoTentarNovamente={() => carregar()} />
            )}

            <View style={styles.seletorDeMes}>
                <Pressable
                    style={styles.seta}
                    onPress={() => mudarMes(-1)}
                    accessibilityRole="button"
                    accessibilityLabel="Mês anterior"
                >
                    <Ionicons name="chevron-back" size={24} color="#0F172A" />
                </Pressable>
                <Text style={styles.mes}>{nomeDoMes(mes)}</Text>
                <Pressable
                    style={styles.seta}
                    onPress={() => mudarMes(1)}
                    accessibilityRole="button"
                    accessibilityLabel="Próximo mês"
                >
                    <Ionicons name="chevron-forward" size={24} color="#0F172A" />
                </Pressable>
            </View>

            {carregando ? (
                <Carregando texto="Buscando os meses..." />
            ) : (
                erro === null && (
                    <>
                        <View style={styles.cartao}>
                            <Text style={styles.rotulo}>Gastos no mês</Text>
                            <Text style={styles.valorGrande}>{formatarMoeda(comparacao.gastos)}</Text>

                            <View style={styles.linhaDoTotal}>
                                {aparenciaDoTotal !== null && (
                                    <Ionicons name={aparenciaDoTotal.icone} size={18} color={aparenciaDoTotal.cor} />
                                )}
                                <Text
                                    style={[styles.textoDoTotal, aparenciaDoTotal !== null && { color: aparenciaDoTotal.cor }]}
                                >
                                    {descreverComparacao(comparacao)}
                                </Text>
                            </View>
                        </View>

                        <View
                            style={styles.cartao}
                            onLayout={(evento) => {
                                posicaoDoGrafico.current = evento.nativeEvent.layout.y;
                            }}
                        >
                            <Text style={styles.tituloDoCartao}>
                                {categoriaDoGrafico ?? "Todos os gastos"} · últimos {MESES_NO_GRAFICO} meses
                            </Text>

                            {/* Uma linha de "chips": escolher o que o gráfico mostra. */}
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                style={styles.chips}
                                contentContainerStyle={styles.chipsConteudo}
                            >
                                {[null, ...opcoesDoGrafico].map((opcao) => {
                                    const ativo = opcao === categoriaDoGrafico;

                                    return (
                                        <Pressable
                                            key={opcao ?? "todas"}
                                            style={[styles.chip, ativo && styles.chipAtivo]}
                                            onPress={() => escolherNoGrafico(opcao)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: ativo }}
                                        >
                                            <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>
                                                {opcao ?? "Todas"}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </ScrollView>

                            <Text style={styles.dica}>
                                {pontoTocado === null
                                    ? "Toque numa barra para ver o valor."
                                    : pontoTocado.temDados
                                      ? `${nomeDoMes(pontoTocado.mes)}: ${formatarMoeda(pontoTocado.valor)}`
                                      : `${nomeDoMes(pontoTocado.mes)}: nenhum extrato importado`}
                            </Text>

                            <View style={styles.grafico}>
                                {serie.media !== null && (
                                    <View
                                        pointerEvents="none"
                                        style={[styles.linhaDaMedia, { bottom: alturaDe(serie.media) + 20 }]}
                                    >
                                        <Text style={styles.rotuloDaMedia}>média {formatarMoeda(serie.media)}</Text>
                                    </View>
                                )}

                                {serie.pontos.map((ponto) => {
                                    const escolhido = ponto.mes === mes;

                                    return (
                                        <Pressable
                                            key={ponto.mes}
                                            style={styles.coluna}
                                            onPress={() => setTocado(ponto.mes === tocado ? null : ponto.mes)}
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                                ponto.temDados
                                                    ? `${nomeDoMes(ponto.mes)}: ${formatarMoeda(ponto.valor)}`
                                                    : `${nomeDoMes(ponto.mes)}: sem dados`
                                            }
                                        >
                                            {escolhido && ponto.temDados && (
                                                <Text style={styles.valorDaBarra} numberOfLines={1}>
                                                    {/* Sem centavos: o valor inteiro cabe em cima da barra. */}
                                                    {formatarMoeda(Math.round(ponto.valor)).replace(",00", "")}
                                                </Text>
                                            )}
                                            {ponto.temDados ? (
                                                <View
                                                    style={[
                                                        styles.barra,
                                                        {
                                                            height: Math.max(2, alturaDe(ponto.valor)),
                                                            backgroundColor: escolhido ? BARRA_ESCOLHIDA : BARRA,
                                                        },
                                                        ponto.mes === tocado && styles.barraTocada,
                                                    ]}
                                                />
                                            ) : (
                                                <Text style={styles.semDados}>—</Text>
                                            )}
                                            <Text style={[styles.mesCurto, escolhido && styles.mesCurtoEscolhido]}>
                                                {nomeCurto(ponto.mes)}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>

                            {fatia !== null && <Text style={styles.fatia}>{fatia}</Text>}

                            {/* Tabela mês a mês: os mesmos números do gráfico, em texto, com a situação. */}
                            <View style={styles.tabela}>
                                {[...serie.pontos].reverse().map((ponto) => {
                                    const aparencia = ponto.situacao === null ? null : APARENCIA[ponto.situacao];

                                    return (
                                        <View key={ponto.mes} style={styles.linhaDaTabela}>
                                            <Text style={[styles.tabelaMes, ponto.mes === mes && styles.tabelaMesEscolhido]}>
                                                {nomeDoMes(ponto.mes)}
                                            </Text>
                                            {ponto.temDados ? (
                                                <View style={styles.tabelaValores}>
                                                    <Text style={styles.tabelaValor}>
                                                        {formatarMoeda(ponto.valor)}
                                                        {ponto.fatia !== null &&
                                                            ` · ${Math.round(ponto.fatia * 100)}% do mês`}
                                                    </Text>
                                                    {aparencia !== null && (
                                                        <View style={styles.situacaoLinha}>
                                                            <Ionicons name={aparencia.icone} size={12} color={aparencia.cor} />
                                                            <Text style={[styles.tabelaSituacao, { color: aparencia.cor }]}>
                                                                {aparencia.rotulo}
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                            ) : (
                                                <Text style={styles.tabelaSemDados}>sem dados</Text>
                                            )}
                                        </View>
                                    );
                                })}
                            </View>

                            {categoriaDoGrafico !== null && (
                                <Pressable
                                    style={styles.botaoContorno}
                                    onPress={() => verTransacoes(categoriaDoGrafico)}
                                    accessibilityRole="button"
                                >
                                    <Ionicons name="list-outline" size={18} color="#0F172A" />
                                    <Text style={styles.botaoContornoTexto}>
                                        Ver transações de {categoriaDoGrafico} em {nomeDoMes(mes).split(" ")[0].toLowerCase()}
                                    </Text>
                                </Pressable>
                            )}
                        </View>

                        {comparacao.categorias.length > 0 && (
                            <View style={styles.cartao}>
                                <Text style={styles.tituloDoCartao}>Por categoria</Text>
                                <Text style={styles.dica}>
                                    Comparado com a média. Toque para ver a categoria mês a mês.
                                </Text>

                                {comparacao.categorias.map((item) => {
                                    const aparencia = APARENCIA[item.situacao];

                                    return (
                                        <Pressable
                                            key={item.categoria}
                                            style={styles.categoria}
                                            onPress={() => verMesAMes(item.categoria)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: categoriaDoGrafico === item.categoria }}
                                            accessibilityHint="Mostra esta categoria mês a mês no gráfico"
                                        >
                                            <View style={styles.categoriaTexto}>
                                                <Text style={styles.categoriaNome}>{item.categoria}</Text>
                                                <Text style={styles.categoriaDetalhe}>
                                                    {formatarMoeda(item.atual)} · média {formatarMoeda(item.media)}
                                                </Text>
                                            </View>

                                            <View style={styles.categoriaSituacao}>
                                                <View style={styles.situacaoLinha}>
                                                    <Ionicons name={aparencia.icone} size={14} color={aparencia.cor} />
                                                    <Text style={[styles.situacaoTexto, { color: aparencia.cor }]}>
                                                        {item.situacao === "na-media" || item.situacao === "nova"
                                                            ? aparencia.rotulo
                                                            : descreverDiferenca(item.diferenca, item.fracao)}
                                                    </Text>
                                                </View>
                                                {(item.situacao === "acima" || item.situacao === "abaixo") && (
                                                    <Text style={styles.situacaoRotulo}>{aparencia.rotulo}</Text>
                                                )}
                                            </View>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}
                    </>
                )
            )}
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
    seletorDeMes: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },
    seta: {
        width: ALVO_MINIMO,
        height: ALVO_MINIMO,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        backgroundColor: "#FFFFFF",
        alignItems: "center",
        justifyContent: "center",
    },
    mes: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cartao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        padding: 16,
        marginBottom: 12,
    },
    rotulo: {
        color: "#64748B",
        fontSize: 13,
    },
    valorGrande: {
        fontSize: 28,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 2,
    },
    linhaDoTotal: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 6,
    },
    textoDoTotal: {
        flex: 1,
        color: "#475569",
        fontWeight: "600",
    },
    tituloDoCartao: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    dica: {
        color: "#64748B",
        fontSize: 12,
        marginTop: 2,
        marginBottom: 8,
    },
    grafico: {
        flexDirection: "row",
        alignItems: "flex-end",
        height: ALTURA_DO_GRAFICO + 44,
        borderBottomWidth: 0,
    },
    linhaDaMedia: {
        position: "absolute",
        left: 0,
        right: 0,
        borderTopWidth: 1,
        borderTopColor: "#64748B",
        zIndex: 1,
    },
    // À esquerda: o mês escolhido costuma ser a última barra, à direita.
    rotuloDaMedia: {
        position: "absolute",
        left: 0,
        top: -16,
        fontSize: 11,
        color: "#475569",
        backgroundColor: "#FFFFFF",
        paddingHorizontal: 4,
    },
    coluna: {
        flex: 1,
        alignItems: "center",
        justifyContent: "flex-end",
        minHeight: ALVO_MINIMO,
        height: "100%",
    },
    barra: {
        width: "60%",
        borderTopLeftRadius: 4,
        borderTopRightRadius: 4,
    },
    barraTocada: {
        opacity: 0.75,
    },
    valorDaBarra: {
        fontSize: 11,
        fontWeight: "bold",
        color: "#0F172A",
        marginBottom: 2,
    },
    semDados: {
        color: "#94A3B8",
        marginBottom: 2,
    },
    mesCurto: {
        marginTop: 6,
        height: 14,
        fontSize: 12,
        color: "#64748B",
    },
    mesCurtoEscolhido: {
        color: "#0F172A",
        fontWeight: "bold",
    },
    categoria: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        borderTopWidth: 1,
        borderTopColor: "#F1F5F9",
    },
    categoriaTexto: {
        flex: 1,
    },
    categoriaNome: {
        color: "#0F172A",
        fontWeight: "bold",
    },
    categoriaDetalhe: {
        color: "#64748B",
        fontSize: 12,
        marginTop: 2,
    },
    categoriaSituacao: {
        alignItems: "flex-end",
    },
    situacaoLinha: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    situacaoTexto: {
        fontWeight: "bold",
        fontSize: 13,
    },
    chips: {
        flexGrow: 0,
        marginTop: 10,
        marginHorizontal: -16,
    },
    chipsConteudo: {
        gap: 8,
        paddingHorizontal: 16,
    },
    chip: {
        minHeight: ALVO_MINIMO,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    chipAtivo: {
        backgroundColor: "#0F172A",
        borderColor: "#0F172A",
    },
    chipTexto: {
        color: "#0F172A",
    },
    chipTextoAtivo: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    fatia: {
        marginTop: 12,
        color: "#0F172A",
        fontWeight: "600",
    },
    tabela: {
        marginTop: 12,
        borderTopWidth: 1,
        borderTopColor: "#F1F5F9",
    },
    linhaDaTabela: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 40,
        borderBottomWidth: 1,
        borderBottomColor: "#F1F5F9",
    },
    tabelaMes: {
        flex: 1,
        color: "#475569",
        fontSize: 13,
    },
    tabelaMesEscolhido: {
        color: "#0F172A",
        fontWeight: "bold",
    },
    tabelaValores: {
        alignItems: "flex-end",
    },
    tabelaValor: {
        color: "#0F172A",
        fontSize: 13,
        fontWeight: "600",
    },
    tabelaSituacao: {
        fontSize: 11,
    },
    tabelaSemDados: {
        color: "#94A3B8",
        fontSize: 12,
    },
    botaoContorno: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: ALVO_MINIMO,
        marginTop: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    botaoContornoTexto: {
        color: "#0F172A",
        fontWeight: "600",
    },
    situacaoRotulo: {
        color: "#64748B",
        fontSize: 11,
    },
});
