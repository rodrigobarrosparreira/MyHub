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

const configuracao = lerConfiguracao();
const https = configuracao.tls !== null;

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

    if (!https) {
        console.log("Aviso: servidor em HTTP — use apenas na rede local. Em produção, configure TLS.");
    }
});
