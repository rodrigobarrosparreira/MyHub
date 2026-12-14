import { useState } from "react";
import { View, Text, TextInput, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { alertar } from "./alerta";
import { Ionicons } from "@expo/vector-icons";
import { Categoria } from "../types/financas";
import { TAMANHO_MAXIMO_DO_NOME_DA_CATEGORIA, validarNomeDaCategoria } from "../dominio/financas";

type Props = {
    visivel: boolean;
    categorias: Categoria[];
    aoFechar: () => void;
    /** Cria a categoria no servidor. Devolve true se deu certo (o campo é limpo). */
    aoCriar: (nome: string) => Promise<boolean>;
    /** Pede a exclusão (quem chama confirma com o usuário). */
    aoExcluir: (categoria: Categoria) => void;
};

const ALVO_MINIMO = 48;

/**
 * Folha que sobe da parte de baixo da tela para criar e excluir categorias.
 *
 * As categorias fixas (usadas pelo próprio app) aparecem com cadeado e sem o
 * botão de excluir, para a pessoa entender por que não somem.
 */
export default function GerenciarCategorias({ visivel, categorias, aoFechar, aoCriar, aoExcluir }: Props) {
    const [nome, setNome] = useState("");
    const [criando, setCriando] = useState(false);

    async function criar() {
        const validacao = validarNomeDaCategoria(
            nome,
            categorias.map((c) => c.nome)
        );

        if (!validacao.ok) {
            alertar("Atenção", validacao.mensagem);
            return;
        }

        setCriando(true);

        try {
            if (await aoCriar(validacao.valor)) {
                setNome("");
            }
        } finally {
            setCriando(false);
        }
    }

    return (
        <Modal visible={visivel} transparent animationType="slide" onRequestClose={aoFechar}>
            <View style={styles.fundo}>
                <View style={styles.folha}>
                    <Text style={styles.titulo}>Categorias</Text>

                    <View style={styles.form}>
                        <TextInput
                            style={styles.input}
                            placeholder="Nova categoria (ex.: Pets)"
                            value={nome}
                            onChangeText={setNome}
                            maxLength={TAMANHO_MAXIMO_DO_NOME_DA_CATEGORIA}
                            onSubmitEditing={criar}
                            returnKeyType="done"
                        />
                        <Pressable
                            style={[styles.botaoCriar, criando && styles.desligado]}
                            onPress={criar}
                            disabled={criando}
                            accessibilityRole="button"
                        >
                            <Text style={styles.botaoTexto}>Criar</Text>
                        </Pressable>
                    </View>

                    <ScrollView style={styles.lista}>
                        {categorias.map((categoria) => (
                            <View key={categoria.nome} style={styles.linha}>
                                <Text style={styles.nome}>{categoria.nome}</Text>

                                {categoria.fixa ? (
                                    <View style={styles.fixa} accessibilityLabel={`${categoria.nome} não pode ser excluída`}>
                                        <Ionicons name="lock-closed-outline" size={16} color="#94A3B8" />
                                        <Text style={styles.fixaTexto}>fixa</Text>
                                    </View>
                                ) : (
                                    <Pressable
                                        style={styles.excluir}
                                        onPress={() => aoExcluir(categoria)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Excluir ${categoria.nome}`}
                                    >
                                        <Ionicons name="trash-outline" size={20} color="#DC2626" />
                                    </Pressable>
                                )}
                            </View>
                        ))}
                    </ScrollView>

                    <Text style={styles.dica}>
                        Ao excluir uma categoria, as transações dela vão para &quot;Outros&quot;.
                    </Text>

                    <Pressable style={styles.botaoFechar} onPress={aoFechar} accessibilityRole="button">
                        <Text style={styles.botaoTexto}>Fechar</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    fundo: {
        flex: 1,
        justifyContent: "flex-end",
        backgroundColor: "rgba(15, 23, 42, 0.4)",
    },
    folha: {
        maxHeight: "85%",
        backgroundColor: "#FFFFFF",
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        padding: 20,
        paddingBottom: 32,
    },
    titulo: {
        fontSize: 18,
        fontWeight: "bold",
        color: "#0F172A",
    },
    form: {
        flexDirection: "row",
        gap: 8,
        marginTop: 12,
        marginBottom: 8,
    },
    input: {
        flex: 1,
        minHeight: ALVO_MINIMO,
        borderWidth: 1,
        borderColor: "#CBD5E1",
        borderRadius: 8,
        paddingHorizontal: 12,
    },
    botaoCriar: {
        minHeight: ALVO_MINIMO,
        paddingHorizontal: 18,
        borderRadius: 8,
        backgroundColor: "#2563EB",
        justifyContent: "center",
    },
    desligado: {
        opacity: 0.6,
    },
    botaoTexto: {
        color: "#FFFFFF",
        fontWeight: "bold",
    },
    lista: {
        flexGrow: 0,
    },
    linha: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: ALVO_MINIMO + 4,
        borderBottomWidth: 1,
        borderBottomColor: "#F1F5F9",
    },
    nome: {
        flex: 1,
        color: "#0F172A",
        fontSize: 15,
    },
    fixa: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 12,
    },
    fixaTexto: {
        color: "#94A3B8",
        fontSize: 12,
    },
    excluir: {
        width: ALVO_MINIMO,
        height: ALVO_MINIMO,
        alignItems: "center",
        justifyContent: "center",
    },
    dica: {
        color: "#64748B",
        fontSize: 12,
        marginTop: 12,
    },
    botaoFechar: {
        minHeight: ALVO_MINIMO,
        marginTop: 16,
        borderRadius: 8,
        backgroundColor: "#0F172A",
        alignItems: "center",
        justifyContent: "center",
    },
});
