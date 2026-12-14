# Etapa 11 — Feedback ao usuário, notificações push e versão de produção

## Resumo

Três frentes, todas ligadas às últimas aulas:

1. **Feedback** (aulas 10 e 13): vibração curta nas ações e carregamento em
   forma de "esqueleto" em vez de uma roda girando.
2. **Notificações push** (aula 21): o servidor avisa o celular, mesmo com o app
   fechado, sobre contas que vencem, dia do pagamento e treino do dia. Tocar na
   notificação abre a tela certa.
3. **Versão de produção** (aula 25): APK de release instalável, com o endereço
   do servidor configurável dentro do app.

```
src/device/vibracao.ts                   NOVO  vibrar("leve" | "selecao" | "sucesso" | "aviso" | "erro")
src/components/alerta.ts                 NOVO  alertar(): Alert.alert + vibração (usado em todas as telas)
src/components/Carregando.tsx            MUDOU esqueleto pulsando (driver nativo, respeita "reduzir movimento")
src/hooks/useMensagem.ts                 MUDOU mensagem de sucesso também vibra
src/components/RadialMenu.tsx            MUDOU toque leve ao abrir/fechar, toque de seleção ao girar
src/notifications/push.ts                NOVO  permissão, canal, token do FCM, registro e toques
src/api/notificacoes.ts                  NOVO  chamadas do push no backend
src/api/config.ts                        MUDOU endereço do servidor trocável em tempo de execução
src/api/servidor.ts                      NOVO  teste de conexão (/api/health)
src/storage/servidor.ts                  NOVO  endereço salvo no aparelho
src/components/ConfigurarServidor.tsx    NOVO  seção "Servidor" do Perfil
src/components/ConfigurarNotificacoes.tsx NOVO seção "Notificações" do Perfil
App.tsx                                  MUDOU carrega o endereço salvo; registra o push; trata toques
app.json / app.config.js                 MUDOU pacote com.myhub.app, HTTP na rede local, Firebase opcional

server/push/fcm.js                       NOVO  cliente do Firebase Cloud Messaging (JWT RS256 com node:crypto)
server/push/notificador.js               NOVO  envia para todos os aparelhos e limpa tokens mortos
server/push/avisos.js                    NOVO  avisos do dia (função pura)
server/push/agendador.js                 NOVO  tarefa em segundo plano (a cada 15 min, a partir das 8h)
server/repositorios/dispositivos.js      NOVO  aparelhos e avisos já enviados
server/rotas/notificacoes.js             NOVO  /api/dispositivos e /api/notificacoes/*
server/enviar-push.js                    NOVO  npm run push (dispara pelo terminal)
```

## 1. Feedback

### Vibração (feedback háptico)

A aula 13 lista três tipos de retorno: visual, tátil e sonoro. O app já tinha o
visual (faixas de sucesso/erro, botões que mudam de estado); agora tem também o
tátil, com o `expo-haptics`. Tudo passa por **uma função**, `vibrar(tipo)`, em
`src/device/vibracao.ts`:

| Tipo | Quando | Onde no código |
|---|---|---|
| `leve` | abrir/fechar o menu circular | `RadialMenu.tsx` |
| `selecao` | girar o menu (cada encaixe), tocar num dia do calendário, filtro da legenda, filtro de categoria, dia do treino | `RadialMenu`, `Calendar`, `Finances`, `Exercise` |
| `sucesso` | toda mensagem de sucesso ("Conta salva.", "Importado...") | `useMensagem.ts` |
| `aviso` | pedido de confirmação destrutiva ("Apagar?") | `alerta.ts` |
| `erro` | formulário inválido e falhas do servidor | `alerta.ts` |

Decisões:

- **Regra num lugar só.** As telas não chamam `Alert.alert` direto: chamam
  `alertar()`, que decide a vibração pelo tipo do alerta (com botões =
  confirmação = aviso; sem botões = erro). Assim, nenhuma tela esquece de
  vibrar, e mudar a regra é mexer em um arquivo.
- **A vibração reforça, nunca substitui.** Toda ação que vibra também muda algo
  na tela. Por isso `vibrar` nunca lança erro: aparelho sem motor de vibração
  só perde o reforço.

### Carregamento em esqueleto (skeleton screen)

