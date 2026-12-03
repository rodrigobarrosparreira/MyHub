# Etapa 8 — Segurança, testes e qualidade de código

## Resumo

| Item | Solução adotada |
|---|---|
| Informações sensíveis | Nada sensível no código: configuração por variáveis de ambiente (`.env`, ignorado pelo Git) com `.env.example` sem valores |
| Comunicação segura | BrasilAPI só por HTTPS (checado em código); o app **recusa** HTTP fora da rede local; backend pode subir em HTTPS (TLS) e envia cabeçalhos de segurança |
| Tokens / credenciais | Token de acesso opcional ao backend (`Authorization: Bearer`), comparado em tempo constante, nunca em URL nem em log |
| Testes do app | **Jest + React Native Testing Library** — 205 testes (unidade, componentes, telas e estado global) |
| Testes do backend | **`node:test`** (executor nativo do Node) — 35 testes (unidade + integração HTTP com banco em memória) |
| Cobertura | App: **91,7 % de linhas** · Backend: **98,7 % de linhas** (mínimo exigido pelo projeto: 70 %, configurado para falhar abaixo disso) |
| Análise estática | **ESLint 9** (`eslint-config-expo` + regras do projeto) e **TypeScript `strict`** (`tsc --noEmit`) |
| Organização | Regras de negócio extraídas das telas para `src/dominio/`, reducers separados, formatação centralizada em `src/utils/`, backend dividido em `config` / `seguranca` / `app` / `index` |

Arquivos criados ou alterados nesta etapa:

```
.env.example                         variáveis do app (sem valores)
server/.env.example                  variáveis do backend (sem valores)
.gitignore                           .env, certificados e coverage/ fora do Git
eslint.config.js                     configuração do ESLint
jest.config.js / jest.setup.js       configuração dos testes do app (limite de 70%)
tsconfig.json                        strict + noUnusedLocals/Parameters + tipos do Jest
package.json                         scripts lint, typecheck, test, test:coverage, test:server, quality

src/api/seguranca.ts                 NOVO  regra HTTPS x rede local (avaliarUrl, exigirHttps)
src/api/credenciais.ts               NOVO  leitura do token e cabeçalho Authorization
src/api/config.ts                    funções puras + checagem de segurança do endereço
src/api/http.ts                      recusa URL insegura, envia token, trata 401
src/api/feriados.ts                  HTTPS garantido e validação do ano antes da URL
src/api/exercicios.ts, lembretes.ts  ids codificados na URL (encodeURIComponent)

src/dominio/                         NOVO  regras de negócio puras (sem React, sem rede)
  resultado.ts                       tipo Resultado<T> (ok/falha)
  lembretes.ts                       validação, ordenação, pendentes, próximo lembrete
  registros.ts                       validação de peso/séries/repetições, diferença de peso
  exercicios.ts                      validação do nome, último registro
  feriados.ts                        data local do feriado, filtro, lembrete do feriado
  perfil.ts                          iniciais, saudação, mensagem para cada resultado da câmera
src/utils/formatacao.ts              NOVO  data/hora, plural, leitura de número
src/state/lembretesReducer.ts        NOVO  reducer dos lembretes (antes dentro do Context)
src/state/perfilReducer.ts           NOVO  reducer do perfil (antes dentro do Context)
src/screens/*.tsx                    usam o domínio; correções apontadas pelo lint; acessibilidade
src/components/Avatar.tsx            sem setState dentro de useEffect

server/config.js                     NOVO  configuração por ambiente + leitura do server/.env
server/seguranca.js                  NOVO  token Bearer, comparação em tempo constante, cabeçalhos
server/app.js                        NOVO  roteamento (separado para ser testado)
server/index.js                      só sobe o servidor (HTTP ou HTTPS)
server/db.js                         caminho do banco configurável (DB_PATH)

src/**/__tests__/*.test.ts(x)        28 arquivos de teste do app
server/__tests__/*.test.js           3 arquivos de teste do backend
docs/resultados/                     saída completa das execuções (testes, cobertura, lint)
```

---

## 1. Informações sensíveis e como são protegidas

Levantamento do que existe no projeto:

