// Cliente do Firebase Cloud Messaging (FCM), API HTTP v1.
//
// Fluxo (o mesmo da aula de notificações push):
//   1. o servidor assina um JWT com a chave privada da "conta de serviço" do
//      projeto Firebase (RS256, com node:crypto — sem biblioteca externa);
//   2. troca esse JWT por um token de acesso OAuth2 do Google (vale 1 hora e
//      fica guardado em memória até perto de vencer);
//   3. envia a mensagem para o FCM, que entrega ao aparelho pelo canal que o
//      próprio Android mantém aberto — o app não precisa estar rodando.
//
// A chave privada vem de um arquivo JSON fora do Git (FIREBASE_SERVICE_ACCOUNT)
// e nunca é escrita em log.

import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

const ESCOPO = "https://www.googleapis.com/auth/firebase.messaging";
const ENDERECO_DO_TOKEN = "https://oauth2.googleapis.com/token";
const TEMPO_LIMITE = 10_000;

/** Lê o JSON da conta de serviço e confere os campos usados. */
export function lerContaDeServico(caminho) {
    let dados;

    try {
        dados = JSON.parse(readFileSync(caminho, "utf8"));
    } catch {
        throw new Error(`Não foi possível ler a conta de serviço do Firebase em "${caminho}".`);
    }

    if (
        typeof dados.project_id !== "string" ||
        typeof dados.client_email !== "string" ||
        typeof dados.private_key !== "string"
    ) {
        throw new Error(
            "O arquivo da conta de serviço precisa ter project_id, client_email e private_key " +
                "(baixe em Firebase > Configurações do projeto > Contas de serviço)."
        );
    }

    return {
        projectId: dados.project_id,
        clientEmail: dados.client_email,
        privateKey: dados.private_key,
        tokenUri: typeof dados.token_uri === "string" ? dados.token_uri : ENDERECO_DO_TOKEN,
    };
}

function base64url(objeto) {
    return Buffer.from(JSON.stringify(objeto)).toString("base64url");
}

/** JWT assinado que prova ao Google que o pedido vem da conta de serviço. */
export function montarJwt(conta, agoraEmSegundos) {
    const cabecalho = base64url({ alg: "RS256", typ: "JWT" });
    const declaracoes = base64url({
        iss: conta.clientEmail,
        scope: ESCOPO,
        aud: conta.tokenUri,
        iat: agoraEmSegundos,
        exp: agoraEmSegundos + 3600,
    });
    const assinatura = createSign("RSA-SHA256")
        .update(`${cabecalho}.${declaracoes}`)
        .sign(conta.privateKey, "base64url");

    return `${cabecalho}.${declaracoes}.${assinatura}`;
}

/**
 * Monta o corpo da mensagem do FCM. No FCM, os valores de `data` precisam ser
 * texto, então os parâmetros da tela vão como JSON.
 */
export function montarMensagem(token, aviso) {
    return {
        message: {
            token,
            notification: { title: aviso.titulo, body: aviso.texto },
            data: {
                tela: aviso.destino?.tela ?? "Home",
                params: JSON.stringify(aviso.destino?.params ?? {}),
            },
            android: {
                priority: "HIGH",
                notification: { channel_id: "avisos", sound: "default" },
            },
        },
    };
}

/** true quando o FCM diz que o token não existe mais (app desinstalado etc.). */
function tokenInvalido(status, corpo) {
    const codigo = JSON.stringify(corpo ?? {});

    return status === 404 || codigo.includes("UNREGISTERED") || (status === 400 && codigo.includes("registration token"));
}

/**
 * @param {{ conta: ReturnType<typeof lerContaDeServico>, buscar?: typeof fetch, agora?: () => number }} opcoes
 */
export function criarClienteFcm({ conta, buscar = fetch, agora = () => Date.now() }) {
    let acesso = null;

    async function tokenDeAcesso() {
        if (acesso !== null && acesso.validoAte > agora()) {
            return acesso.token;
        }

        const resposta = await buscar(conta.tokenUri, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
                assertion: montarJwt(conta, Math.floor(agora() / 1000)),
            }).toString(),
            signal: AbortSignal.timeout(TEMPO_LIMITE),
        });

        if (!resposta.ok) {
            throw new Error(`O Google recusou a conta de serviço (HTTP ${resposta.status}).`);
        }

        const corpo = await resposta.json();

        // Renova um minuto antes de vencer.
        acesso = { token: corpo.access_token, validoAte: agora() + (corpo.expires_in - 60) * 1000 };

        return acesso.token;
    }

    return {
        /** Envia um aviso para um aparelho. Nunca lança: devolve o resultado. */
        async enviar(token, aviso) {
            try {
                const resposta = await buscar(
                    `https://fcm.googleapis.com/v1/projects/${conta.projectId}/messages:send`,
                    {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${await tokenDeAcesso()}`,
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify(montarMensagem(token, aviso)),
                        signal: AbortSignal.timeout(TEMPO_LIMITE),
                    }
                );

                if (resposta.ok) {
                    return { ok: true, invalido: false, erro: null };
                }

                const corpo = await resposta.json().catch(() => null);

                return {
                    ok: false,
                    invalido: tokenInvalido(resposta.status, corpo),
                    erro: `FCM respondeu ${resposta.status}`,
                };
            } catch (erro) {
                return { ok: false, invalido: false, erro: erro instanceof Error ? erro.message : String(erro) };
            }
        },
    };
}
