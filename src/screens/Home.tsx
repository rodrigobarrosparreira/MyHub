import { useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../types/navigation";
import { Resumo } from "../types/resumo";
import { buscarResumo } from "../api/resumo";
import { segurancaDaApi, urlDaApi } from "../api/config";
import { descreverErro, ficouSemConexao } from "../api/http";
import { usePerfil, useLembretes } from "../state";
import Avatar from "../components/Avatar";
import Aviso from "../components/Aviso";
import Carregando from "../components/Carregando";
import { textoDosPendentes } from "../dominio/lembretes";
import { textoDosExercicios } from "../dominio/exercicios";
import { descreverRegistro } from "../dominio/registros";
import { saudacao } from "../dominio/perfil";
import { formatarDataHora } from "../utils/formatacao";
import { descreverUsoDaRenda, formatarMoeda, mesDe } from "../dominio/financas";
import { FontesCarregadas, buscarFontesDoCalendario } from "../api/calendario";
import { dataLocal, descreverDia, montarEventos } from "../dominio/calendario";
import { APARENCIA_DOS_TIPOS } from "../components/aparenciaDosEventos";

/** Quantos eventos de hoje aparecem no cartão; o resto vira "+N no calendário". */
const EVENTOS_NO_CARTAO = 3;

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

export default function Home({ navigation }: Props) {
    // Dois estados globais nesta tela: o perfil (foto e nome, vindos do
    // aparelho) e os lembretes (lista compartilhada com as telas de Lembretes e
    // de Feriados). Nenhum dos dois é carregado aqui.
    const { perfil, removerFoto } = usePerfil();
    const { lembretes, pendentes, proximo, recarregar } = useLembretes();

    const [resumo, setResumo] = useState<Resumo | null>(null);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [semConexao, setSemConexao] = useState(false);

    // Cartão "Hoje": as mesmas fontes do calendário, só do mês atual.
    const [fontesDoMes, setFontesDoMes] = useState<FontesCarregadas | null>(null);

    // O resumo do treino é calculado pelo backend, então não tem cópia local:
    // sem servidor, a tela mostra o erro com a opção de tentar de novo.
    const carregar = useCallback(async (mostrarCarregando = true) => {
        if (mostrarCarregando) {
            setCarregando(true);
        }

        try {
            setResumo(await buscarResumo());
            setErro(null);
            setSemConexao(false);
        } catch (problema) {
            setResumo(null);
            setErro(descreverErro(problema));
            setSemConexao(ficouSemConexao(problema));
        } finally {
            setCarregando(false);
        }
    }, []);

    const carregarHoje = useCallback(async () => {
        const { fontes } = await buscarFontesDoCalendario(mesDe());

        setFontesDoMes(fontes);
    }, []);

    useFocusEffect(
        useCallback(() => {
            carregar();
            carregarHoje();
        }, [carregar, carregarHoje])
    );

    const hoje = dataLocal(new Date());
    const eventosDeHoje = useMemo(
        () => (fontesDoMes === null ? [] : montarEventos({ ...fontesDoMes, lembretes }, mesDe()).get(hoje) ?? []),
        [fontesDoMes, lembretes, hoje]
    );

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.conteudo}
            refreshControl={
                <RefreshControl
                    refreshing={false}
                    onRefresh={() => {
                        carregar(false);
                        carregarHoje();
                        recarregar(false);
                    }}
                />
            }
        >
            <Pressable style={styles.cabecalho} onPress={() => navigation.navigate("Profile")}>
                <Avatar
                    uri={perfil.fotoUri}
                    nome={perfil.nome}
                    tamanho={52}
                    aoFalhar={removerFoto}
                />

                <View style={styles.cabecalhoTexto}>
                    <Text style={styles.titulo}>MyHub</Text>
                    <Text style={styles.subtitulo}>{saudacao(perfil.nome)}</Text>
                </View>

                <Ionicons name="chevron-forward" size={20} color="#64748B" />
            </Pressable>

            {erro !== null && (
                <Aviso
                    tipo={semConexao ? "atencao" : "erro"}
                    texto={erro}
                    aoTentarNovamente={() => carregar()}
                />
            )}

            <View style={styles.cartoes}>
                {/* Atalho do calendário: o que tem hoje, de todas as áreas. */}
                <Pressable
                    style={styles.cartao}
                    onPress={() => navigation.navigate("Calendar")}
                    accessibilityRole="button"
                    accessibilityHint="Abre o calendário"
                >
                    <View style={styles.cartaoTopo}>
                        <Ionicons name="calendar-outline" size={20} color="#0F172A" />
                        <Text style={styles.cartaoTitulo}>Hoje</Text>
                        <Text style={styles.cartaoData}>{descreverDia(hoje)}</Text>
                    </View>

                    {fontesDoMes === null ? (
                        <Text style={styles.detalhe}>Carregando o dia...</Text>
                    ) : eventosDeHoje.length === 0 ? (
                        <Text style={styles.detalhe}>Nada marcado para hoje.</Text>
                    ) : (
                        <View style={styles.eventos}>
                            {eventosDeHoje.slice(0, EVENTOS_NO_CARTAO).map((evento) => {
                                const aparencia = APARENCIA_DOS_TIPOS[evento.tipo];

                                return (
                                    <View key={evento.id} style={styles.evento}>
                                        <Ionicons name={aparencia.icone} size={18} color={aparencia.cor} />
                                        <Text style={[styles.eventoTexto, evento.feito && styles.eventoFeito]} numberOfLines={1}>
                                            {evento.hora === null ? "" : `${evento.hora}  `}
                                            {evento.titulo}
                                            {evento.detalhe === null ? "" : ` · ${evento.detalhe}`}
                                        </Text>
                                    </View>
                                );
                            })}
                            {eventosDeHoje.length > EVENTOS_NO_CARTAO && (
                                <Text style={styles.detalhe}>
                                    +{eventosDeHoje.length - EVENTOS_NO_CARTAO} no calendário
                                </Text>
                            )}
                        </View>
                    )}
                </Pressable>

                {/* Cartão alimentado pelo estado global: criar um lembrete em
                    qualquer tela já aparece aqui, sem nova consulta ao backend. */}
                <Pressable style={styles.cartao} onPress={() => navigation.navigate("Reminders")}>
                    <View style={styles.cartaoTopo}>
                        <Ionicons name="alarm-outline" size={20} color="#0F172A" />
                        <Text style={styles.cartaoTitulo}>Lembretes</Text>
                    </View>

                    <Text style={styles.destaque}>
                        {textoDosPendentes(pendentes)}
                    </Text>

                    <Text style={styles.detalhe}>
                        {proximo === null
                            ? "Nenhum lembrete agendado."
                            : `Próximo: ${proximo.titulo} — ${formatarDataHora(proximo.quando)}`}
                    </Text>
                </Pressable>

                {carregando && <Carregando texto="Falando com o servidor..." />}

                {resumo !== null && (
                    <Pressable style={styles.cartao} onPress={() => navigation.navigate("Gym")}>
                        <View style={styles.cartaoTopo}>
                            <Ionicons name="barbell-outline" size={20} color="#0F172A" />
                            <Text style={styles.cartaoTitulo}>Treino</Text>
                        </View>

                        <Text style={styles.destaque}>
                            {textoDosExercicios(resumo.totalExercicios)}
                        </Text>

                        <Text style={styles.detalhe}>
                            {resumo.ultimoRegistro === null
                                ? "Nenhum treino registrado ainda."
                                : `Último: ${resumo.ultimoRegistro.exercicio} — ${descreverRegistro(resumo.ultimoRegistro)}`}
                        </Text>
                    </Pressable>
                )}

                {resumo !== null && (
                    <Pressable style={styles.cartao} onPress={() => navigation.navigate("Finances")}>
                        <View style={styles.cartaoTopo}>
                            <Ionicons name="wallet-outline" size={20} color="#0F172A" />
                            <Text style={styles.cartaoTitulo}>Finanças do mês</Text>
                        </View>

                        <Text style={styles.destaque}>{formatarMoeda(resumo.financas.gastosDoMes)} gastos</Text>

                        <Text style={styles.detalhe}>
                            {descreverUsoDaRenda(
                                resumo.financas.rendaMensal > 0
                                    ? resumo.financas.gastosDoMes / resumo.financas.rendaMensal
                                    : null
                            )}
                        </Text>
                    </Pressable>
                )}
            </View>

            <Text style={styles.rodape}>
                Servidor: {urlDaApi()}
                {segurancaDaApi().segura ? " · HTTPS" : " · rede local (HTTP)"}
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
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 20,
    },
    cabecalhoTexto: {
        flex: 1,
    },
    titulo: {
        fontSize: 26,
        fontWeight: "bold",
        color: "#0F172A",
    },
    subtitulo: {
        color: "#64748B",
    },
    cartoes: {
        gap: 12,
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
        fontSize: 16,
        fontWeight: "bold",
        color: "#0F172A",
    },
    cartaoData: {
        flex: 1,
        textAlign: "right",
        color: "#64748B",
        fontSize: 13,
    },
    eventos: {
        marginTop: 12,
        gap: 8,
    },
    evento: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    eventoTexto: {
        flex: 1,
        color: "#0F172A",
    },
    eventoFeito: {
        color: "#64748B",
    },
    destaque: {
        fontSize: 22,
        fontWeight: "bold",
        color: "#0F172A",
        marginTop: 12,
    },
    detalhe: {
        color: "#64748B",
        marginTop: 4,
    },
    rodape: {
        marginTop: 24,
        fontSize: 11,
        color: "#94A3B8",
        textAlign: "center",
    },
});
