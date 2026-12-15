// Ponto de entrada do backend do MyHub.
//
// Lê a configuração (variáveis de ambiente / server/.env), abre o banco e sobe
// o servidor. Por padrão é HTTP, para desenvolvimento na rede local; com
// TLS_CERT_FILE e TLS_KEY_FILE definidos, sobe em HTTPS.
//
// Não há framework nem dependência externa: basta `npm run server` na raiz.

// A ordem importa: config.js carrega o .env antes de db.js ler DB_PATH.
import { carregarArquivoEnv, lerConfiguracao } from "./config.js";

carregarArquivoEnv();

const { readFileSync } = await import("node:fs");
const { createServer: criarServidorHttp } = await import("node:http");
const { createServer: criarServidorHttps } = await import("node:https");
const { caminhoDoBanco } = await import("./db.js");
const { criarAplicacao } = await import("./app.js");
const { criarClienteFcm, lerContaDeServico } = await import("./push/fcm.js");
const { configurarPush } = await import("./push/notificador.js");
const { iniciarAgendador } = await import("./push/agendador.js");
const { criarClientePluggy } = await import("./openfinance/cliente.js");
const { configurarSincronizacao, iniciarSincronizacaoPeriodica } = await import("./openfinance/sincronizacao.js");

const configuracao = lerConfiguracao();
const https = configuracao.tls !== null;

// Push: só liga se a conta de serviço do Firebase foi configurada. Um arquivo
// inválido derruba a inicialização com a explicação, em vez de falhar calado
// na hora de enviar.
if (configuracao.contaDoFirebase !== null) {
    configurarPush(criarClienteFcm({ conta: lerContaDeServico(configuracao.contaDoFirebase) }));
}

// Open Finance: só liga com as credenciais do Pluggy no .env.
if (configuracao.pluggy !== null) {
    configurarSincronizacao({
        cliente: criarClientePluggy({
            clientId: configuracao.pluggy.clientId,
            clientSecret: configuracao.pluggy.clientSecret,
        }),
        itens: configuracao.pluggy.itens,
        inicioFixo: configuracao.pluggy.inicio,
    });
}

const atender = criarAplicacao({
    token: configuracao.token,
    origemCors: configuracao.origemCors,
    https,
});

const servidor = https
    ? criarServidorHttps(
          {
              cert: readFileSync(configuracao.tls.certificado),
              key: readFileSync(configuracao.tls.chave),
          },
          atender
      )
    : criarServidorHttp(atender);

servidor.listen(configuracao.porta, configuracao.host, () => {
    const protocolo = https ? "https" : "http";

    console.log(`MyHub API ouvindo em ${protocolo}://localhost:${configuracao.porta}`);
    console.log(`Banco de dados: ${caminhoDoBanco}`);
    console.log(
        configuracao.token === null
            ? "Aviso: API_TOKEN não definido — a API está aberta (aceitável só em desenvolvimento)."
            : "Token de acesso exigido nas rotas /api (exceto /api/health)."
    );

    if (configuracao.contaDoFirebase === null) {
        console.log("Push desligado: defina FIREBASE_SERVICE_ACCOUNT para enviar notificações.");
    } else {
        iniciarAgendador({ horaMinima: configuracao.horaDosAvisos });
        console.log(`Push ligado: avisos do dia a partir das ${configuracao.horaDosAvisos}h.`);
    }

    if (configuracao.pluggy === null) {
        console.log("Open Finance desligado: defina PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_IDS para sincronizar.");
    } else {
        iniciarSincronizacaoPeriodica();
        console.log(`Open Finance ligado: ${configuracao.pluggy.itens.length} banco(s), sincronização a cada 6 h.`);
    }

    if (!https) {
        console.log("Aviso: servidor em HTTP — use apenas na rede local. Em produção, configure TLS.");
    }
});
