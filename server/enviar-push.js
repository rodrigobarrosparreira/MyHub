// Dispara um push pelo terminal, falando com o servidor que já está rodando.
// Útil na apresentação: com o app FECHADO no celular, rode no notebook
//
//   npm run push            -> notificação de teste
//   npm run push -- avisos  -> avisos de hoje (contas, pagamento, treino)
//
// Usa a mesma configuração do servidor (server/.env): porta, HTTPS e token.

import { carregarArquivoEnv, lerConfiguracao } from "./config.js";

carregarArquivoEnv();

const configuracao = lerConfiguracao();
const tipo = process.argv[2] === "avisos" ? "avisos-do-dia" : "teste";
const protocolo = configuracao.tls === null ? "http" : "https";
const endereco = `${protocolo}://localhost:${configuracao.porta}/api/notificacoes/${tipo}`;

try {
    const resposta = await fetch(endereco, {
        method: "POST",
        headers: configuracao.token === null ? {} : { Authorization: `Bearer ${configuracao.token}` },
    });
    const corpo = await resposta.json();

    if (!resposta.ok) {
        console.error(`Não enviado: ${corpo.erro}`);
        process.exitCode = 1;
    } else {
        console.log(`Enviado(s): ${corpo.enviados} · falha(s): ${corpo.falhas}${corpo.avisos === undefined ? "" : ` · avisos de hoje: ${corpo.avisos}`}`);
    }
} catch {
    console.error(`O servidor não respondeu em ${endereco}. Ele está rodando (npm run server ou npm run demo)?`);
    process.exitCode = 1;
}