A aula 10 compara a roda girando (que chama atenção para a espera) com o
esqueleto (que já mostra o formato do conteúdo). O `Carregando` agora desenha
cartões cinzas pulsando, no formato dos cartões reais.

- A animação usa `useNativeDriver: true` (opacidade roda na thread de UI, não
  na de JavaScript — aula 24) e é **parada ao desmontar** (evita vazamento).
- Quem ativou "reduzir movimento" no Android vê os cartões parados.
- Para leitor de tela, o bloco é um `progressbar` com o texto ("Buscando as
  contas...").

## 2. Notificações push

### Arquitetura (a mesma da aula 21)

```
 celular                       servidor (Node)                   Google
 ───────                       ───────────────                   ──────
 1. pede permissão
 2. pega o token do FCM ───────► POST /api/dispositivos  (guarda o token)
                                 3. agendador (8h+), ou botão/terminal
                                 4. assina JWT com a conta de serviço ──► OAuth2 → token de acesso
                                 5. POST messages:send ──────────────────► FCM
 6. Android mostra o aviso ◄──────────────────────────────────────────── (canal do próprio Android)
 7. toque → abre a tela certa (dados: tela + params)
```

- O celular **não** fica perguntando ao servidor se há novidade (polling
  gasta bateria). O Android mantém um canal único com o Google, e o servidor
  empurra a mensagem por ele.
- O servidor fala com o FCM pela **API HTTP v1**. A autenticação é um JWT
  assinado com RS256 pela chave privada da conta de serviço, feito com o
  `node:crypto` — o backend continua com **zero dependências**.
- O token de acesso do Google vale 1 hora e fica em memória até perto de
  vencer. Tokens de aparelho que o FCM diz não existirem mais (app
  desinstalado) são apagados do banco.

### O que é avisado

`server/push/avisos.js` monta os avisos do dia (função pura, testada sem banco):

| Aviso | Exemplo | Toque abre |
|---|---|---|
| Dia do pagamento | "Hoje é dia do pagamento — Sua renda de R$ 4.500,00 deve cair hoje." | Finanças |
| Conta que vence hoje ou amanhã | "Aluguel vence amanhã — R$ 1.350,00 · Moradia" | Contas fixas, com a conta destacada |
| Treino do dia | "Treino de hoje — Supino reto, Remada curvada" | Treino |

Lembretes **não** vão por push: eles já são notificações locais agendadas no
próprio aparelho, e mandar de novo duplicaria o aviso. (Tocar numa notificação
de lembrete agora também abre a tela de Lembretes.)

O agendador (`server/push/agendador.js`) roda a cada 15 minutos a partir de
`HORA_DOS_AVISOS` (padrão 8h) e anota cada aviso enviado na tabela
`avisos_enviados`, para não repetir no mesmo dia. Um aviso só conta como
enviado se chegou em pelo menos um aparelho.

### Tocar na notificação

A mensagem leva `data: { tela, params }`. O app (`ouvirToquesNasNotificacoes`)
trata os dois casos: notificação tocada com o app aberto/em segundo plano e
notificação que **abriu** o app fechado. `destinoDaNotificacao` só aceita
telas de uma lista fixa; qualquer outra coisa abre o Início — dados de uma
notificação não podem levar o app a um estado inválido.

### Onde o push não funciona

No **Expo Go do Android** o push não existe (o Expo removeu no SDK 53). O app
detecta isso e a seção Notificações do Perfil explica: "use o app instalado
(APK)". O resto do app funciona igual.

### Endpoints novos

| Método | Caminho | Corpo / resposta |
|---|---|---|
| POST | `/api/dispositivos` | `{ token, plataforma: "android" \| "ios" }` → 201 |
| DELETE | `/api/dispositivos` | `{ token }` → 204 (token no corpo, não na URL, que vai para o log) |
| GET | `/api/notificacoes` | `{ configurado, dispositivos }` |
| POST | `/api/notificacoes/teste` | `{ enviados, falhas, removidos }`; 503 sem Firebase; 409 sem aparelho |
| POST | `/api/notificacoes/avisos-do-dia` | `{ avisos, enviados, falhas }` (reenvia mesmo os já enviados) |

### Segurança

- A chave da conta de serviço fica num arquivo **fora do Git**
  (`server/certs/`, já ignorado), apontado por `FIREBASE_SERVICE_ACCOUNT` no
  `server/.env`. Ela nunca é escrita em log.
- O `google-services.json` do app também está no `.gitignore`.
- O log do servidor registra o motivo de uma falha de envio, nunca o token do
  aparelho.

## 3. Versão de produção (APK)

- **Pacote**: `com.myhub.app`, nome "MyHub".
- **Endereço do servidor dentro do app** (Perfil → Servidor). No APK não existe
  Metro para descobrir o IP do computador, e o IP muda de uma rede para outra.
  A pessoa digita só o IP (`192.168.0.10` vira `http://192.168.0.10:3333`), o
  app testa em `/api/health` e salva no aparelho. Não é preciso gerar outro APK.
  Ao trocar de servidor, o aparelho se registra de novo para o push.
- **HTTP na rede local**: o Android bloqueia HTTP em builds de release. O
  `expo-build-properties` libera (`usesCleartextTraffic`), mas a regra do app
  (`avaliarUrl`, Etapa 8) continua valendo: HTTP só para endereços locais,
  internet só por HTTPS.
- **Firebase opcional na build**: `app.config.js` só inclui o
  `google-services.json` se ele existir. Sem ele, o APK é gerado e funciona,
  só sem push.

### Como gerar o APK

```bash
npm run apk
```

O APK sai em `dist/MyHub.apk` (ignorado pelo Git). O script
(`scripts/gerar-apk.ps1`) faz o mesmo que
`npx expo prebuild -p android --clean` + `cd android` + `gradlew assembleRelease`,
com dois cuidados descobertos na prática:

- **Caminho curto.** No Windows, com o projeto numa pasta de caminho longo e
  com espaços, o CMake das partes nativas (expo-modules-core, reanimated) entra
  em loop: "build.ninja still dirty after 100 tries". Uma unidade `subst` não
  resolve, porque o Node converte o caminho de volta. O script copia o projeto
  para `D:\myhub-build` (sem `server/data`, onde ficam os bancos) e compila lá.
- **Só as arquiteturas usadas**: `arm64-v8a` (celular) e `x86_64` (emulador),
  o que corta bastante o tempo da build.

A pasta `android/` é gerada (está no `.gitignore`); a fonte da verdade continua sendo
o `app.json`/`app.config.js`. A build de release é assinada com a chave de
depuração do template do Expo — suficiente para instalar no celular, não para
publicar na Play Store (lá seria preciso um keystore próprio, guardado fora do
Git, e o formato AAB).

### Configurar o Firebase (uma vez)

1. Em console.firebase.google.com, criar um projeto.
2. Adicionar um app **Android** com o pacote `com.myhub.app` e baixar o
   `google-services.json` para a raiz do projeto.
3. Em Configurações do projeto → Contas de serviço → **Gerar nova chave
   privada**. Salvar como `server/certs/firebase.json`.
4. No `server/.env`: `FIREBASE_SERVICE_ACCOUNT=server/certs/firebase.json`.
5. Gerar o APK de novo (o `google-services.json` entra na build).

## Testes

| Arquivo | O que cobre |
|---|---|
| `server/__tests__/push.test.js` | JWT verificado com a chave pública, corpo da mensagem, cache do token de acesso, token inválido x falha temporária, leitura da conta de serviço, avisos do dia (pagamento, contas de hoje/amanhã, dia 31 em fevereiro, treino), envio sem repetir, agendador respeitando a hora, rotas (validação, 503, 409, envio) |
| `src/notifications/__tests__/push.test.ts` | destino da notificação (válido, estranho, JSON quebrado), ativação (canal, token, registro), permissão negada, sem pedir na abertura, falha do Firebase e do servidor, Expo Go e web, toques (abertura e depois) |
| `src/device/__tests__/vibracao.test.ts` | cada tipo de vibração, aparelho sem vibração, regra do `alertar` |
| `src/components/__tests__/Carregando.test.tsx` | texto acessível e "reduzir movimento" |
| `src/components/__tests__/ConfigurarServidor.test.tsx` | testar e salvar, endereço lembrado ao reabrir, voltar ao padrão, endereço inválido, salvar mesmo sem resposta |
| `src/components/__tests__/ConfigurarNotificacoes.test.tsx` | estado do servidor, ativar, teste, avisos, falhas, Expo Go |
| `src/api/__tests__/config.test.ts`, `notificacoes.test.ts` | endereço trocável, normalização do IP digitado, endpoints, teste de conexão |
