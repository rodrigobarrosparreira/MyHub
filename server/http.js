// Utilidades de HTTP usadas pelas rotas: erro com status, leitura do corpo
// da requisição e envio da resposta em JSON.

const TAMANHO_MAXIMO_DO_CORPO = 100 * 1024; // 100 KB

export class ErroHttp extends Error {
    constructor(status, mensagem) {
        super(mensagem);
        this.status = status;
    }
}

export function responderJson(resposta, status, corpo) {
    const texto = corpo === undefined ? "" : JSON.stringify(corpo);

    resposta.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(texto),
    });
    resposta.end(texto);
}

export function responderSemConteudo(resposta) {
    resposta.writeHead(204);
    resposta.end();
}

export function lerCorpo(requisicao) {
    return new Promise((resolver, rejeitar) => {
        const pedacos = [];
        let tamanho = 0;

        requisicao.on("data", (pedaco) => {
            tamanho += pedaco.length;

            if (tamanho > TAMANHO_MAXIMO_DO_CORPO) {
                rejeitar(new ErroHttp(413, "Corpo da requisição grande demais."));
                requisicao.destroy();
                return;
            }

            pedacos.push(pedaco);
        });

        requisicao.on("error", () => {
            rejeitar(new ErroHttp(400, "Não foi possível ler a requisição."));
        });

        requisicao.on("end", () => {
            const texto = Buffer.concat(pedacos).toString("utf8").trim();

            if (texto === "") {
                resolver({});
                return;
            }

            try {
                const corpo = JSON.parse(texto);

                if (corpo === null || typeof corpo !== "object" || Array.isArray(corpo)) {
                    rejeitar(new ErroHttp(400, "O corpo da requisição deve ser um objeto JSON."));
                    return;
                }

                resolver(corpo);
            } catch {
                rejeitar(new ErroHttp(400, "O corpo da requisição não é um JSON válido."));
            }
        });
    });
}
