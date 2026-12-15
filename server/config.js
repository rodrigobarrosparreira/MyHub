// Configuração do backend, lida de variáveis de ambiente.
//
// Nada sensível fica escrito no código: token de acesso, caminho dos
// certificados TLS e afins vêm do ambiente ou do arquivo server/.env (ignorado
// pelo Git — o repositório só tem o server/.env.example, sem valores).

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pastaDoServidor = dirname(fileURLToPath(import.meta.url));

/**
 * Carrega server/.env para dentro de process.env, se o arquivo existir.
 * Usa o leitor nativo do Node (process.loadEnvFile), sem dependência externa.
 * Variáveis já definidas no ambiente têm prioridade sobre o arquivo.
 */
export function carregarArquivoEnv(caminho = join(pastaDoServidor, ".env")) {
    if (!existsSync(caminho)) {
        return false;
    }

    process.loadEnvFile(caminho);

    return true;
}

function textoOuNulo(valor) {
    if (typeof valor !== "string") {
        return null;
    }

    const limpo = valor.trim();

    return limpo === "" ? null : limpo;
}

const TAMANHO_MINIMO_DO_TOKEN = 16;

function lerHora(valor) {
    const texto = textoOuNulo(valor);

    if (texto === null) {
        return 8;
    }

    const hora = Number(texto);

    if (!Number.isInteger(hora) || hora < 0 || hora > 23) {
        throw new Error("HORA_DOS_AVISOS deve ser um número inteiro de 0 a 23.");
    }

    return hora;
}

const FORMATO_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Open Finance pelo Meu Pluggy. null = desligado (nenhuma das variáveis definida).
 * Configuração pela metade é erro: melhor avisar ao subir do que falhar calado.
 */
function lerPluggy(ambiente) {
    const clientId = textoOuNulo(ambiente.PLUGGY_CLIENT_ID);
    const clientSecret = textoOuNulo(ambiente.PLUGGY_CLIENT_SECRET);
    const itensEmTexto = textoOuNulo(ambiente.PLUGGY_ITEM_IDS);
    const inicio = textoOuNulo(ambiente.PLUGGY_INICIO);

    if (clientId === null && clientSecret === null && itensEmTexto === null) {
        return null;
    }

    if (clientId === null || clientSecret === null || itensEmTexto === null) {
        throw new Error(
            "Para sincronizar com o Open Finance, defina PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_IDS juntos."
        );
    }

    const itens = [...new Set(itensEmTexto.split(",").map((item) => item.trim()).filter((item) => item !== ""))];

    if (itens.length === 0 || itens.some((item) => !FORMATO_DE_UUID.test(item))) {
        throw new Error(
            "PLUGGY_ITEM_IDS deve ter os IDs das conexões do Pluggy (formato UUID), separados por vírgula."
        );
    }

    if (inicio !== null) {
        const data = new Date(`${inicio}T00:00:00Z`);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== inicio) {
            throw new Error("PLUGGY_INICIO deve ser uma data no formato AAAA-MM-DD.");
        }
    }

    return { clientId, clientSecret, itens, inicio };
}

/**
 * Monta a configuração a partir de um objeto de ambiente.
 * Recebe o ambiente por parâmetro para poder ser testada sem mexer no processo.
 */
export function lerConfiguracao(ambiente = process.env) {
    const token = textoOuNulo(ambiente.API_TOKEN);

    if (token !== null && token.length < TAMANHO_MINIMO_DO_TOKEN) {
        throw new Error(
            `API_TOKEN precisa ter pelo menos ${TAMANHO_MINIMO_DO_TOKEN} caracteres. ` +
                'Gere um com: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
        );
    }

    const certificado = textoOuNulo(ambiente.TLS_CERT_FILE);
    const chave = textoOuNulo(ambiente.TLS_KEY_FILE);

    if ((certificado === null) !== (chave === null)) {
        throw new Error("Para usar HTTPS, defina TLS_CERT_FILE e TLS_KEY_FILE juntos.");
    }

    return {
        porta: Number(ambiente.PORT) || 3333,
        // 0.0.0.0 para que o celular, na mesma rede Wi-Fi, alcance o servidor.
        host: textoOuNulo(ambiente.HOST) ?? "0.0.0.0",
        token,
        tls: certificado === null ? null : { certificado, chave },
        origemCors: textoOuNulo(ambiente.CORS_ORIGIN) ?? "*",
        // Arquivo JSON da conta de serviço do Firebase (push). null = push desligado.
        contaDoFirebase: textoOuNulo(ambiente.FIREBASE_SERVICE_ACCOUNT),
        // A partir de que hora os avisos do dia (contas, pagamento, treino) saem.
        horaDosAvisos: lerHora(ambiente.HORA_DOS_AVISOS),
        // Sincronização com o Open Finance (Meu Pluggy). null = desligada.
        pluggy: lerPluggy(ambiente),
    };
}