| Informação | Onde aparece | Como é protegida |
|---|---|---|
| **Token de acesso ao backend** (`API_TOKEN` / `EXPO_PUBLIC_API_TOKEN`) | servidor e app | Vem de variável de ambiente (`server/.env` e `.env`), arquivos **ignorados pelo Git**. Trafega só no cabeçalho `Authorization`. Nunca é impresso no log nem mostrado na tela. Ver seção 3. |
| **Certificado e chave privada TLS** | servidor (opcional, para HTTPS) | Os arquivos ficam fora do repositório (`server/certs/`, `*.pem`, `*.key`, `*.crt` no `.gitignore`). O código só recebe o **caminho** por `TLS_CERT_FILE` / `TLS_KEY_FILE`. |
| **Endereço do backend** (`EXPO_PUBLIC_API_URL`) | app | Não é segredo, mas é configuração de ambiente: vem do `.env`, não do código. |
| **Banco de dados** (`server/data/myhub.db`) | servidor | Ignorado pelo Git desde a Etapa 5. Os testes usam banco em memória (`DB_PATH=:memory:`) e nunca tocam no arquivo real. |
| **Dados pessoais do usuário** (nome, foto, lembretes) | aparelho e servidor | Foto fica na pasta **privada** do app (`expo-file-system`, `Paths.document`), nome no AsyncStorage do próprio app. Respostas da API com dados do usuário levam `Cache-Control: no-store`. |
| **URL da BrasilAPI** | `src/api/feriados.ts` | É endereço **público** de serviço **sem chave**: pode ficar no código. O que se garante é que seja HTTPS (`exigirHttps`). |

O que **não** existe no repositório (conferido com `git ls-files`): arquivos `.env`, chaves, certificados, senhas ou tokens. Os únicos "tokens" escritos em código são valores fictícios dentro dos testes (`token-de-teste-0123456789abcdef`), que não dão acesso a nada.

Arquivos de exemplo versionados, **sem valores**:

```ini
# .env.example (app)
EXPO_PUBLIC_API_URL=
EXPO_PUBLIC_API_TOKEN=
```

```ini
# server/.env.example (backend)
PORT=3333
HOST=0.0.0.0
API_TOKEN=
CORS_ORIGIN=*
TLS_CERT_FILE=
TLS_KEY_FILE=
DB_PATH=
```

Regras adicionadas ao `.gitignore`:

```gitignore
.env
.env.*
!.env.example
server/certs/
*.crt
coverage/
```

O backend lê o `server/.env` com o leitor **nativo** do Node (`process.loadEnvFile`), mantendo a regra do projeto de não ter dependências externas no servidor. Variáveis já definidas no ambiente têm prioridade sobre o arquivo.

---

## 2. Estratégia de comunicação segura

O app fala com dois servidores, e cada um tem uma regra:

### 2.1 BrasilAPI (serviço externo)

- A URL base passa por `exigirHttps()` na carga do módulo (`src/api/feriados.ts`). Se alguém trocar por `http://`, o app falha logo na abertura, em vez de passar a mandar requisições em texto puro.
- O ano escolhido é validado (inteiro entre 1900 e 2199) **antes** de entrar na URL.
- A resposta é tratada como não confiável: o formato de cada item é conferido (`pareceFeriado`) antes de virar dado do app.

### 2.2 Backend do projeto

Toda requisição passa pela checagem de `src/api/seguranca.ts`:

| Endereço | Resultado |
|---|---|
| `https://...` (qualquer host) | permitido, conexão segura |
| `http://` + rede local (`localhost`, `127.x`, `10.x`, `172.16–31.x`, `192.168.x`, `*.local`) | permitido — é o cenário de desenvolvimento com Expo Go e o servidor no computador |
| `http://` + qualquer outro host | **recusado**: a requisição nem sai do aparelho e a tela mostra o motivo |

```ts
// src/api/http.ts
if (!SEGURANCA_DA_API.permitida) {
    throw new ErroDeApi(SEGURANCA_DA_API.motivo ?? "Endereço do servidor recusado.", null, false);
}
```

O rodapé da tela Início mostra qual tipo de conexão está em uso (`· HTTPS` ou `· rede local (HTTP)`).

No servidor:

- **HTTPS opcional**: com `TLS_CERT_FILE` e `TLS_KEY_FILE` definidos, `server/index.js` sobe com `node:https` em vez de `node:http`. Sem eles, avisa no terminal que está em HTTP e que isso é só para rede local.
- **Cabeçalhos de segurança** em toda resposta (`server/seguranca.js`):
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`;
  - `Cache-Control: no-store` (dados do usuário não ficam em cache intermediário);
  - `Strict-Transport-Security` quando está em HTTPS;
  - CORS configurável por `CORS_ORIGIN` (o app mobile não usa CORS; isto vale para navegador).
- **Erros internos** (500) devolvem mensagem genérica; o detalhe e o stack trace ficam só no terminal do servidor.
- Limites que já existiam e continuam: corpo de no máximo 100 KB (413), validação de todos os campos (400), SQL sempre com parâmetros (`?`), nunca concatenado.

Para gerar um certificado de teste (autoassinado) e subir em HTTPS:

```bash
mkdir -p server/certs
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout server/certs/key.pem -out server/certs/cert.pem -subj "/CN=localhost"
# em server/.env:
#   TLS_CERT_FILE=server/certs/cert.pem
#   TLS_KEY_FILE=server/certs/key.pem
```

> Certificado autoassinado serve para testar o servidor (ex.: `curl -k`). Um celular só confia em certificado emitido por autoridade reconhecida — em produção, o backend ficaria atrás de um domínio com certificado válido (Let's Encrypt, ou o HTTPS do serviço de hospedagem), e o `EXPO_PUBLIC_API_URL` apontaria para esse `https://`.

