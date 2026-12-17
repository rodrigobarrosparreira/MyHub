import { requisitar } from "../http";
import {
    apagarMes,
    atualizarConta,
    criarConta,
    listarContas,
    removerConta,
    buscarHistorico,
    criarCategoria,
    listarCategorias,
    removerCategoria,
    importarTransacoes,
    listarTransacoes,
    mudarCategoria,
    definirApelido,
    obterRenda,
    removerTransacao,
    salvarRenda,
    obterSincronizacao,
    sincronizarAgora,
} from "../financas";
import { TransacaoImportada } from "../../types/financas";

jest.mock("../http", () => ({ requisitar: jest.fn() }));
const requisitarMock = jest.mocked(requisitar);

beforeEach(() => jest.clearAllMocks());

function transacao(i: number): TransacaoImportada {
    return {
        origem: "conta",
        identificador: `id-${i}`,
        data: "2026-11-01",
        descricao: "x",
        forma: "Pix",
        valor: -1,
        tipo: "gasto",
        categoria: "Outros",
    };
}

describe("api de finanças", () => {
    test("contas fixas: método e caminho", async () => {
        requisitarMock.mockResolvedValue(undefined);
        const dados = { nome: "Aluguel", valor: 1200, dia: 5, categoria: "Moradia" };

        await listarContas();
        await criarConta(dados);
        await atualizarConta("a/b", dados);
        await removerConta("c1");

        expect(requisitarMock.mock.calls).toEqual([
            ["/api/financas/contas"],
            ["/api/financas/contas", { metodo: "POST", corpo: dados }],
            ["/api/financas/contas/a%2Fb", { metodo: "PUT", corpo: dados }],
            ["/api/financas/contas/c1", { metodo: "DELETE" }],
        ]);
    });

    test("Open Finance: situação e sincronização com tempo limite maior", async () => {
        requisitarMock.mockResolvedValue(undefined);

        await obterSincronizacao();
        await sincronizarAgora();

        expect(requisitarMock.mock.calls).toEqual([
            ["/api/financas/sincronizacao"],
            ["/api/financas/sincronizacao", { metodo: "POST", tempoLimite: 60_000 }],
        ]);
    });

    test("soma as transações que já vêm do banco", async () => {
        requisitarMock
            .mockResolvedValueOnce({ importadas: 100, repetidas: 0, daSincronizacao: 100 })
            .mockResolvedValueOnce({ importadas: 0, repetidas: 10, daSincronizacao: 40 });

        const lote = Array.from({ length: 250 }, (_, i) => transacao(i));

        await expect(importarTransacoes(lote)).resolves.toEqual({ importadas: 100, repetidas: 10, daSincronizacao: 140 });
    });

    test("importação grande vai em partes de 200 e soma o resultado", async () => {
        requisitarMock
            .mockResolvedValueOnce({ importadas: 150, repetidas: 50 })
            .mockResolvedValueOnce({ importadas: 30, repetidas: 20 });

        const lote = Array.from({ length: 250 }, (_, i) => transacao(i));

        // Servidor antigo não manda daSincronizacao: conta como zero.
        await expect(importarTransacoes(lote)).resolves.toEqual({ importadas: 180, repetidas: 70, daSincronizacao: 0 });
        expect(requisitarMock).toHaveBeenCalledTimes(2);

        const [, segunda] = requisitarMock.mock.calls;
        expect(segunda[0]).toBe("/api/financas/importacoes");
        expect((segunda[1]?.corpo as { transacoes: unknown[] }).transacoes).toHaveLength(50);
    });

    test("monta os caminhos com o mês e o id codificados", async () => {
        requisitarMock.mockResolvedValue(undefined);

        await listarTransacoes("2026-11");
        await apagarMes("2026-11");
        await mudarCategoria("a/b", "Lazer", true);
        await definirApelido("a/b", "Capinha", false);
        await definirApelido("a/b", null, true);
        await removerTransacao("a/b");
        await obterRenda();
        await salvarRenda({ valorMensal: 10, diaDoPagamento: null });
        await listarCategorias();
        await criarCategoria("Pets");
        await removerCategoria("Casa/Jardim");
        await buscarHistorico("2026-11");
        await buscarHistorico("2026-11", 12);

        expect(requisitarMock.mock.calls).toEqual([
            ["/api/financas/transacoes?mes=2026-11"],
            ["/api/financas/transacoes?mes=2026-11", { metodo: "DELETE" }],
            ["/api/financas/transacoes/a%2Fb", { metodo: "PUT", corpo: { categoria: "Lazer", lembrar: true } }],
            ["/api/financas/transacoes/a%2Fb/apelido", { metodo: "PUT", corpo: { apelido: "Capinha", lembrar: false } }],
            ["/api/financas/transacoes/a%2Fb/apelido", { metodo: "PUT", corpo: { apelido: null, lembrar: true } }],
            ["/api/financas/transacoes/a%2Fb", { metodo: "DELETE" }],
            ["/api/financas/renda"],
            ["/api/financas/renda", { metodo: "PUT", corpo: { valorMensal: 10, diaDoPagamento: null } }],
            ["/api/financas/categorias"],
            ["/api/financas/categorias", { metodo: "POST", corpo: { nome: "Pets" } }],
            ["/api/financas/categorias/Casa%2FJardim", { metodo: "DELETE" }],
            ["/api/financas/historico?ate=2026-11&meses=6"],
            ["/api/financas/historico?ate=2026-11&meses=12"],
        ]);
    });
});
