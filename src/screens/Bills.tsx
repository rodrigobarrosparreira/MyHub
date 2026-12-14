import { useCallback, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from "react-native";
import { alertar } from "../components/alerta";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Categoria, ContaFixa } from "../types/financas";
import { atualizarConta, criarConta, listarCategorias, listarContas, removerConta } from "../api/financas";
import { descreverErro, ficouSemConexao } from "../api/http";
import { useMensagem } from "../hooks/useMensagem";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import { formatarMoeda, validarConta } from "../dominio/financas";
import { totalDasContas } from "../dominio/calendario";

// Contas fixas: as despesas que se repetem todo mês (aluguel, internet,
// academia...). Cada uma aparece no calendário no dia do vencimento, e o
// calendário traz a pessoa de volta para cá ao tocar nela.

type Props = NativeStackScreenProps<RootStackParamList, "Bills">;

const ALVO_MINIMO = 48;

/** Categorias que não fazem sentido para uma despesa. */
const FORA_DAS_CONTAS = ["Receitas", "Movimentação interna"];

export default function Bills({ route }: Props) {
    const [contas, setContas] = useState<ContaFixa[]>([]);
    const [categorias, setCategorias] = useState<Categoria[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    const [editandoId, setEditandoId] = useState<string | null>(null);
    const [nome, setNome] = useState("");
    const [valor, setValor] = useState("");
    const [dia, setDia] = useState("");
    const [categoria, setCategoria] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    // Conta destacada (vinda do calendário). Aplicada durante a renderização,
    // como em Finanças, para funcionar também quando a tela já está aberta.
    const [destaque, setDestaque] = useState(route.params?.destaque ?? null);
    const [pedidoAplicado, setPedidoAplicado] = useState(route.params);

    if (route.params !== pedidoAplicado) {
        setPedidoAplicado(route.params);
        setDestaque(route.params?.destaque ?? null);
    }

    const rolagem = useRef<ScrollView>(null);
    const { mensagem, mostrar } = useMensagem();

    const carregar = useCallback(
        () =>
            Promise.all([listarContas(), listarCategorias()])
                .then(
                    ([lista, cats]) => {
                        setContas(lista);
                        setCategorias(cats);
                        setErro(null);
                        setSemConexao(false);
                    },
                    (problema) => {
                        setErro(descreverErro(problema));
                        setSemConexao(ficouSemConexao(problema));
                    }
                )
                .finally(() => setCarregando(false)),
        []
    );

    useFocusEffect(
        useCallback(() => {
            carregar();
        }, [carregar])
    );

    function limpar() {
        setEditandoId(null);
        setNome("");
        setValor("");
        setDia("");
        setCategoria(null);
    }

    function editar(conta: ContaFixa) {
        setEditandoId(conta.id);
        setNome(conta.nome);
        setValor(formatarMoeda(conta.valor).replace("R$ ", ""));
        setDia(String(conta.dia));
        setCategoria(conta.categoria);
        rolagem.current?.scrollTo({ y: 0, animated: true });
    }

    async function salvar() {
        const validacao = validarConta(nome, valor, dia, categoria);

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        setSalvando(true);

        try {
            if (editandoId === null) {
                const criada = await criarConta(validacao.valor);
                setContas((atual) => ordenar([...atual, criada]));
                mostrar(`${criada.nome} vai aparecer no calendário todo dia ${criada.dia}.`);
            } else {
                const alterada = await atualizarConta(editandoId, validacao.valor);
                setContas((atual) => ordenar(atual.map((c) => (c.id === alterada.id ? alterada : c))));
                mostrar("Conta alterada.");
            }

            limpar();
        } catch (problema) {
            alertar("Não foi possível salvar", descreverErro(problema));
        } finally {
            setSalvando(false);
        }
    }

    function confirmarExclusao(conta: ContaFixa) {
        alertar("Excluir conta", `Excluir "${conta.nome}"? Ela some do calendário.`, [
            { text: "Cancelar", style: "cancel" },
            {
                text: "Excluir",
                style: "destructive",
                onPress: async () => {
                    try {
                        await removerConta(conta.id);
                        setContas((atual) => atual.filter((c) => c.id !== conta.id));

                        if (editandoId === conta.id) {
                            limpar();
                        }

                        mostrar("Conta excluída.");
                    } catch (problema) {
                        alertar("Não foi possível excluir", descreverErro(problema));
                    }
                },
            },
        ]);
    }

    const opcoes = categorias.filter((c) => !FORA_DAS_CONTAS.includes(c.nome));

    return (
        <ScrollView ref={rolagem} style={styles.container} contentContainerStyle={styles.conteudo}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}
            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={semConexao ? "Sem conexão com o servidor." : erro}
                    aoTentarNovamente={() => {
                        setCarregando(true);
                        carregar();
                    }}
                />
            )}

            <View style={styles.cartao}>
                <Text style={styles.rotulo}>Contas fixas por mês</Text>
                <Text style={styles.total}>{formatarMoeda(totalDasContas(contas))}</Text>
                <Text style={styles.dica}>Cada conta aparece no calendário no dia do vencimento.</Text>
            </View>

            <View style={styles.cartao}>
                <Text style={styles.titulo}>{editandoId === null ? "Nova conta" : "Alterar conta"}</Text>

                <Text style={styles.rotulo}>Nome</Text>
                <TextInput
                    style={styles.campo}
                    value={nome}
                    onChangeText={setNome}
                    placeholder="Ex.: Aluguel"
                    maxLength={60}
                    accessibilityLabel="Nome da conta"
                />

                <View style={styles.linha}>
                    <View style={styles.metade}>
                        <Text style={styles.rotulo}>Valor (R$)</Text>
                        <TextInput
                            style={styles.campo}
                            value={valor}
                            onChangeText={setValor}
                            placeholder="1.200,00"
                            keyboardType="decimal-pad"
                            accessibilityLabel="Valor da conta"
                        />
                    </View>
                    <View style={styles.metade}>
                        <Text style={styles.rotulo}>Vence no dia</Text>
                        <TextInput
                            style={styles.campo}
                            value={dia}
                            onChangeText={setDia}
                            placeholder="5"
                            keyboardType="number-pad"
                            maxLength={2}
                            accessibilityLabel="Dia do vencimento"
                        />
                    </View>
                </View>

                <Text style={styles.rotulo}>Categoria</Text>
                <View style={styles.chips}>
                    {opcoes.map((opcao) => {
                        const ativa = opcao.nome === categoria;

                        return (
                            <Pressable
                                key={opcao.nome}
                                style={[styles.chip, ativa && styles.chipAtivo]}
                                onPress={() => setCategoria(opcao.nome)}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: ativa }}
                            >
                                <Text style={[styles.chipTexto, ativa && styles.chipTextoAtivo]}>{opcao.nome}</Text>
                            </Pressable>
                        );
                    })}
                </View>

                <View style={styles.linha}>
                    <Pressable
                        style={[styles.botao, salvando && styles.desligado]}
                        onPress={salvar}
                        disabled={salvando}
                        accessibilityRole="button"
                    >
                        <Text style={styles.botaoTexto}>
                            {salvando ? "Salvando..." : editandoId === null ? "Adicionar conta" : "Salvar alteração"}
                        </Text>
                    </Pressable>
                    {editandoId !== null && (
                        <Pressable style={styles.botaoContorno} onPress={limpar} accessibilityRole="button">
                            <Text style={styles.botaoContornoTexto}>Cancelar</Text>
                        </Pressable>
                    )}
                </View>
            </View>

            {carregando ? (
                <Carregando texto="Buscando as contas..." />
            ) : contas.length === 0 ? (
                <Text style={styles.vazio}>Nenhuma conta fixa ainda.</Text>
            ) : (
                contas.map((conta) => (
                    <View
                        key={conta.id}
                        style={[styles.conta, conta.id === destaque && styles.contaDestacada]}
                        onLayout={(evento) => {
                            if (conta.id === destaque) {
                                rolagem.current?.scrollTo({ y: Math.max(0, evento.nativeEvent.layout.y - 16), animated: true });
                            }
                        }}
                    >
                        <View style={styles.diaDaConta}>
                            <Text style={styles.diaDaContaNumero}>{conta.dia}</Text>
                            <Text style={styles.diaDaContaRotulo}>dia</Text>
                        </View>
                        <Pressable
                            style={styles.contaTexto}
                            onPress={() => editar(conta)}
                            accessibilityRole="button"
                            accessibilityLabel={`${conta.nome}, ${formatarMoeda(conta.valor)}, vence dia ${conta.dia}. Toque para alterar.`}
                        >
                            <Text style={styles.contaNome}>{conta.nome}</Text>
                            <Text style={styles.contaDetalhe}>
                                {formatarMoeda(conta.valor)} · {conta.categoria}
                            </Text>
                        </Pressable>
                        <Pressable
                            style={styles.icone}
                            onPress={() => confirmarExclusao(conta)}
                            accessibilityRole="button"
                            accessibilityLabel={`Excluir ${conta.nome}`}
                        >
                            <Ionicons name="trash-outline" size={22} color="#DC2626" />
                        </Pressable>
                    </View>
                ))
            )}
        </ScrollView>
    );
}