---

## 3. Armazenamento e utilização de tokens e credenciais

O app **não tem login de usuário**, então não há senha nem token de sessão por pessoa. O que existe é um **token de acesso ao backend**, opcional, para que só o app do projeto consiga usar a API na rede.

### Fluxo

```
server/.env            API_TOKEN=<valor gerado>          (fora do Git)
.env (app)             EXPO_PUBLIC_API_TOKEN=<mesmo valor> (fora do Git)

App ── GET /api/lembretes ──────────────────────────────▶ Servidor
       Authorization: Bearer <token>                      exigirToken():
                                                            extrai o Bearer
                                                            compara em tempo constante
                                                          ◀── 200 (ou 401)
```

### Regras seguidas

| Regra | Onde |
|---|---|
| O token nunca é escrito no código | vem de `process.env` (`src/api/credenciais.ts`, `server/config.js`) |
| Viaja só no cabeçalho `Authorization`, **nunca na URL** (URLs aparecem em logs de proxy e servidor) | `cabecalhosDeAutenticacao()`; teste `envia corpo JSON e o token no cabeçalho (nunca na URL)` |
| Não aparece no log do servidor | o log registra só método, caminho e status; teste `o token nunca aparece no log do servidor` |
| Comparação em **tempo constante** | `tokenConfere()` faz SHA-256 dos dois lados e usa `crypto.timingSafeEqual` — uma comparação com `===` pararia no primeiro caractere diferente e o tempo de resposta revelaria quanto do token foi acertado |
| Token fraco é recusado | `lerConfiguracao()` exige pelo menos 16 caracteres e sugere o comando para gerar um aleatório |
| Resposta 401 padronizada | `WWW-Authenticate: Bearer`, mensagem sem detalhar o que estava errado |
| `/api/health` continua pública | não devolve dado do usuário; serve para testar se o servidor está no ar |

Sem `API_TOKEN` definido o servidor funciona em **modo aberto** (como nas etapas anteriores) e avisa no terminal que isso só é aceitável em desenvolvimento.

Gerar um token:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Limitação conhecida (e próximo passo)

Variáveis `EXPO_PUBLIC_*` são **embutidas no bundle** do app. Quem tiver o arquivo do aplicativo consegue extrair o token. Por isso ele foi tratado como **chave de acesso do app à API** (impede uso casual da API por outros dispositivos da rede), e não como segredo de usuário. Se o app passar a ter contas, o caminho correto é: login no backend → token de sessão por usuário, com expiração → guardado no aparelho com **`expo-secure-store`** (Keychain no iOS, Keystore no Android), e não no AsyncStorage, que não é criptografado.

---

## 4. Testes automatizados desenvolvidos

### 4.1 Ferramentas

| Parte | Ferramenta | Por quê |
|---|---|---|
| App — unidade | **Jest** (preset `jest-expo`) | padrão do React Native / Expo; já transforma TypeScript e simula os módulos nativos |
| App — componentes e telas | **React Native Testing Library** (v14) | monta o componente em memória e interage como o usuário (`render`, `fireEvent.press`, `getByText`, `getByLabelText`) |
| Backend | **`node:test`** + `node:assert` | executor nativo do Node: mantém o `server/` sem nenhuma dependência |

### 4.2 Organização (pirâmide de testes)

```
            ┌───────────────┐
            │  E2E (fora)   │  menu circular com gestos/animação — verificado manualmente
          ┌─┴───────────────┴─┐
          │   Componentes /   │  telas, Avatar, Aviso, estado global com providers reais
          │   integração      │  API do backend via HTTP real em porta aleatória
        ┌─┴───────────────────┴─┐
        │       Unidade          │  domínio, formatação, segurança, reducers, cliente HTTP,
        │                        │  storage, câmera/notificações (mocks), validação do servidor
        └────────────────────────┘
```

Todos os testes seguem o padrão **Arrange / Act / Assert** e são **determinísticos**: nada depende de internet, de servidor rodando, do relógio ou do fuso da máquina (datas são montadas no fuso local e as funções de domínio recebem `agora` por parâmetro).

**Mocks (dublês)** usados para isolar o mundo externo:

