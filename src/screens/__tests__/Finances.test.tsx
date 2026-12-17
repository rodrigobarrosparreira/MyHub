import { Alert, AlertButton } from "react-native";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import Finances from "../Finances";
import * as api from "../../api/financas";
import { escolherCsv } from "../../device/arquivos";
import { ErroDeApi } from "../../api/http";
import { Sincronizacao, Transacao } from "../../types/financas";
import { CATEGORIAS, mesDe, nomeDoMes } from "../../dominio/financas";

jest.mock("../../api/financas");
jest.mock("../../device/arquivos");
const apiMock = jest.mocked(api);
const escolherMock = jest.mocked(escolherCsv);

const padaria: Transacao = {
    id: "t1",
    origem: "conta",
    identificador: "id-1",
    data: "2026-11-01",
    descricao: "Padaria do Bairro",
    forma: "Débito",
    valor: -50,
    tipo: "gasto",
    categoria: "Alimentação",
};

const salario: Transacao = {
    ...padaria,
    id: "t2",
    identificador: "id-2",
    descricao: "Empresa",
    forma: "Pix",
    valor: 3000,
    tipo: "entrada",
    categoria: "Receitas",
};

const fatura: Transacao = {
    ...padaria,
    id: "t3",
    identificador: "id-3",
    descricao: "Pagamento da fatura",
    forma: "Fatura",
    valor: -800,
    tipo: "interno",
    categoria: "Movimentação interna",
};

const situacaoDoBanco: Sincronizacao = {
    configurada: true,
    emAndamento: false,
    ultimaTentativa: "2026-12-15T12:00:00.000Z",
    ultimoSucesso: "2026-12-15T12:00:00.000Z",
    importadas: 0,
    erro: null,
    inicio: { cartao: "2026-12-01", conta: "2026-12-01" },
    bancos: [{ nome: "Nubank", situacao: "ok", atualizadoNoBanco: null, erro: null }],
};

let alerta: jest.SpyInstance;

/** Aperta um botão do último Alert mostrado. */
async function apertarNoAlerta(texto: string) {
    const botoes = alerta.mock.calls[alerta.mock.calls.length - 1][2] as AlertButton[];
    const botao = botoes.find((b) => b.text === texto);

    await act(async () => {
        await botao?.onPress?.();
    });
}

const navegacao = { navigate: jest.fn() };

async function renderizar(params?: { mes?: string; categoria?: string; dia?: string }) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await render(<Finances navigation={navegacao as any} route={{ key: "f", name: "Finances", params } as any} />);
}

beforeEach(() => {
    jest.clearAllMocks();
    // clearAllMocks não descarta os mockResolvedValueOnce que sobraram de um
    // teste; resetar só os dublês da API evita que vazem para o próximo.
    for (const duble of Object.values(apiMock)) {
        if (jest.isMockFunction(duble)) {
            duble.mockReset();
        }
    }
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    apiMock.listarTransacoes.mockResolvedValue([padaria, salario, fatura]);
    apiMock.obterRenda.mockResolvedValue({ valorMensal: 1000, diaDoPagamento: 5 });
    apiMock.listarCategorias.mockResolvedValue(categoriasPadrao());
});

function categoriasPadrao() {
    return CATEGORIAS.map((nome) => ({
        nome,
        fixa: ["Outros", "Receitas", "Transferências", "Movimentação interna"].includes(nome),
    }));
}

