import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EstadoDoPushNoServidor, enviarAvisosDeHoje, enviarNotificacaoDeTeste, estadoDoPush } from "../api/notificacoes";
import { descreverErro } from "../api/http";
import { ativarPush, motivoDePushIndisponivel } from "../notifications/push";
import { useMensagem } from "../hooks/useMensagem";
import { alertar } from "./alerta";
import Aviso from "./Aviso";
import { estilosDeAjustes as estilos } from "./estilosDeAjustes";

type Acao = "ativar" | "teste" | "avisos";

/** Descreve o estado do push no servidor para a pessoa. */
export function descreverEstadoDoPush(estado: EstadoDoPushNoServidor | null): string {
    if (estado === null) {
        return "Consultando o servidor...";
    }

    if (!estado.configurado) {
        return "O servidor está sem o Firebase configurado: o push está desligado lá.";
    }

    return estado.dispositivos === 1
        ? "Push ligado no servidor · 1 aparelho registrado."
        : `Push ligado no servidor · ${estado.dispositivos} aparelhos registrados.`;
}

/**
 * Notificações push: ativar neste aparelho e, para demonstrar, pedir ao
 * servidor um envio de teste ou os avisos de hoje (contas que vencem,
 * pagamento, treino).
 */
export default function ConfigurarNotificacoes() {
    const indisponivel = motivoDePushIndisponivel();
    const [estado, setEstado] = useState<EstadoDoPushNoServidor | null>(null);
    const [erroDoServidor, setErroDoServidor] = useState<string | null>(null);
    const [ocupado, setOcupado] = useState<Acao | null>(null);
    const { mensagem, mostrar } = useMensagem(4000);

    const consultar = useCallback(async () => {
        try {
            setEstado(await estadoDoPush());
            setErroDoServidor(null);
        } catch (problema) {
            setErroDoServidor(descreverErro(problema));
        }
    }, []);

    // Consulta ao abrir a tela (e ao voltar para ela).
    useFocusEffect(
        useCallback(() => {
            if (indisponivel === null) {
                consultar();
            }
        }, [consultar, indisponivel])
    );

    async function executar(acao: Acao) {
        setOcupado(acao);

        try {
            if (acao === "ativar") {
                const resultado = await ativarPush();

                if (!resultado.ok) {
                    alertar("Notificações", resultado.mensagem);
                    return;
                }

                mostrar("Notificações ativadas neste aparelho.");
                await consultar();
                return;
            }

            if (acao === "teste") {
                await enviarNotificacaoDeTeste();
                mostrar("Enviada. Ela chega em alguns segundos.");
                return;
            }

            const { avisos } = await enviarAvisosDeHoje();
            mostrar(avisos === 0 ? "Nada para avisar hoje." : `${avisos} aviso(s) de hoje enviado(s).`);
        } catch (problema) {
            alertar("Não foi possível enviar", descreverErro(problema));
        } finally {
            setOcupado(null);
        }
    }

    if (indisponivel !== null) {
        return (
            <View style={estilos.secao}>
                <Aviso tipo="atencao" texto={indisponivel} />
            </View>
        );
    }

    const pronto = estado !== null && estado.configurado && estado.dispositivos > 0;

    return (
        <View style={estilos.secao}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}
            {erroDoServidor !== null && (
                <Aviso tipo="atencao" texto={erroDoServidor} aoTentarNovamente={consultar} />
            )}

            <Text style={estilos.texto}>{erroDoServidor === null ? descreverEstadoDoPush(estado) : "Servidor fora do ar."}</Text>

            <Pressable
                style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, ocupado !== null && estilos.botaoDesligado]}
                onPress={() => executar("ativar")}
                disabled={ocupado !== null}
                accessibilityRole="button"
            >
                <Ionicons name="notifications-outline" size={18} color="#FFFFFF" />
                <Text style={estilos.botaoTexto}>{ocupado === "ativar" ? "Ativando..." : "Ativar notificações"}</Text>
            </Pressable>

            <Pressable
                style={({ pressed }) => [
                    estilos.botao,
                    estilos.botaoClaro,
                    pressed && estilos.botaoPressionado,
                    (!pronto || ocupado !== null) && estilos.botaoDesligado,
                ]}
                onPress={() => executar("teste")}
                disabled={!pronto || ocupado !== null}
                accessibilityRole="button"
            >
                <Text style={[estilos.botaoTexto, estilos.botaoTextoEscuro]}>
                    {ocupado === "teste" ? "Enviando..." : "Enviar notificação de teste"}
                </Text>
            </Pressable>

            <Pressable
                style={({ pressed }) => [
                    estilos.botao,
                    estilos.botaoClaro,
                    pressed && estilos.botaoPressionado,
                    (!pronto || ocupado !== null) && estilos.botaoDesligado,
                ]}
                onPress={() => executar("avisos")}
                disabled={!pronto || ocupado !== null}
                accessibilityRole="button"
            >
                <Text style={[estilos.botaoTexto, estilos.botaoTextoEscuro]}>
                    {ocupado === "avisos" ? "Enviando..." : "Enviar avisos de hoje"}
                </Text>
            </Pressable>

            <Text style={estilos.detalhe}>
                Todo dia, a partir das 8h, o servidor avisa as contas que vencem hoje ou amanhã, o dia do pagamento e
                o treino do dia — mesmo com o app fechado.
            </Text>
        </View>
    );
}