| Dependência real | Dublê |
|---|---|
| `fetch` (backend e BrasilAPI) | `jest.fn()` com respostas simuladas (200, 204, 400, 401, 404, 500, falha de rede) |
| AsyncStorage | mock oficial em memória da biblioteca (`jest.setup.js`) |
| `expo-image-picker` / `expo-file-system` | objetos falsos com permissões, câmera, cópia e exclusão de arquivo controláveis |
| `expo-notifications` | funções falsas de permissão/agendamento/cancelamento |
| Módulos `src/api/*` e `src/state` nas telas | `jest.mock` — a tela é testada sem rede e sem provider |
| Banco SQLite do backend | `DB_PATH=":memory:"` |
| `@expo/vector-icons`, `DateTimePicker`, `useFocusEffect` | componentes simples (`jest.setup.js`) |

### 4.3 Arquivos e módulos testados

**Aplicativo** (`npm test`)

| Módulo testado | Arquivo de teste | Tipo | O que verifica |
|---|---|---|---|
| `src/dominio/lembretes.ts` | `src/dominio/__tests__/lembretes.test.ts` | unidade | título obrigatório/limite, data no futuro, ordenação, pendentes, próximo lembrete, plural |
| `src/dominio/registros.ts` | `src/dominio/__tests__/registros.test.ts` | unidade | conversão com vírgula, campos vazios, não numéricos, zero/negativo, inteiros, limites; diferença de peso |
| `src/dominio/exercicios.ts` | `src/dominio/__tests__/exercicios.test.ts` | unidade | nome do exercício, "Último: ..." / "Sem registros", plural |
| `src/dominio/feriados.ts` | `src/dominio/__tests__/feriados.test.ts` | unidade | data local sem cair no dia anterior, dia da semana, filtro de próximos, feriado passado |
| `src/dominio/perfil.ts` | `src/dominio/__tests__/perfil.test.ts` | unidade | iniciais, saudação, mensagem para cada resultado da câmera |
| `src/utils/formatacao.ts` | `src/utils/__tests__/formatacao.test.ts` | unidade | data/hora pt-BR, plural regular e irregular, leitura de número |
| `src/state/*Reducer.ts` | `src/state/__tests__/reducers.test.ts` | unidade | todas as transições dos dois reducers |
| `src/api/seguranca.ts` | `src/api/__tests__/seguranca.test.ts` | unidade | hosts locais x públicos, HTTPS, HTTP recusado, URL malformada |
| `src/api/config.ts` | `src/api/__tests__/config.test.ts` | unidade | IP do Metro, URL configurada, checagem na carga do módulo |
| `src/api/credenciais.ts` | `src/api/__tests__/credenciais.test.ts` | unidade | leitura do token, cabeçalho Bearer |
| `src/api/http.ts`, `exercicios.ts`, `lembretes.ts`, `resumo.ts` | `src/api/__tests__/http.test.ts` | unidade (mock de `fetch`) | método/caminho/cabeçalhos, token fora da URL, 204, erros 400/401/500, falha de rede, URL insegura não chama a rede |
| `src/api/feriados.ts` | `src/api/__tests__/feriados.test.ts` | unidade (mock de `fetch`) | HTTPS, filtro de itens inválidos, ano inválido, erros da BrasilAPI, sem internet |
| `src/storage/*.ts` | `src/storage/__tests__/storage.test.ts` | unidade (mock AsyncStorage) | gravar/ler cache e perfil, conteúdo corrompido |
| `src/hooks/useMensagem.ts` | `src/hooks/__tests__/useMensagem.test.tsx` | unidade (timers falsos) | some após a duração, reinicia o relógio, limpa ao desmontar |
| `src/device/fotos.ts` | `src/device/__tests__/fotos.test.ts`, `fotosIndisponivel.test.ts` | unidade (mocks nativos) | câmera e galeria, permissão negada, cancelado, cópia que falha, só apaga arquivo do app, ambiente sem módulo |
| `src/notifications/lembretes.ts` | `src/notifications/__tests__/lembretes.test.ts` | unidade (mock) | permissão, agendar, cancelar; Expo Go no Android sem notificações |
| `src/navigation/navigationRef.ts` | `src/navigation/__tests__/navigationRef.test.ts` | unidade | só navega quando a navegação está pronta |
| `src/components/Aviso.tsx` | `src/components/__tests__/Aviso.test.tsx` | componente | texto, botão opcional, toque chama a função, texto do botão |
| `src/components/Avatar.tsx`, `Carregando.tsx` | `src/components/__tests__/Avatar.test.tsx` | componente | iniciais, foto, falha da imagem volta para iniciais |
| `src/state/LembretesContext.tsx`, `PerfilContext.tsx`, `index.tsx` | `src/state/__tests__/contextos.test.tsx` | integração | providers reais: servidor/cache, adicionar + notificação, cancelar notificação se o servidor recusar, concluir/reabrir/apagar, perfil e foto |
| `src/screens/Reminders.tsx` | `src/screens/__tests__/Reminders.test.tsx` | componente (tela) | validação, criar, seletor de data/hora, concluir, apagar com confirmação, erros, sem conexão |
| `src/screens/Gym.tsx` | `src/screens/__tests__/Gym.test.tsx` | componente (tela) | lista + cache, sem servidor, validação, criar, renomear, cancelar, abrir detalhe, apagar, erros |
| `src/screens/Exercise.tsx` | `src/screens/__tests__/Exercise.test.tsx` | componente (tela) | histórico e diferença de peso, cache, validação, registrar, editar, apagar, erros |
| `src/screens/Holidays.tsx` | `src/screens/__tests__/Holidays.test.tsx` | componente (tela) | filtro, troca de ano, erro e "tentar novamente", criar lembrete do feriado, feriado passado |
| `src/screens/Home.tsx` | `src/screens/__tests__/Home.test.tsx` | componente (tela) | saudação, cartões, plural, erro do servidor, navegação |
| `src/screens/Profile.tsx` | `src/screens/__tests__/Profile.test.tsx` | componente (tela) | carregando, salvar/apagar nome, câmera ok, permissão bloqueada → ajustes, cancelado, sem câmera, remover foto |
| `src/screens/Health.tsx` | `src/screens/__tests__/Health.test.tsx` | componente (tela) | navegação para Treino |