describe("<Finances />", () => {
    test("mostra o resumo do mês, as categorias e as transações", async () => {
        await renderizar();

        expect(await screen.findByText("Padaria do Bairro")).toBeOnTheScreen();
        expect(screen.getByText(nomeDoMes(mesDe()))).toBeOnTheScreen();
        // Gasto aparece no resumo e na categoria; a fatura paga não conta.
        expect(screen.getAllByText("R$ 50,00")).toHaveLength(2);
        // Entrada aparece no resumo e na própria linha da lista.
        expect(screen.getAllByText("R$ 3.000,00")).toHaveLength(2);
        expect(screen.getByText("5% da renda já foi gasto.")).toBeOnTheScreen();
        expect(screen.getByText("Renda: R$ 1.000,00 · cai dia 5")).toBeOnTheScreen();
        expect(screen.getByText(/não entra na conta/)).toBeOnTheScreen();
        expect(screen.getByText("-R$ 800,00")).toBeOnTheScreen();
    });

    test("toca numa categoria para ver só as transações dela", async () => {
        const loja: Transacao = { ...padaria, id: "t4", identificador: "id-4", descricao: "Loja X", valor: -20, categoria: "Outros" };
        const cafe: Transacao = { ...padaria, id: "t5", identificador: "id-5", descricao: "Café", valor: -7.5, categoria: "Outros" };
        apiMock.listarTransacoes.mockResolvedValue([padaria, salario, fatura, loja, cafe]);

        await renderizar();
        await screen.findByText("Padaria do Bairro");

        await fireEvent.press(screen.getByLabelText("Outros: R$ 27,50 em 2 transações"));

        expect(screen.getByText("2 transações · R$ 27,50")).toBeOnTheScreen();
        expect(screen.getByText("Loja X")).toBeOnTheScreen();
        expect(screen.getByText("Café")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();
        expect(screen.queryByText("Empresa")).toBeNull();

        // Tocar de novo na mesma categoria desfaz o filtro.
        await fireEvent.press(screen.getByLabelText("Outros: R$ 27,50 em 2 transações"));
        expect(screen.getByText("Padaria do Bairro")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Alimentação: R$ 50,00 em 1 transação"));
        expect(screen.getByText("1 transação · R$ 50,00")).toBeOnTheScreen();
        expect(screen.queryByText("Loja X")).toBeNull();

        await fireEvent.press(screen.getByText("Ver todas"));
        expect(screen.getByText("Loja X")).toBeOnTheScreen();
        expect(screen.getByText("Empresa")).toBeOnTheScreen();
    });

    test("categoria esvaziada mostra aviso próprio", async () => {
        apiMock.mudarCategoria.mockResolvedValue({ transacao: { ...padaria, categoria: "Lazer" }, alteradas: 1 });

        await renderizar();
        await screen.findByText("Padaria do Bairro");
        await fireEvent.press(screen.getByLabelText("Alimentação: R$ 50,00 em 1 transação"));

        // Reclassificada, a única transação sai da categoria filtrada.
        apiMock.listarTransacoes.mockResolvedValue([{ ...padaria, categoria: "Lazer" }, salario]);
        await fireEvent.press(screen.getByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("Lazer"));

        expect(await screen.findByText(/Nenhuma transação de Alimentação em/)).toBeOnTheScreen();
        expect(screen.getByText("0 transações")).toBeOnTheScreen();
    });

    test("navega entre os meses", async () => {
        await renderizar();
        await screen.findByText("Padaria do Bairro");

        await fireEvent.press(screen.getByLabelText("Mês anterior"));
        await waitFor(() => expect(apiMock.listarTransacoes).toHaveBeenCalledTimes(2));
        await fireEvent.press(screen.getByLabelText("Próximo mês"));
        await fireEvent.press(screen.getByLabelText("Próximo mês"));

        await waitFor(() => expect(apiMock.listarTransacoes).toHaveBeenCalledTimes(4));
    });

    test("sem servidor mostra o erro e uma lista vazia", async () => {
        apiMock.listarTransacoes.mockRejectedValue(new ErroDeApi("Servidor desligado", null, true));

        await renderizar();

        expect(await screen.findByText("Servidor desligado")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();
    });

    test("mês vazio avisa que não há transações", async () => {
        apiMock.listarTransacoes.mockResolvedValue([]);
        apiMock.obterRenda.mockResolvedValue({ valorMensal: 0, diaDoPagamento: null });

        await renderizar();

        expect(await screen.findByText(/Nenhuma transação em/)).toBeOnTheScreen();
        expect(screen.getByText(/Informe sua renda/)).toBeOnTheScreen();
    });

    test("sem Open Finance configurado, o cartão de sincronização não aparece", async () => {
        apiMock.obterSincronizacao.mockResolvedValue({ ...situacaoDoBanco, configurada: false, bancos: [] });

        await renderizar();
        await screen.findByText("Padaria do Bairro");

        expect(screen.queryByText("Sincronizar agora")).toBeNull();
    });

    test("mostra a situação do Open Finance e sincroniza na hora", async () => {
        apiMock.obterSincronizacao.mockResolvedValue(situacaoDoBanco);
        apiMock.sincronizarAgora.mockResolvedValueOnce({
            importadas: 3,
            falhas: 0,
            situacao: { ...situacaoDoBanco, importadas: 3 },
        });

        await renderizar();

        expect(await screen.findByText("Sincronização com o banco")).toBeOnTheScreen();
        expect(screen.getByText(/Nubank · pelo Open Finance/)).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Sincronizar agora"));

        expect(await screen.findByText("3 transações novas do banco.")).toBeOnTheScreen();
        expect(apiMock.listarTransacoes).toHaveBeenCalledTimes(2);

        apiMock.sincronizarAgora.mockRejectedValueOnce(new ErroDeApi("O Pluggy recusou o acesso.", 500, false));
        await fireEvent.press(screen.getByText("Sincronizar agora"));

        await waitFor(() =>
            expect(alerta).toHaveBeenLastCalledWith("Não foi possível sincronizar", "O Pluggy recusou o acesso.")
        );
    });

    test("avisa quando a autorização do banco venceu", async () => {
        apiMock.obterSincronizacao.mockResolvedValue({
            ...situacaoDoBanco,
            bancos: [{ ...situacaoDoBanco.bancos[0], situacao: "reconectar" }],
        });

        await renderizar();

        expect(await screen.findByText(/Reconecte em meu.pluggy.ai/)).toBeOnTheScreen();
    });

    test("situação do Open Finance que falha não atrapalha a tela", async () => {
        apiMock.obterSincronizacao.mockRejectedValue(new ErroDeApi("Endereço não encontrado.", 404, false));

        await renderizar();

        expect(await screen.findByText("Padaria do Bairro")).toBeOnTheScreen();
        expect(screen.queryByText("Sincronização com o banco")).toBeNull();
        expect(screen.queryByText("Endereço não encontrado.")).toBeNull();
    });

    test("importa um CSV, confirma e vai para o mês do arquivo", async () => {
        escolherMock.mockResolvedValue({
            situacao: "ok",
            nome: "fatura.csv",
            texto: "date,title,amount\n2026-10-02,iFood,45.90\n2026-11-03,Uber,10",
        });
        apiMock.importarTransacoes.mockResolvedValue({ importadas: 1, repetidas: 1, daSincronizacao: 0 });

        await renderizar();
        await screen.findByText("Padaria do Bairro");
        await fireEvent.press(screen.getByText("Importar CSV do Nubank"));

        expect(alerta).toHaveBeenCalledWith(
            "Importar arquivo",
            "Fatura do cartão: 2 transações de 02/10/2026 a 03/11/2026.",
            expect.any(Array)
        );

        await apertarNoAlerta("Importar");

        expect(apiMock.importarTransacoes).toHaveBeenCalledWith([
            expect.objectContaining({ descricao: "iFood", valor: -45.9, categoria: "Alimentação" }),
            expect.objectContaining({ descricao: "Uber", categoria: "Transporte" }),
        ]);
        expect(await screen.findByText("1 novas · 1 já estavam salvas.")).toBeOnTheScreen();
        await waitFor(() => expect(apiMock.listarTransacoes).toHaveBeenLastCalledWith("2026-11"));
    });

    test("importar do mesmo mês recarrega a lista; falha do servidor avisa", async () => {
        const mes = mesDe();
        escolherMock.mockResolvedValue({
            situacao: "ok",
            nome: "extrato.csv",
            texto: `Data,Valor,Identificador,Descrição\n01/${mes.slice(5)}/${mes.slice(0, 4)},-1.00,a,Compra no débito - LOJA`,
        });
        apiMock.importarTransacoes.mockResolvedValueOnce({ importadas: 1, repetidas: 0, daSincronizacao: 0 });

        await renderizar();
        await screen.findByText("Padaria do Bairro");

        await fireEvent.press(screen.getByText("Importar CSV do Nubank"));
        await apertarNoAlerta("Importar");

        expect(await screen.findByText("1 transações importadas.")).toBeOnTheScreen();
        expect(apiMock.listarTransacoes).toHaveBeenCalledTimes(2);

        apiMock.importarTransacoes.mockRejectedValueOnce(new ErroDeApi("Corpo inválido", 400, false));
        await fireEvent.press(screen.getByText("Importar CSV do Nubank"));
        await apertarNoAlerta("Importar");

        expect(alerta).toHaveBeenLastCalledWith("Não foi possível importar", "Corpo inválido");
    });

    test("trata arquivo cancelado, indisponível, com erro ou desconhecido", async () => {
        await renderizar();
        await screen.findByText("Padaria do Bairro");
        const botao = screen.getByText("Importar CSV do Nubank");

        escolherMock.mockResolvedValueOnce({ situacao: "cancelado" });
        await fireEvent.press(botao);
        expect(alerta).not.toHaveBeenCalled();

        escolherMock.mockResolvedValueOnce({ situacao: "indisponivel" });
        await fireEvent.press(botao);
        expect(alerta).toHaveBeenLastCalledWith("Indisponível", expect.any(String));

        escolherMock.mockResolvedValueOnce({ situacao: "erro", mensagem: "disco" });
        await fireEvent.press(botao);
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível abrir o arquivo", "disco");

        escolherMock.mockResolvedValueOnce({ situacao: "ok", nome: "x.csv", texto: "nome,valor\na,1" });
        await fireEvent.press(botao);
        expect(alerta).toHaveBeenLastCalledWith("Arquivo não reconhecido", expect.stringContaining("Não reconheci"));
        expect(apiMock.importarTransacoes).not.toHaveBeenCalled();
    });

    test("edita a renda, validando antes de salvar", async () => {
        apiMock.salvarRenda.mockResolvedValue({ valorMensal: 4200, diaDoPagamento: 10 });

        await renderizar();
        await fireEvent.press(await screen.findByText("Renda: R$ 1.000,00 · cai dia 5"));

        expect(screen.getByDisplayValue("1000")).toBeOnTheScreen();

        await fireEvent.changeText(screen.getByPlaceholderText("Dia"), "40");
        await fireEvent.press(screen.getByText("Salvar"));
        expect(alerta).toHaveBeenCalledWith("Atenção", "O dia do pagamento deve ser um número de 1 a 31.");
        expect(apiMock.salvarRenda).not.toHaveBeenCalled();

        await fireEvent.changeText(screen.getByPlaceholderText("Renda mensal (R$)"), "4.200,00");
        await fireEvent.changeText(screen.getByPlaceholderText("Dia"), "10");
        await fireEvent.press(screen.getByText("Salvar"));

        expect(apiMock.salvarRenda).toHaveBeenCalledWith({ valorMensal: 4200, diaDoPagamento: 10 });
        expect(await screen.findByText("Renda: R$ 4.200,00 · cai dia 10")).toBeOnTheScreen();

        apiMock.salvarRenda.mockRejectedValueOnce(new ErroDeApi("off", null, true));
        await fireEvent.press(screen.getByText("Renda: R$ 4.200,00 · cai dia 10"));
        await fireEvent.press(screen.getByText("Salvar"));
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível salvar", "off");
    });

    test("muda a categoria lembrando para o mesmo lugar", async () => {
        apiMock.mudarCategoria.mockResolvedValue({ transacao: { ...padaria, categoria: "Lazer" }, alteradas: 3 });

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("Lazer"));

        expect(apiMock.mudarCategoria).toHaveBeenCalledWith("t1", "Lazer", true);
        expect(await screen.findByText("3 transações foram para Lazer.")).toBeOnTheScreen();
    });

    test("dá um nome à transação e mostra o do banco embaixo", async () => {
        const comNome = { ...padaria, apelido: "Pão de queijo" };
        apiMock.definirApelido.mockResolvedValueOnce({ transacao: comNome, alteradas: 1 });

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));

        // Sem mudança, Salvar fica desligado.
        expect(screen.getByText("Salvar")).toBeOnTheScreen();
        await fireEvent.press(screen.getByText("Salvar"));
        expect(apiMock.definirApelido).not.toHaveBeenCalled();

        await fireEvent.changeText(screen.getByLabelText("O que foi"), "  Pão de  queijo ");
        await fireEvent.press(screen.getByText("Salvar"));

        expect(apiMock.definirApelido).toHaveBeenCalledWith("t1", "Pão de queijo", false);
        expect(await screen.findByText('Salvo: "Pão de queijo".')).toBeOnTheScreen();
        expect(screen.getByText("No banco: Padaria do Bairro")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Fechar"));
        // Na lista: o nome em destaque e o do banco embaixo.
        expect(screen.getByText("Pão de queijo")).toBeOnTheScreen();
        expect(screen.getByText("Padaria do Bairro")).toBeOnTheScreen();
    });

    test("nome lembrado para o lugar recarrega; apagar volta ao original; falha avisa", async () => {
        apiMock.listarTransacoes.mockResolvedValue([{ ...padaria, apelido: "Café" }, salario]);
        apiMock.definirApelido
            .mockResolvedValueOnce({ transacao: { ...padaria, apelido: "Lanche" }, alteradas: 4 })
            .mockResolvedValueOnce({ transacao: { ...padaria, apelido: null }, alteradas: 1 })
            .mockRejectedValueOnce(new ErroDeApi("Transação não encontrada.", 404, false));

        await renderizar();
        await fireEvent.press(await screen.findByText("Café"));
        await fireEvent(screen.getByLabelText("Lembrar o nome"), "valueChange", true);
        await fireEvent.changeText(screen.getByLabelText("O que foi"), "Lanche");
        await fireEvent(screen.getByLabelText("O que foi"), "submitEditing");

        expect(apiMock.definirApelido).toHaveBeenLastCalledWith("t1", "Lanche", true);
        expect(await screen.findByText('"Lanche" em 4 transações.')).toBeOnTheScreen();
        expect(apiMock.listarTransacoes).toHaveBeenCalledTimes(2);

        await fireEvent.changeText(screen.getByLabelText("O que foi"), "");
        await fireEvent.press(screen.getByText("Salvar"));
        // O "lembrar" continua ligado: apagar desfaz a regra do lugar.
        expect(apiMock.definirApelido).toHaveBeenLastCalledWith("t1", null, true);
        expect(await screen.findByText("Nome original de volta.")).toBeOnTheScreen();

        await fireEvent.changeText(screen.getByLabelText("O que foi"), "Outro");
        await fireEvent.press(screen.getByText("Salvar"));
        await waitFor(() =>
            expect(alerta).toHaveBeenLastCalledWith("Não foi possível salvar o nome", "Transação não encontrada.")
        );
    });

    test("muda só uma, ou avisa se falhar", async () => {
        apiMock.mudarCategoria.mockResolvedValueOnce({ transacao: padaria, alteradas: 1 });

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));
        await fireEvent(screen.getByLabelText("Lembrar a categoria"), "valueChange", false);
        await fireEvent.press(screen.getByText("Saúde"));

        expect(apiMock.mudarCategoria).toHaveBeenCalledWith("t1", "Saúde", false);
        expect(await screen.findByText("Categoria: Saúde.")).toBeOnTheScreen();

        apiMock.mudarCategoria.mockRejectedValueOnce(new ErroDeApi("Transação não encontrada.", 404, false));
        await fireEvent.press(screen.getByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("Taxas"));
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível mudar a categoria", "Transação não encontrada.");

        await fireEvent.press(screen.getByText("Fechar"));
    });

    test("apaga uma transação depois de confirmar", async () => {
        apiMock.removerTransacao.mockResolvedValueOnce(undefined);

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("Apagar"));

        expect(alerta).toHaveBeenLastCalledWith("Apagar transação", 'Apagar "Padaria do Bairro"?', expect.any(Array));
        await apertarNoAlerta("Apagar");

        expect(apiMock.removerTransacao).toHaveBeenCalledWith("t1");
        expect(await screen.findByText("Transação apagada.")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();

        apiMock.removerTransacao.mockRejectedValueOnce(new ErroDeApi("off", null, true));
        await fireEvent.press(screen.getByText("Empresa"));
        await fireEvent.press(screen.getByText("Apagar"));
        await apertarNoAlerta("Apagar");
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível apagar", "off");
    });

    test("cria uma categoria nova dentro da transação e já usa", async () => {
        apiMock.criarCategoria.mockResolvedValue({ nome: "Pets", fixa: false });
        apiMock.mudarCategoria.mockResolvedValue({ transacao: { ...padaria, categoria: "Pets" }, alteradas: 1 });

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("+ Nova categoria"));

        await fireEvent.changeText(screen.getByPlaceholderText("Nome da nova categoria"), "saude");
        await fireEvent.press(screen.getByText("Criar e usar"));
        expect(alerta).toHaveBeenLastCalledWith("Atenção", 'Já existe a categoria "Saúde".');
        expect(apiMock.criarCategoria).not.toHaveBeenCalled();

        await fireEvent.changeText(screen.getByPlaceholderText("Nome da nova categoria"), " Pets ");
        await fireEvent.press(screen.getByText("Criar e usar"));

        expect(apiMock.criarCategoria).toHaveBeenCalledWith("Pets");
        expect(apiMock.mudarCategoria).toHaveBeenCalledWith("t1", "Pets", true);
        expect(await screen.findByText("Categoria: Pets.")).toBeOnTheScreen();
    });

    test("falha ao criar avisa e não usa a categoria", async () => {
        apiMock.criarCategoria.mockRejectedValue(new ErroDeApi('Já existe a categoria "Pets".', 409, false));

        await renderizar();
        await fireEvent.press(await screen.findByText("Padaria do Bairro"));
        await fireEvent.press(screen.getByText("+ Nova categoria"));
        await fireEvent.changeText(screen.getByPlaceholderText("Nome da nova categoria"), "Pets");
        await fireEvent.press(screen.getByText("Criar e usar"));

        expect(alerta).toHaveBeenLastCalledWith("Não foi possível criar a categoria", 'Já existe a categoria "Pets".');
        expect(apiMock.mudarCategoria).not.toHaveBeenCalled();
    });

    test("gerencia categorias: cria, não deixa excluir fixa e exclui movendo para Outros", async () => {
        apiMock.criarCategoria.mockResolvedValue({ nome: "Pets", fixa: false });
        apiMock.removerCategoria.mockResolvedValueOnce({ movidas: 1 }).mockResolvedValueOnce({ movidas: 0 });

        await renderizar();
        await screen.findByText("Padaria do Bairro");
        await fireEvent.press(screen.getByText("Criar ou excluir categorias"));

        // Fixas não têm botão de excluir.
        expect(screen.getByLabelText("Outros não pode ser excluída")).toBeOnTheScreen();
        expect(screen.queryByLabelText("Excluir Outros")).toBeNull();

        await fireEvent.press(screen.getByText("Criar"));
        expect(alerta).toHaveBeenLastCalledWith("Atenção", "Escreva o nome da categoria.");

        await fireEvent.changeText(screen.getByPlaceholderText("Nova categoria (ex.: Pets)"), "Pets");
        await fireEvent.press(screen.getByText("Criar"));
        expect(apiMock.criarCategoria).toHaveBeenCalledWith("Pets");
        expect(await screen.findByLabelText("Excluir Pets")).toBeOnTheScreen();
        expect(screen.getByPlaceholderText("Nova categoria (ex.: Pets)").props.value).toBe("");

        // Filtra por Alimentação e depois a exclui: o filtro some junto.
        await fireEvent.press(screen.getByLabelText("Excluir Alimentação"));
        expect(alerta).toHaveBeenLastCalledWith(
            "Excluir categoria",
            'Excluir "Alimentação"? As transações dela vão para "Outros".',
            expect.any(Array)
        );
        // Depois de excluir, o servidor já não devolve a categoria.
        apiMock.listarCategorias.mockResolvedValue([
            ...categoriasPadrao().filter((c) => c.nome !== "Alimentação"),
            { nome: "Pets", fixa: false },
        ]);
        await apertarNoAlerta("Excluir");

        expect(apiMock.removerCategoria).toHaveBeenCalledWith("Alimentação");
        expect(await screen.findByText('"Alimentação" excluída. 1 transação foi para Outros.')).toBeOnTheScreen();
        expect(screen.queryByLabelText("Excluir Alimentação")).toBeNull();

        await fireEvent.press(screen.getByLabelText("Excluir Pets"));
        await apertarNoAlerta("Excluir");
        expect(await screen.findByText('"Pets" excluída.')).toBeOnTheScreen();

        apiMock.removerCategoria.mockRejectedValueOnce(new ErroDeApi("off", null, true));
        await fireEvent.press(screen.getByLabelText("Excluir Lazer"));
        await apertarNoAlerta("Excluir");
        expect(alerta).toHaveBeenLastCalledWith("Não foi possível excluir", "off");

        await fireEvent.press(screen.getAllByText("Fechar")[0]);
    });

    test("excluir a categoria filtrada limpa o filtro", async () => {
        apiMock.removerCategoria.mockResolvedValue({ movidas: 2 });

        await renderizar();
        await screen.findByText("Padaria do Bairro");
        await fireEvent.press(screen.getByLabelText("Alimentação: R$ 50,00 em 1 transação"));
        expect(screen.getByText("Ver todas")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Criar ou excluir categorias"));
        await fireEvent.press(screen.getByLabelText("Excluir Alimentação"));
        await apertarNoAlerta("Excluir");

        expect(await screen.findByText(/2 transações foram para Outros/)).toBeOnTheScreen();
        expect(screen.queryByText("Ver todas")).toBeNull();
    });

    test("abre a comparação no mês que está na tela", async () => {
        await renderizar();
        await screen.findByText("Padaria do Bairro");

        await fireEvent.press(screen.getByLabelText("Mês anterior"));
        await fireEvent.press(screen.getByText("Comparar com outros meses"));

        const mesAnterior = mesDe(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
        expect(navegacao.navigate).toHaveBeenCalledWith("FinanceHistory", { mes: mesAnterior });
    });

    test("chega da comparação já no mês e na categoria pedidos", async () => {
        const loja: Transacao = { ...padaria, id: "t4", identificador: "id-4", descricao: "Loja X", valor: -20, categoria: "Outros" };
        apiMock.listarTransacoes.mockResolvedValue([padaria, loja]);

        await renderizar({ mes: "2026-10", categoria: "Outros" });

        expect(await screen.findByText("Loja X")).toBeOnTheScreen();
        expect(apiMock.listarTransacoes).toHaveBeenCalledWith("2026-10");
        expect(screen.getByText("Outubro de 2026")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();
    });

    test("parâmetros novos com a tela aberta trocam mês e filtro", async () => {
        const loja: Transacao = { ...padaria, id: "t4", identificador: "id-4", descricao: "Loja X", valor: -20, categoria: "Outros" };
        apiMock.listarTransacoes.mockResolvedValue([padaria, loja]);

        const tela = await render(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            <Finances navigation={navegacao as any} route={{ key: "f", name: "Finances" } as any} />
        );
        await screen.findByText("Loja X");

        await tela.rerender(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            <Finances navigation={navegacao as any} route={{ key: "f", name: "Finances", params: { mes: "2026-09", categoria: "Outros" } } as any} />
        );

        await waitFor(() => expect(apiMock.listarTransacoes).toHaveBeenLastCalledWith("2026-09"));
        expect(await screen.findByText("Ver todas")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();
    });

    test("vindo do calendário mostra só os gastos do dia; trocar de mês desfaz", async () => {
        const outroDia: Transacao = { ...padaria, id: "t4", identificador: "id-4", data: "2026-11-02", descricao: "Mercado", valor: -70 };
        apiMock.listarTransacoes.mockResolvedValue([padaria, outroDia]);

        await renderizar({ mes: "2026-11", dia: "2026-11-02" });

        expect(await screen.findByText("Mercado")).toBeOnTheScreen();
        expect(screen.queryByText("Padaria do Bairro")).toBeNull();
        expect(screen.getByText("02/11/2026")).toBeOnTheScreen();
        expect(screen.getByText("1 transação · R$ 70,00")).toBeOnTheScreen();

        await fireEvent.press(screen.getByLabelText("Próximo mês"));
        await waitFor(() => expect(apiMock.listarTransacoes).toHaveBeenLastCalledWith("2026-12"));
        expect(screen.queryByText("Ver todas")).toBeNull();
    });

    test("dia sem transações e Ver todas", async () => {
        await renderizar({ mes: "2026-11", dia: "2026-11-20" });

        expect(await screen.findByText("Nenhuma transação em 20/11/2026.")).toBeOnTheScreen();

        await fireEvent.press(screen.getByText("Ver todas"));
        expect(await screen.findByText("Padaria do Bairro")).toBeOnTheScreen();
    });
});
