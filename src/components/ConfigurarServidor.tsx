import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { URL_PADRAO, normalizarEnderecoDoServidor, urlDaApi } from "../api/config";
import { servidorResponde } from "../api/servidor";
import { salvarServidor } from "../storage/servidor";
import { ativarPush } from "../notifications/push";
import { useMensagem } from "../hooks/useMensagem";
import { alertar } from "./alerta";
import Aviso from "./Aviso";
import { estilosDeAjustes as estilos } from "./estilosDeAjustes";

/**
 * Endereço do backend, trocável sem gerar outro APK. Na apresentação, se o
 * computador ganhar outro IP na rede, basta digitar o novo aqui.
 */
type Props = {
    /** Chamado depois de trocar de servidor (e de registrar o aparelho nele). */
    aoTrocar?: () => void;
};

export default function ConfigurarServidor({ aoTrocar }: Props) {
    const [texto, setTexto] = useState(urlDaApi());
    const [emUso, setEmUso] = useState(urlDaApi());
    const [testando, setTestando] = useState(false);
    const { mensagem, mostrar } = useMensagem(4000);

    async function usar(url: string | null) {
        await salvarServidor(url);
        setEmUso(urlDaApi());
        setTexto(urlDaApi());
        mostrar(`Usando ${urlDaApi()}.`);

        // O servidor novo ainda não conhece este aparelho: registra de novo
        // para o push (em silêncio; só funciona se a permissão já foi dada).
        await ativarPush({ pedirPermissao: false }).catch(() => undefined);
        aoTrocar?.();
    }

    async function testarESalvar() {
        const endereco = normalizarEnderecoDoServidor(texto);

        if (!endereco.ok) {
            alertar("Atenção", endereco.mensagem);
            return;
        }

        setTestando(true);
        const responde = await servidorResponde(endereco.valor);
        setTestando(false);

        if (responde) {
            await usar(endereco.valor);
            return;
        }

        alertar(
            "Servidor não respondeu",
            `Nada respondeu em ${endereco.valor}. Confira se o servidor está rodando e se o celular está na mesma rede do computador.`,
            [
                { text: "Cancelar", style: "cancel" },
                { text: "Salvar mesmo assim", onPress: () => usar(endereco.valor) },
            ]
        );
    }

    return (
        <View style={estilos.secao}>
            {mensagem !== null && <Aviso tipo="sucesso" texto={mensagem} />}

            <Text style={estilos.texto}>Em uso: {emUso}</Text>

            <TextInput
                style={estilos.input}
                value={texto}
                onChangeText={setTexto}
                placeholder="IP do computador, ex.: 192.168.0.10"
                accessibilityLabel="Endereço do servidor"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onSubmitEditing={testarESalvar}
            />

            <Pressable
                style={({ pressed }) => [
                    estilos.botao,
                    pressed && estilos.botaoPressionado,
                    testando && estilos.botaoDesligado,
                ]}
                onPress={testarESalvar}
                disabled={testando}
                accessibilityRole="button"
            >
                <Ionicons name="wifi-outline" size={18} color="#FFFFFF" />
                <Text style={estilos.botaoTexto}>{testando ? "Testando..." : "Testar e usar"}</Text>
            </Pressable>

            {emUso !== URL_PADRAO && (
                <Pressable
                    style={({ pressed }) => [estilos.botao, estilos.botaoClaro, pressed && estilos.botaoPressionado]}
                    onPress={() => usar(null)}
                    accessibilityRole="button"
                >
                    <Text style={[estilos.botaoTexto, estilos.botaoTextoEscuro]}>Voltar ao padrão</Text>
                </Pressable>
            )}

            <Text style={estilos.detalhe}>
                Padrão desta versão: {URL_PADRAO}. Só endereços da rede local podem usar HTTP; fora dela, apenas HTTPS.
            </Text>
        </View>
    );
}