**Backend** (`npm run test:server`)

| Módulo testado | Arquivo de teste | Tipo | O que verifica |
|---|---|---|---|
| `server/validacao.js` | `server/__tests__/validacao.test.js` | unidade | todas as funções de validação, mensagens e status 400 |
| `server/seguranca.js`, `server/config.js` | `server/__tests__/seguranca.test.js` | unidade | extração do Bearer, comparação, 401, cabeçalhos/HSTS, padrões e erros de configuração, leitura do `.env` |
| `server/app.js`, `rotas/*`, `repositorios/*`, `http.js`, `db.js` | `server/__tests__/api.test.js` | integração (HTTP real + SQLite em memória) | 401 sem token, token fora do log, cabeçalhos, OPTIONS, 404/405, JSON inválido, 413, CRUD completo de exercícios/registros/lembretes, resumo, data no passado |

### 4.4 Exemplos

**Teste de unidade** — regra pura, sem tela e sem rede (`src/dominio/__tests__/registros.test.ts`):

```ts
test("converte os textos em números (aceitando vírgula no peso)", () => {
    expect(validarRegistro({ peso: "42,5", series: "3", repeticoes: "12" })).toEqual({
        ok: true,
        valor: { peso: 42.5, series: 3, repeticoes: 12 },
    });
});

test.each([
    [{ peso: "", series: "3", repeticoes: "10" }, "Preencha peso, séries e repetições."],
    [{ peso: "10", series: "2.5", repeticoes: "10" }, "Séries e repetições precisam ser números inteiros."],
])("recusa %o", (formulario, mensagem) => {
    expect(validarRegistro(formulario)).toEqual({ ok: false, mensagem });
});
```

**Teste de componente** — padrão AAA com toque simulado (`src/components/__tests__/Aviso.test.tsx`):

```tsx
test("chama aoTentarNovamente ao tocar no botão", async () => {
    // Arrange
    const aoTentarNovamente = jest.fn();
    await render(<Aviso tipo="erro" texto="Falhou" aoTentarNovamente={aoTentarNovamente} />);

    // Act
    await fireEvent.press(screen.getByText("Tentar novamente"));

    // Assert
    expect(aoTentarNovamente).toHaveBeenCalledTimes(1);
});
```

**Teste de tela com mock** — o estado global é um dublê (`src/screens/__tests__/Reminders.test.tsx`):

```tsx
test("cria o lembrete com os dados limpos e mostra sucesso", async () => {
    const valor = estado();               // useLembretes() simulado
    await renderizar();

    await fireEvent.changeText(screen.getByPlaceholderText("Título (ex.: Tomar remédio)"), "  Remédio ");
    await fireEvent.changeText(screen.getByPlaceholderText("Detalhes (opcional)"), " 1 comprimido ");
    await fireEvent.press(screen.getByText("Adicionar lembrete"));

    await waitFor(() => expect(screen.getByText("Lembrete salvo no servidor.")).toBeOnTheScreen());
    expect(valor.adicionar).toHaveBeenCalledWith(
        expect.objectContaining({ titulo: "Remédio", texto: "1 comprimido" })
    );
});
```

**Teste de segurança no backend** — HTTP real, token errado (`server/__tests__/api.test.js`):

```js
test("rotas protegidas recusam sem token ou com token errado", async () => {
    const semToken = await chamar("/api/exercicios", { token: null });
    const tokenErrado = await chamar("/api/exercicios", { token: "errado" });

    assert.equal(semToken.status, 401);
    assert.equal(tokenErrado.status, 401);
    assert.match(semToken.cabecalhos.get("www-authenticate"), /Bearer/);
});
```

