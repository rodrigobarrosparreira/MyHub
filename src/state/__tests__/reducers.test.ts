import { ESTADO_INICIAL_DOS_LEMBRETES, reduzirLembretes } from "../lembretesReducer";
import { ESTADO_INICIAL_DO_PERFIL, reduzirPerfil } from "../perfilReducer";
import { Lembrete } from "../../types/lembrete";

const l1: Lembrete = { id: "1", titulo: "A", texto: "", quando: "2030-01-01T00:00:00Z", concluido: false, notificacaoId: null };
const l2: Lembrete = { ...l1, id: "2", titulo: "B" };

describe("reduzirLembretes", () => {
    test("comecouCarregar liga o indicador", () => {
        const estado = reduzirLembretes({ ...ESTADO_INICIAL_DOS_LEMBRETES, carregando: false }, { tipo: "comecouCarregar" });

        expect(estado.carregando).toBe(true);
    });

    test("recebeuDoServidor troca a lista e limpa o erro", () => {
        const comErro = { ...ESTADO_INICIAL_DOS_LEMBRETES, erro: "x", semConexao: true };

        const estado = reduzirLembretes(comErro, { tipo: "recebeuDoServidor", lista: [l1] });

        expect(estado).toEqual({ lista: [l1], carregando: false, erro: null, semConexao: false, sincronizado: true });
    });

    test("falhou guarda a lista do cache e o erro", () => {
        const estado = reduzirLembretes(ESTADO_INICIAL_DOS_LEMBRETES, {
            tipo: "falhou",
            lista: [l2],
            erro: "Sem conexão",
            semConexao: true,
        });

        expect(estado).toEqual({ lista: [l2], carregando: false, erro: "Sem conexão", semConexao: true, sincronizado: true });
    });

    test("adicionou, atualizou e removeu", () => {
        let estado = reduzirLembretes(ESTADO_INICIAL_DOS_LEMBRETES, { tipo: "adicionou", lembrete: l1 });
        estado = reduzirLembretes(estado, { tipo: "adicionou", lembrete: l2 });
        estado = reduzirLembretes(estado, { tipo: "atualizou", lembrete: { ...l1, concluido: true } });

        expect(estado.lista.map((l) => [l.id, l.concluido])).toEqual([
            ["1", true],
            ["2", false],
        ]);

        estado = reduzirLembretes(estado, { tipo: "removeu", id: "1" });

        expect(estado.lista).toEqual([l2]);
    });
});

describe("reduzirPerfil", () => {
    test("carregou, definiuNome e definiuFoto", () => {
        let estado = reduzirPerfil(ESTADO_INICIAL_DO_PERFIL, { tipo: "carregou", perfil: { nome: "Ana", fotoUri: null } });

        expect(estado).toEqual({ perfil: { nome: "Ana", fotoUri: null }, carregado: true });

        estado = reduzirPerfil(estado, { tipo: "definiuNome", nome: "Ana Maria" });
        estado = reduzirPerfil(estado, { tipo: "definiuFoto", fotoUri: "file://foto.jpg" });

        expect(estado.perfil).toEqual({ nome: "Ana Maria", fotoUri: "file://foto.jpg" });
    });
});
