// Ponto de entrada do backend do MyHub.
//
// Sobe um servidor HTTP com o módulo nativo `node:http` e encaminha cada
// requisição para a rota correspondente. Não há framework nem dependência
// externa: basta `node server/index.js` (ou `npm run server` na raiz).

import { createServer } from "node:http";

import { ErroHttp, responderJson } from "./http.js";
import { caminhoDoBanco } from "./db.js";
import { rotasDeExercicios } from "./rotas/exercicios.js";
import { rotasDeLembretes } from "./rotas/lembretes.js";
import { rotasDeResumo } from "./rotas/resumo.js";

const PORTA = Number(process.env.PORT) || 3333;

// 0.0.0.0 para que o celular, na mesma rede Wi-Fi, consiga alcançar o servidor.
const ENDERECO = process.env.HOST || "0.0.0.0";

const rotas = [
    {
        metodo: "GET",
        padrao: /^\/api\/health$/,
        async acao(requisicao, resposta) {
            responderJson(resposta, 200, { status: "ok", horario: new Date().toISOString() });
        },
    },
    ...rotasDeResumo,
    ...rotasDeExercicios,
    ...rotasDeLembretes,
];

function aplicarCabecalhosDeCors(resposta) {
    resposta.setHeader("Access-Control-Allow-Origin", "*");
    resposta.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    resposta.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function procurarRota(metodo, caminho) {
    let caminhoExiste = false;

    for (const rota of rotas) {
        const encontrado = rota.padrao.exec(caminho);

        if (encontrado === null) {
            continue;
        }

        caminhoExiste = true;

        if (rota.metodo === metodo) {
            return { rota, parametros: encontrado.slice(1).map(decodeURIComponent) };
        }
    }

    if (caminhoExiste) {
        throw new ErroHttp(405, "Método não permitido para este endereço.");
    }

    throw new ErroHttp(404, "Endereço não encontrado.");
}

const servidor = createServer(async (requisicao, resposta) => {
    aplicarCabecalhosDeCors(resposta);

    if (requisicao.method === "OPTIONS") {
        resposta.writeHead(204);
        resposta.end();
        return;
    }

    const caminho = new URL(requisicao.url, "http://localhost").pathname.replace(/\/+$/, "") || "/";

    try {
        const { rota, parametros } = procurarRota(requisicao.method, caminho);

        await rota.acao(requisicao, resposta, parametros);

        console.log(`${requisicao.method} ${caminho} -> ${resposta.statusCode}`);
    } catch (erro) {
        const status = erro instanceof ErroHttp ? erro.status : 500;
        const mensagem =
            erro instanceof ErroHttp ? erro.message : "Erro inesperado no servidor.";

        if (status === 500) {
            console.error(`${requisicao.method} ${caminho} -> 500`, erro);
        } else {
            console.log(`${requisicao.method} ${caminho} -> ${status} (${mensagem})`);
        }

        if (!resposta.headersSent) {
            responderJson(resposta, status, { erro: mensagem });
        } else {
            resposta.end();
        }
    }
});

servidor.listen(PORTA, ENDERECO, () => {
    console.log(`MyHub API ouvindo em http://localhost:${PORTA}`);
    console.log(`Banco de dados: ${caminhoDoBanco}`);
});