---

## 5. Resultado da execução dos testes

Execução de 03/12/2026, Node.js 24, Windows. A saída completa está em
[`docs/resultados/`](resultados/):

- [`etapa-08-testes-app.txt`](resultados/etapa-08-testes-app.txt) — lista de todos os testes do app e tabela de cobertura por arquivo;
- [`etapa-08-testes-servidor.txt`](resultados/etapa-08-testes-servidor.txt) — testes e cobertura do backend;
- [`etapa-08-lint.txt`](resultados/etapa-08-lint.txt) — ESLint e TypeScript.

### 5.1 Aplicativo — `npm run test:coverage`

```
Test Suites: 28 passed, 28 total
Tests:       205 passed, 205 total
Snapshots:   0 total
Time:        10.023 s

=============================== Coverage summary ===============================
Statements   : 91.65% ( 791/863 )
Branches     : 88.67% ( 470/530 )
Functions    : 90.94% ( 211/232 )
Lines        : 91.7% ( 774/844 )
================================================================================
```

Cobertura por pasta (`% Stmts | % Branch | % Funcs | % Lines`):

```
All files              |   91.65 |    88.67 |   90.94 |    91.7 |
 api                   |   98.52 |    99.08 |   94.11 |     100 |
 components            |   21.12 |    34.28 |   23.52 |   21.12 |   (RadialMenu.tsx 0%, demais 100%)
 device                |   96.87 |    93.47 |     100 |   96.87 |
 dominio               |     100 |      100 |     100 |     100 |
 hooks                 |     100 |      100 |     100 |     100 |
 navigation            |     100 |      100 |     100 |     100 |
 notifications         |   93.33 |    93.75 |     100 |   93.33 |
 screens               |   97.21 |    84.86 |   93.87 |   97.15 |
 state                 |      99 |     90.9 |     100 |   98.98 |
 storage               |     100 |      100 |     100 |     100 |
 types                 |     100 |      100 |     100 |     100 |
 utils                 |     100 |      100 |     100 |     100 |
```

A cobertura é medida sobre **todo o `src/`** (inclusive o que não foi testado), não só sobre os arquivos que têm teste. O limite de 70 % está em `jest.config.js` (`coverageThreshold`): abaixo disso o comando termina com erro.

### 5.2 Backend — `npm run test:server`

```
ℹ tests 35
ℹ suites 14
ℹ pass 35
ℹ fail 0

ℹ file            | line % | branch % | funcs % | uncovered lines
ℹ  app.js         |  97.12 |    76.19 |  100.00 | 88 100-101
ℹ  config.js      | 100.00 |    94.74 |  100.00 |
ℹ  db.js          |  96.61 |    33.33 |  100.00 | 20-21
ℹ  http.js        |  94.37 |    88.24 |   87.50 | 46 53-55
ℹ   repositorios/exercicios.js |  98.91 |    95.83 |  100.00 |
ℹ   repositorios/lembretes.js  |  98.00 |    81.25 |  100.00 |
ℹ   rotas/exercicios.js        | 100.00 |   100.00 |  100.00 |
ℹ   rotas/lembretes.js         | 100.00 |   100.00 |  100.00 |
ℹ   rotas/resumo.js            | 100.00 |   100.00 |  100.00 |
ℹ  seguranca.js   | 100.00 |   100.00 |  100.00 |
ℹ  validacao.js   | 100.00 |   100.00 |  100.00 |
ℹ all files       |  98.70 |    93.14 |   98.46 |
```

O script passa `--test-coverage-lines=70 --test-coverage-branches=70 --test-coverage-functions=70`, então também falha abaixo de 70 %.

### 5.3 O que ficou fora (e por quê)

- **`src/components/RadialMenu.tsx`** (0 %): o menu circular é feito de gestos (`react-native-gesture-handler`) e animações em worklets (`react-native-reanimated`), que rodam na thread de UI. Simular isso no Jest testaria o mock, não o comportamento. É o tipo de caso que a pirâmide coloca no topo (teste ponta a ponta no aparelho); foi verificado manualmente. Mesmo contando com ele, a cobertura do app fica acima de 90 %.
- **`App.tsx`** e **`server/index.js`**: só montam as peças (navegação / abrir a porta). A lógica que eles usavam foi movida para módulos testados (`server/app.js`, `server/config.js`, telas e providers).

---

## 6. Análise estática e lint

### 6.1 Ferramentas

| Ferramenta | Comando | Configuração |
|---|---|---|
| **ESLint 9** | `npm run lint` | `eslint.config.js` |
| **TypeScript** (checagem de tipos) | `npm run typecheck` | `tsconfig.json` |

**ESLint** parte do `eslint-config-expo` (configuração oficial do Expo: JavaScript/TypeScript, React, React Hooks e imports) e acrescenta regras do projeto:

