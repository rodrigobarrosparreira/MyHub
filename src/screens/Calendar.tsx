import { useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { vibrar } from "../device/vibracao";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { FontesCarregadas, buscarFontesDoCalendario } from "../api/calendario";
import { useLembretes } from "../state";
import Aviso from "../components/Aviso";
import { APARENCIA_DOS_TIPOS } from "../components/aparenciaDosEventos";
import {
    Destino,
    Evento,
    FONTES_VAZIAS,
    ORDEM_DOS_TIPOS,
    TipoDeEvento,
    dataLocal,
    descreverDia,
    montarEventos,
    semanasDoMes,
    tiposDoDia,
} from "../dominio/calendario";
import { mesDe, nomeDoMes, somarMeses } from "../dominio/financas";

// Calendário: junta feriados (BrasilAPI), lembretes, treinos planejados e
// feitos, dia do pagamento, contas fixas e os gastos de cada dia (extrato e
// fatura). Tocar num evento leva para a tela onde ele mora.

type Props = NativeStackScreenProps<RootStackParamList, "Calendar">;

const ALVO_MINIMO = 48;
const DIAS_DA_SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];


export default function Calendar({ navigation }: Props) {
    const hoje = dataLocal(new Date());
    const [mes, setMes] = useState(() => mesDe());
    const [selecionado, setSelecionado] = useState(hoje);
    const [escondidos, setEscondidos] = useState<TipoDeEvento[]>([]);

    const [fontes, setFontes] = useState<FontesCarregadas>(FONTES_VAZIAS);
    const [falhas, setFalhas] = useState<string[]>([]);
    const [carregando, setCarregando] = useState(true);

    const { lembretes, recarregar } = useLembretes();

    const carregar = useCallback(async (mesBuscado: string, aindaValida: () => boolean) => {
        const resultado = await buscarFontesDoCalendario(mesBuscado);

        if (!aindaValida()) {
            return;
        }

        setFontes(resultado.fontes);
        setFalhas(resultado.falhas);
        setCarregando(false);
    }, []);

    // Recarrega ao voltar para a tela: um treino pode ter ganhado dias, uma
    // conta pode ter sido criada etc.
    useFocusEffect(
        useCallback(() => {
            let ativa = true;

            carregar(mes, () => ativa);
            recarregar(false);

            return () => {
                ativa = false;
            };
        }, [carregar, mes, recarregar])
    );

    const eventos = useMemo(
        () => montarEventos({ ...fontes, lembretes }, mes),
        [fontes, lembretes, mes]
    );

    const visiveis = useCallback(
        (data: string): Evento[] => (eventos.get(data) ?? []).filter((e) => !escondidos.includes(e.tipo)),
        [eventos, escondidos]
    );

    function irParaMes(novoMes: string, dia?: string) {
        if (novoMes !== mes) {
            setCarregando(true);
            setMes(novoMes);
        }

        setSelecionado(dia ?? (novoMes === mesDe() ? hoje : `${novoMes}-01`));
    }

    function tocarDia(data: string) {
        vibrar("selecao");
        const mesDoDia = data.slice(0, 7);

        if (mesDoDia === mes) {
            setSelecionado(data);
        } else {
            irParaMes(mesDoDia, data);
        }
    }

    function alternarTipo(tipo: TipoDeEvento) {
        vibrar("selecao");
        setEscondidos((atual) => (atual.includes(tipo) ? atual.filter((t) => t !== tipo) : [...atual, tipo]));
    }

    function abrir(destino: Destino) {
        switch (destino.tela) {
            case "Holidays":
                navigation.navigate("Holidays", destino.params);
                break;
            case "Reminders":
                navigation.navigate("Reminders", destino.params);
                break;
            case "Exercise":
                navigation.navigate("Exercise", destino.params);
                break;
            case "Finances":
                navigation.navigate("Finances", destino.params);
                break;
            case "Bills":
                navigation.navigate("Bills", destino.params);
                break;
        }
    }

    const doDia = visiveis(selecionado);

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.conteudo}>
            <View style={styles.cabecalho}>
                <Pressable
                    style={styles.seta}
                    onPress={() => irParaMes(somarMeses(mes, -1))}
                    accessibilityRole="button"
                    accessibilityLabel="Mês anterior"
                >
                    <Ionicons name="chevron-back" size={24} color="#0F172A" />
                </Pressable>
                <Text style={styles.mes} accessibilityRole="header">
                    {nomeDoMes(mes)}
                </Text>
                <Pressable
                    style={styles.seta}
                    onPress={() => irParaMes(somarMeses(mes, 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Próximo mês"
                >
                    <Ionicons name="chevron-forward" size={24} color="#0F172A" />
                </Pressable>
                <Pressable
                    style={styles.botaoHoje}
                    onPress={() => irParaMes(mesDe(), hoje)}
                    accessibilityRole="button"
                    accessibilityLabel="Ir para hoje"
                >
                    <Text style={styles.botaoHojeTexto}>Hoje</Text>
                </Pressable>
            </View>

            {falhas.length > 0 && (
                <Aviso
                    tipo="atencao"
                    texto={`Não foi possível carregar: ${falhas.join(", ")}. O resto está na tela.`}
                    aoTentarNovamente={() => carregar(mes, () => true)}
                />
            )}

            {/* Legenda que também filtra: tocar esconde ou mostra o tipo. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.legenda}>
                {ORDEM_DOS_TIPOS.map((tipo) => {
                    const aparencia = APARENCIA_DOS_TIPOS[tipo];
                    const ligado = !escondidos.includes(tipo);

                    return (
                        <Pressable
                            key={tipo}
                            style={[styles.filtro, !ligado && styles.filtroDesligado]}
                            onPress={() => alternarTipo(tipo)}
                            accessibilityRole="switch"
                            accessibilityState={{ checked: ligado }}
                            accessibilityLabel={`Mostrar ${aparencia.rotulo.toLowerCase()}`}
                        >
                            <View style={[styles.ponto, { backgroundColor: ligado ? aparencia.cor : "#CBD5E1" }]} />
                            <Text style={[styles.filtroTexto, !ligado && styles.filtroTextoDesligado]}>
                                {aparencia.rotulo}
                            </Text>
                        </Pressable>
                    );
                })}
            </ScrollView>

            <View style={styles.grade}>
                <View style={styles.semana}>
                    {DIAS_DA_SEMANA.map((letra, i) => (
                        <Text key={i} style={styles.diaDaSemana}>
                            {letra}
                        </Text>
                    ))}
                </View>

                {semanasDoMes(mes).map((semana) => (
                    <View key={semana[0].data} style={styles.semana}>
                        {semana.map(({ data, doMes }) => {
                            const tipos = doMes ? tiposDoDia(visiveis(data)) : [];
                            const escolhido = data === selecionado;
                            const ehHoje = data === hoje;
                            const quantidade = doMes ? visiveis(data).length : 0;

                            return (
                                <Pressable
                                    key={data}
                                    style={styles.celula}
                                    onPress={() => tocarDia(data)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: escolhido }}
                                    accessibilityLabel={`${descreverDia(data)}${
                                        quantidade === 0 ? "" : quantidade === 1 ? ", 1 evento" : `, ${quantidade} eventos`
                                    }`}
                                >
                                    <View
                                        style={[
                                            styles.numero,
                                            ehHoje && styles.numeroHoje,
                                            escolhido && styles.numeroEscolhido,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.numeroTexto,
                                                !doMes && styles.numeroForaDoMes,
                                                ehHoje && styles.numeroTextoHoje,
                                                escolhido && styles.numeroTextoEscolhido,
                                            ]}
                                        >
                                            {Number(data.slice(8))}
                                        </Text>
                                    </View>
                                    <View style={styles.pontos}>
                                        {tipos.slice(0, 4).map((tipo) => (
                                            <View
                                                key={tipo}
                                                style={[styles.ponto, { backgroundColor: APARENCIA_DOS_TIPOS[tipo].cor }]}
                                            />
                                        ))}
                                    </View>
                                </Pressable>
                            );
                        })}
                    </View>
                ))}
            </View>

            <Text style={styles.tituloDoDia}>
                {selecionado === hoje ? "Hoje, " : ""}
                {descreverDia(selecionado)}
            </Text>

            {carregando ? (
                <Text style={styles.vazio}>Carregando o mês...</Text>
            ) : doDia.length === 0 ? (
                <Text style={styles.vazio}>Nada neste dia.</Text>
            ) : (
                doDia.map((evento) => {
                    const aparencia = APARENCIA_DOS_TIPOS[evento.tipo];

                    return (
                        <Pressable
                            key={evento.id}
                            style={styles.evento}
                            onPress={() => abrir(evento.destino)}
                            accessibilityRole="button"
                            accessibilityLabel={[
                                aparencia.rotulo.replace(/s$/, ""),
                                evento.hora,
                                evento.titulo,
                                evento.detalhe,
                                evento.feito ? "feito" : null,
                            ]
                                .filter((parte) => parte !== null)
                                .join(", ")}
                            accessibilityHint="Abre onde esta informação está"
                        >
                            <View style={[styles.faixa, { backgroundColor: aparencia.cor }]} />
                            <Ionicons name={aparencia.icone} size={22} color={aparencia.cor} />
                            <View style={styles.eventoTexto}>
                                <Text style={[styles.eventoTitulo, evento.feito && styles.eventoFeito]}>
                                    {evento.hora === null ? "" : `${evento.hora}  `}
                                    {evento.titulo}
                                </Text>
                                {evento.detalhe !== null && <Text style={styles.eventoDetalhe}>{evento.detalhe}</Text>}
                            </View>
                            {evento.feito && <Ionicons name="checkmark-circle" size={20} color="#15803D" />}
                            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                        </Pressable>
                    );
                })
            )}

            <View style={styles.atalhos}>
                <Pressable style={styles.atalho} onPress={() => navigation.navigate("Bills")} accessibilityRole="button">
                    <Ionicons name="receipt-outline" size={20} color="#0F172A" />
                    <Text style={styles.atalhoTexto}>Contas fixas</Text>
                </Pressable>
                <Pressable style={styles.atalho} onPress={() => navigation.navigate("Gym")} accessibilityRole="button">
                    <Ionicons name="barbell-outline" size={20} color="#0F172A" />
                    <Text style={styles.atalhoTexto}>Dias de treino</Text>
                </Pressable>
            </View>
            <Text style={styles.dica}>
                O dia do pagamento vem da renda em Finanças. Os treinos aparecem nos dias da semana escolhidos em cada
                exercício.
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
        paddingBottom: 120,
        gap: 12,
    },
    cabecalho: {
        flexDirection: "row",
        alignItems: "center",
    },
    seta: {
        width: ALVO_MINIMO,
        height: ALVO_MINIMO,
        alignItems: "center",
        justifyContent: "center",
    },
    mes: {
        flex: 1,
        textAlign: "center",
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
    },
    botaoHoje: {
        minHeight: ALVO_MINIMO,
        justifyContent: "center",
        paddingHorizontal: 14,
        marginLeft: 4,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    botaoHojeTexto: {
        color: "#0F172A",
        fontWeight: "600",
    },
    legenda: {
        gap: 8,
    },
    filtro: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: ALVO_MINIMO,
        paddingHorizontal: 12,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        backgroundColor: "#FFFFFF",
    },
    filtroDesligado: {
        backgroundColor: "#F1F5F9",
    },
    filtroTexto: {
        color: "#0F172A",
    },
    filtroTextoDesligado: {
        color: "#94A3B8",
        textDecorationLine: "line-through",
    },
    grade: {
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        paddingVertical: 8,
    },
    semana: {
        flexDirection: "row",
    },
    diaDaSemana: {
        flex: 1,
        textAlign: "center",
        color: "#64748B",
        fontSize: 12,
        fontWeight: "600",
        paddingBottom: 4,
    },
    celula: {
        flex: 1,
        minHeight: 52,
        alignItems: "center",
        paddingTop: 2,
    },
    // A borda existe sempre (transparente): no Android, um círculo que ganha
    // fundo depois de desenhado pode perder o arredondamento.
    numero: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: "transparent",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
    },
    numeroHoje: {
        borderColor: "#2563EB",
    },
    numeroEscolhido: {
        backgroundColor: "#0F172A",
        borderColor: "#0F172A",
        borderRadius: 16,
    },
    numeroTexto: {
        color: "#0F172A",
    },
    numeroForaDoMes: {
        color: "#CBD5E1",
    },
    numeroTextoHoje: {
        color: "#2563EB",
        fontWeight: "bold",
    },
    numeroTextoEscolhido: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    pontos: {
        flexDirection: "row",
        gap: 2,
        marginTop: 3,
        height: 6,
    },
    ponto: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    tituloDoDia: {
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 4,
    },
    vazio: {
        color: "#64748B",
    },
    evento: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 60,
        paddingRight: 12,
        backgroundColor: "#FFFFFF",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        overflow: "hidden",
    },
    faixa: {
        width: 4,
        alignSelf: "stretch",
    },
    eventoTexto: {
        flex: 1,
        paddingVertical: 10,
    },
    eventoTitulo: {
        color: "#0F172A",
        fontWeight: "600",
    },
    eventoFeito: {
        color: "#64748B",
    },
    eventoDetalhe: {
        color: "#475569",
        fontSize: 13,
        marginTop: 2,
    },
    atalhos: {
        flexDirection: "row",
        gap: 8,
        marginTop: 8,
    },
    atalho: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: ALVO_MINIMO,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    atalhoTexto: {
        color: "#0F172A",
        fontWeight: "600",
    },
    dica: {
        color: "#64748B",
        fontSize: 12,
    },
});