function ordenar(contas: ContaFixa[]): ContaFixa[] {
    return [...contas].sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, "pt-BR"));
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    conteudo: {
        padding: 16,
        gap: 12,
    },
    cartao: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: "#E2E8F0",
    },
    titulo: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
        marginBottom: 8,
    },
    rotulo: {
        color: "#475569",
        marginTop: 8,
        marginBottom: 4,
    },
    total: {
        fontSize: 28,
        fontWeight: "bold",
        color: "#0F172A",
    },
    dica: {
        color: "#64748B",
        marginTop: 4,
    },
    campo: {
        minHeight: ALVO_MINIMO,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
        backgroundColor: "#FFFFFF",
    },
    linha: {
        flexDirection: "row",
        gap: 8,
        marginTop: 8,
    },
    metade: {
        flex: 1,
    },
    chips: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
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
    botao: {
        flex: 1,
        minHeight: ALVO_MINIMO,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0F172A",
        borderRadius: 8,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    botaoContorno: {
        minHeight: ALVO_MINIMO,
        paddingHorizontal: 16,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    botaoContornoTexto: {
        color: "#0F172A",
        fontWeight: "600",
    },
    desligado: {
        opacity: 0.6,
    },
    vazio: {
        textAlign: "center",
        color: "#64748B",
        marginTop: 8,
    },
    conta: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        paddingLeft: 12,
    },
    contaDestacada: {
        borderColor: "#B45309",
        borderWidth: 2,
        backgroundColor: "#FFFBEB",
    },
    diaDaConta: {
        width: 44,
        alignItems: "center",
    },
    diaDaContaNumero: {
        fontSize: 20,
        fontWeight: "bold",
        color: "#B45309",
    },
    diaDaContaRotulo: {
        fontSize: 11,
        color: "#64748B",
    },
    contaTexto: {
        flex: 1,
        minHeight: 64,
        justifyContent: "center",
        paddingHorizontal: 12,
    },
    contaNome: {
        fontWeight: "bold",
        color: "#0F172A",
    },
    contaDetalhe: {
        color: "#475569",
        marginTop: 2,
    },
    icone: {
        width: 56,
        minHeight: 64,
        alignItems: "center",
        justifyContent: "center",
        borderLeftWidth: 1,
        borderLeftColor: "#F1F5F9",
    },
});