| Regra | Motivo |
|---|---|
| `eqeqeq` | só `===`/`!==`, sem coerção de tipos |
| `no-eval`, `no-implied-eval`, `no-new-func` | proíbe executar texto como código |
| `@typescript-eslint/no-unused-vars` / `no-unused-vars` | código morto costuma ser resto de refatoração |
| `@typescript-eslint/no-explicit-any` (aviso) | `any` desliga a checagem de tipos |
| `no-console` (aviso, só no app) | `console.log` esquecido vaza informação no log do aparelho |
| `react-hooks/exhaustive-deps` (erro) | dependências de hooks completas, sem valores "velhos" em efeitos |
| `prefer-const` | deixa claro o que não muda |

O backend tem um bloco próprio (ambiente Node, ESM, `console` liberado para o log do servidor) e os testes outro (globais do Jest, `jest.mock` antes dos imports).

**TypeScript** passou a usar, além de `strict`, `noUnusedLocals`, `noUnusedParameters` e `noFallthroughCasesInSwitch`.

### 6.2 Problemas encontrados e corrigidos

A primeira execução do ESLint encontrou **6 erros e 11 avisos**. Todos foram resolvidos (hoje: 0 erros, 0 avisos — ver `docs/resultados/etapa-08-lint.txt`). Os erros mais importantes eram do tipo `react-hooks/set-state-in-effect`: alterar estado de forma síncrona dentro de um `useEffect`, o que provoca uma renderização extra e, em alguns casos, condição de corrida.

| Arquivo | Problema | Correção |
|---|---|---|
| `src/screens/Holidays.tsx` | o efeito ligava o "carregando" e disparava a busca; trocando de ano rápido, a resposta atrasada de um ano podia sobrescrever a lista do ano seguinte | o indicador é ligado por quem pede (troca de ano / tentar de novo); o efeito só busca e **descarta respostas de um ano que não é mais o atual** (`aindaValida`) |
| `src/screens/Exercise.tsx` | mesmo padrão no carregamento do histórico | o estado só muda no retorno da promessa; "tentar novamente" liga o indicador antes |
| `src/screens/Profile.tsx` | um efeito copiava o nome salvo para o campo depois que o perfil carregava | o formulário (`PerfilCarregado`) só é montado depois do carregamento, e o campo já nasce com o nome salvo |
| `src/components/Avatar.tsx` | efeito para "resetar" o estado de falha quando a foto mudava | guarda **qual** URI falhou; foto nova ⇒ `falhou` é `false` sem efeito nenhum |
| `App.tsx` | `react-native-gesture-handler` importado duas vezes; `React` importado sem uso (apontado pelo `tsc`) | um import só, no topo |
| `src/device/fotos.ts`, `src/notifications/lembretes.ts` | `require()` em vez de `import` | mantido **de propósito** (o módulo nativo pode não existir no ambiente) e marcado com comentário explicando a exceção |

---

## 7. Organização do código e separação de responsabilidades

### 7.1 Regras de negócio fora das telas — `src/dominio/`

Antes, cada tela misturava três coisas: desenhar, chamar a API e decidir regras (validar formulário, calcular diferença de peso, montar o texto do lembrete do feriado...). As regras foram extraídas para funções puras, organizadas **por funcionalidade**:

```
src/dominio/
  lembretes.ts     validarNovoLembrete, resumirLembretes, daquiUmaHora, textoDosPendentes
  registros.ts     validarRegistro, diferencaDePeso, descreverRegistro
  exercicios.ts    validarNomeDoExercicio, descreverUltimoRegistro, textoDosExercicios
  feriados.ts      dataDoFeriado, feriadosVisiveis, montarLembreteDoFeriado
  perfil.ts        iniciaisDoNome, saudacao, avisoDoResultadoDaFoto
  resultado.ts     Resultado<T> = { ok: true, valor } | { ok: false, mensagem }
```

As funções devolvem um `Resultado` em vez de chamar `Alert.alert`: a regra diz **o quê**, a tela decide **como** avisar. Exemplo (`Exercise.tsx`), que antes tinha ~35 linhas de `if` com `Alert` dentro do componente:

```tsx
const validacao = validarRegistro({ peso, series, repeticoes });

if (!validacao.ok) {
    Alert.alert("Atenção", validacao.mensagem);
    return;
}
```

A validação do app ficou igual à do backend (`server/validacao.js`), inclusive os limites (1000 kg, 100 séries, 1000 repetições), que antes só o servidor conferia.

### 7.2 Duplicações removidas

