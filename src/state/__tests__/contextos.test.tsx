// Testes de integração do estado global: os providers reais, com API,
// notificações e câmera substituídas por dublês (mocks).

import { Text, Pressable } from "react-native";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { EstadoGlobal, useLembretes, usePerfil } from "..";
import { LembretesProvider } from "../LembretesContext";
import { PerfilProvider } from "../PerfilContext";
import * as api from "../../api/lembretes";
import { ErroDeApi } from "../../api/http";
import * as notificacoes from "../../notifications/lembretes";
import * as fotos from "../../device/fotos";
import { Lembrete } from "../../types/lembrete";

jest.mock("../../api/lembretes");
jest.mock("../../notifications/lembretes");
jest.mock("../../device/fotos");

const apiMock = jest.mocked(api);
const notificacoesMock = jest.mocked(notificacoes);
const fotosMock = jest.mocked(fotos);

const amanha = new Date(Date.now() + 86400000).toISOString();

function lembrete(id: string, extra: Partial<Lembrete> = {}): Lembrete {
    return { id, titulo: `Lembrete ${id}`, texto: "", quando: amanha, concluido: false, notificacaoId: `n${id}`, ...extra };
}

/** Monta os dois hooks dentro do <EstadoGlobal> real. */
async function montarEstado() {
    const { result } = await renderHook(() => ({ lembretes: useLembretes(), perfil: usePerfil() }), {
        wrapper: EstadoGlobal,
    });

    return result;
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    fotosMock.fotoAindaExiste.mockReturnValue(true);
    fotosMock.apagarFotoGuardada.mockResolvedValue();
    notificacoesMock.agendarNotificacao.mockResolvedValue("nova-notificacao");
    notificacoesMock.cancelarNotificacao.mockResolvedValue();
});

describe("LembretesProvider", () => {
    test("carrega do servidor e grava o cache no aparelho", async () => {
        apiMock.listarLembretes.mockResolvedValue([lembrete("1"), lembrete("2", { concluido: true })]);

        const estado = await montarEstado();

        await waitFor(() => expect(estado.current.lembretes.carregando).toBe(false));
        expect(estado.current.lembretes.pendentes).toBe(1);
        expect(estado.current.lembretes.proximo?.id).toBe("1");
        await waitFor(async () => {
            expect(JSON.parse((await AsyncStorage.getItem("lembretes")) ?? "[]")).toHaveLength(2);
        });
    });

    test("sem servidor, usa o cache e marca o erro", async () => {
        await AsyncStorage.setItem("lembretes", JSON.stringify([lembrete("cache")]));
        apiMock.listarLembretes.mockRejectedValue(new ErroDeApi("Sem conexão", null, true));

        const estado = await montarEstado();

        await waitFor(() => expect(estado.current.lembretes.erro).toBe("Sem conexão"));
        expect(estado.current.lembretes.semConexao).toBe(true);
        expect(estado.current.lembretes.lembretes[0].id).toBe("cache");
    });

    test("adicionar agenda a notificação e grava no servidor", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);
        apiMock.criarLembrete.mockImplementation(async (dados) => lembrete("novo", { ...dados }));
        const estado = await montarEstado();
        await waitFor(() => expect(estado.current.lembretes.carregando).toBe(false));

        const quando = new Date(Date.now() + 3600000);
        await act(async () => {
            await estado.current.lembretes.adicionar({ titulo: "Água", texto: "", quando });
        });

        expect(notificacoesMock.agendarNotificacao).toHaveBeenCalledWith("Água", "", quando);
        expect(apiMock.criarLembrete).toHaveBeenCalledWith({
            titulo: "Água",
            texto: "",
            quando: quando.toISOString(),
            notificacaoId: "nova-notificacao",
        });
        expect(estado.current.lembretes.pendentes).toBe(1);
    });

    test("se o servidor recusar, a notificação agendada é cancelada", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);
        apiMock.criarLembrete.mockRejectedValue(new ErroDeApi("Recusado", 400, false));
        const estado = await montarEstado();
        await waitFor(() => expect(estado.current.lembretes.carregando).toBe(false));

        await act(async () => {
            await expect(
                estado.current.lembretes.adicionar({ titulo: "X", texto: "", quando: new Date(Date.now() + 3600000) })
            ).rejects.toThrow("Recusado");
        });

        expect(notificacoesMock.cancelarNotificacao).toHaveBeenCalledWith("nova-notificacao");
    });

    test("sem notificação agendada, a falha não tenta cancelar nada", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);
        apiMock.criarLembrete.mockRejectedValue(new ErroDeApi("Recusado", 400, false));
        notificacoesMock.agendarNotificacao.mockResolvedValue(null);
        const estado = await montarEstado();
        await waitFor(() => expect(estado.current.lembretes.carregando).toBe(false));

        await act(async () => {
            await expect(
                estado.current.lembretes.adicionar({ titulo: "X", texto: "", quando: new Date(Date.now() + 3600000) })
            ).rejects.toThrow();
        });

        expect(notificacoesMock.cancelarNotificacao).not.toHaveBeenCalled();
    });

    test("concluir cancela a notificação; reabrir não; apagar remove", async () => {
        const original = lembrete("1");
        apiMock.listarLembretes.mockResolvedValue([original]);
        apiMock.atualizarLembrete.mockImplementation(async (_id, dados) => ({ ...original, ...dados }) as Lembrete);
        apiMock.removerLembrete.mockResolvedValue();
        const estado = await montarEstado();
        await waitFor(() => expect(estado.current.lembretes.pendentes).toBe(1));

        await act(async () => {
            await expect(estado.current.lembretes.alternarConcluido(original)).resolves.toBe(true);
        });
        expect(notificacoesMock.cancelarNotificacao).toHaveBeenCalledWith("n1");
        expect(estado.current.lembretes.pendentes).toBe(0);

        notificacoesMock.cancelarNotificacao.mockClear();
        await act(async () => {
            await expect(
                estado.current.lembretes.alternarConcluido({ ...original, concluido: true })
            ).resolves.toBe(false);
        });
        expect(notificacoesMock.cancelarNotificacao).not.toHaveBeenCalled();

        await act(async () => {
            await estado.current.lembretes.apagar(original);
        });
        expect(apiMock.removerLembrete).toHaveBeenCalledWith("1");
        expect(estado.current.lembretes.lembretes).toEqual([]);
    });
});

