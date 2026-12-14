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
    };
}