| Antes | Depois |
|---|---|
| `formatarDataHora` copiada em `Home.tsx` e `Reminders.tsx` | `src/utils/formatacao.ts` |
| plural "pendente(s)" escrito em `Home.tsx` e `Profile.tsx`; "exercício(s)" em `Home.tsx` | `textoDosPendentes`, `textoDosExercicios` |
| "80 kg · 3x10" montado em `Gym.tsx`, `Exercise.tsx` e `Home.tsx` | `descreverRegistro` |
| tipo `DadosDoRegistro` declarado em `src/api/exercicios.ts` | `src/dominio/registros.ts` (a API reexporta) |
| `iniciaisDoNome` (lógica) dentro de `src/types/perfil.ts` | `src/dominio/perfil.ts` — `types/` voltou a ter só tipos |

### 7.3 Estado global

Os reducers saíram de dentro dos Contexts para `src/state/lembretesReducer.ts` e `src/state/perfilReducer.ts`. O `LembretesContext` deixou de fazer contas: ordenar, contar pendentes e achar o próximo lembrete é `resumirLembretes()` do domínio. O provider ficou só com o que é dele: falar com API, notificações e AsyncStorage.

### 7.4 Backend

| Arquivo | Responsabilidade |
|---|---|
| `server/config.js` | ler e validar a configuração do ambiente / `server/.env` |
| `server/seguranca.js` | token Bearer e cabeçalhos de segurança |
| `server/app.js` | roteamento e tratamento de erro (exportado para os testes) |
| `server/index.js` | só escolher HTTP/HTTPS e abrir a porta |
| `server/rotas/`, `server/repositorios/`, `server/validacao.js`, `server/http.js` | como antes: endpoints, SQL, validação e utilidades HTTP |

### 7.5 Camada de API do app

```
src/api/
  config.ts        de onde vem o endereço (funções puras + valor final)
  seguranca.ts     se o endereço pode ser usado (HTTPS x rede local)
  credenciais.ts   token e cabeçalho de autenticação
  http.ts          cliente do backend (usa os três acima)
  feriados.ts      cliente da BrasilAPI
  exercicios.ts / lembretes.ts / resumo.ts   recursos do backend
```

### 7.6 Acessibilidade (efeito colateral dos testes)

Botões que eram só ícone (lixeira, lápis, concluir, setas de ano, cancelar edição) ganharam `accessibilityRole="button"` e `accessibilityLabel` ("Apagar Supino", "Concluir Tomar remédio", "Próximo ano"...). Isso permite aos testes encontrar o botão como o usuário encontraria, e permite ao leitor de tela (TalkBack/VoiceOver) anunciá-los.

---

## 8. Como executar os testes e as ferramentas de qualidade

Requisitos: **Node.js 22 ou superior** e as dependências instaladas:

```bash
npm install
```

| Comando | O que faz |
|---|---|
| `npm test` | testes do app (Jest + Testing Library) |
| `npm run test:coverage` | testes do app com cobertura; falha abaixo de 70 % |
| `npm run test:server` | testes do backend (`node:test`) com cobertura; falha abaixo de 70 % |
| `npm run test:all` | as duas suítes com cobertura |
| `npm run lint` | ESLint em todo o projeto |
| `npm run lint:fix` | ESLint corrigindo o que for automático |
| `npm run typecheck` | checagem de tipos do TypeScript |
| `npm run quality` | **tudo**: lint → typecheck → testes do app → testes do backend |

Relatório de cobertura em HTML do app: depois de `npm run test:coverage`, abrir `coverage/lcov-report/index.html` (a pasta `coverage/` é ignorada pelo Git).

Rodar um arquivo de teste só:

```bash
npx jest src/screens/__tests__/Reminders.test.tsx
node --test server/__tests__/api.test.js
```

Os testes não precisam do backend rodando, de internet nem de celular: tudo o que é externo é simulado.

### Rodando o app com token e HTTPS (opcional)

```bash
# 1. gerar um token
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. copiar os exemplos e colar o MESMO token nos dois arquivos
cp server/.env.example server/.env     # API_TOKEN=<token>
cp .env.example .env                   # EXPO_PUBLIC_API_TOKEN=<token>

# 3. subir
npm run server
npx expo start
```

Sem os arquivos `.env`, o app e o servidor continuam funcionando como na Etapa 7 (servidor em modo aberto, endereço descoberto pelo Metro).

---

## 9. Observações

- `npm audit` aponta vulnerabilidades em dependências **indiretas** das ferramentas de build do Expo (CLI, servidor de desenvolvimento). Elas não fazem parte do código que roda no aparelho nem do backend (que não tem dependências). Atualizá-las com `npm audit fix --force` trocaria versões fixadas pelo Expo SDK 57; a recomendação é acompanhar as atualizações do próprio SDK.
- O backend continua sem nenhuma dependência externa: testes, leitura do `.env`, HTTPS e criptografia usam só módulos nativos do Node (`node:test`, `process.loadEnvFile`, `node:https`, `node:crypto`).