describe("PerfilProvider", () => {
    test("carrega o perfil salvo e descarta foto que não existe mais", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);
        await AsyncStorage.setItem("perfil", JSON.stringify({ nome: "Ana", fotoUri: "file:///sumiu.jpg" }));
        fotosMock.fotoAindaExiste.mockReturnValue(false);

        const estado = await montarEstado();

        await waitFor(() => expect(estado.current.perfil.carregado).toBe(true));
        expect(estado.current.perfil.perfil).toEqual({ nome: "Ana", fotoUri: null });
    });

    test("definirNome, trocarFoto (apagando a antiga) e removerFoto", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);
        await AsyncStorage.setItem("perfil", JSON.stringify({ nome: "", fotoUri: "file:///docs/perfil/velha.jpg" }));
        const estado = await montarEstado();
        await waitFor(() => expect(estado.current.perfil.carregado).toBe(true));

        await act(async () => estado.current.perfil.definirNome("  Bia  "));
        expect(estado.current.perfil.perfil.nome).toBe("Bia");

        fotosMock.escolherFoto.mockResolvedValue({ situacao: "ok", uri: "file:///docs/perfil/nova.jpg", guardadaNoApp: true });
        await act(async () => {
            await estado.current.perfil.trocarFoto("camera");
        });
        expect(estado.current.perfil.perfil.fotoUri).toBe("file:///docs/perfil/nova.jpg");
        expect(fotosMock.apagarFotoGuardada).toHaveBeenCalledWith("file:///docs/perfil/velha.jpg");

        fotosMock.escolherFoto.mockResolvedValue({ situacao: "cancelado" });
        await act(async () => {
            await expect(estado.current.perfil.trocarFoto("galeria")).resolves.toEqual({ situacao: "cancelado" });
        });
        expect(estado.current.perfil.perfil.fotoUri).toBe("file:///docs/perfil/nova.jpg");

        await act(async () => estado.current.perfil.removerFoto());
        expect(estado.current.perfil.perfil.fotoUri).toBeNull();
        await waitFor(async () => {
            expect(JSON.parse((await AsyncStorage.getItem("perfil")) ?? "{}")).toEqual({ nome: "Bia", fotoUri: null });
        });
    });
});

describe("uso dos hooks", () => {
    test("fora do provider dá erro explicativo", async () => {
        const erroDoConsole = jest.spyOn(console, "error").mockImplementation(() => {});

        await expect(renderHook(() => useLembretes())).rejects.toThrow(
            "useLembretes precisa estar dentro de <LembretesProvider>."
        );
        await expect(renderHook(() => usePerfil())).rejects.toThrow("usePerfil precisa estar dentro de <PerfilProvider>.");

        erroDoConsole.mockRestore();
    });

    test("providers isolados funcionam com um componente de verdade", async () => {
        apiMock.listarLembretes.mockResolvedValue([]);

        function BotaoRecarregar() {
            const { recarregar } = useLembretes();

            return (
                <Pressable onPress={() => recarregar()}>
                    <Text>recarregar</Text>
                </Pressable>
            );
        }

        await render(
            <PerfilProvider>
                <LembretesProvider>
                    <BotaoRecarregar />
                </LembretesProvider>
            </PerfilProvider>
        );
        await fireEvent.press(screen.getByText("recarregar"));

        await waitFor(() => expect(apiMock.listarLembretes).toHaveBeenCalledTimes(2));
    });
});
