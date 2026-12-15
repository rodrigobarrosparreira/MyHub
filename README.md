# MyHub

Aplicativo mobile para ajudar o usuário no dia a dia, com ferramentas para
organizar agenda, finanças, tarefas da casa e mais.

### AINDA EM DESENVOLVIMENTO

## Arquitetura

O projeto tem duas partes:

- **Aplicativo** (`App.tsx`, `src/`) — React Native com Expo. Cuida das telas,
  da navegação, da validação de formulário, do estado global, das notificações e
  do acesso à câmera e à galeria.
- **Backend** (`server/`) — API REST em Node.js com banco SQLite. É o dono dos
  dados: toda criação, alteração e exclusão passa por ele.

A conversa entre os dois é HTTP com JSON.

O aplicativo também consulta um **serviço externo**, a
[BrasilAPI](https://brasilapi.com.br), para listar os feriados nacionais.

## Tecnologias

**Aplicativo**

- React Native com Expo
- TypeScript
- React Navigation (native stack)
- Context API + `useReducer` para o estado global (perfil e lembretes)
- AsyncStorage como cache local dos dados vindos do backend e para o perfil
- expo-notifications para os avisos dos lembretes
- expo-image-picker para a câmera e a galeria de fotos
- expo-file-system para guardar a foto do perfil e ler o CSV importado
- expo-document-picker para escolher o CSV do Nubank
- expo-haptics para o feedback tátil (vibração curta nas ações)
- Firebase Cloud Messaging para as notificações push (no APK)
- expo-build-properties para a build de release (HTTP liberado só na rede local)

**Qualidade**

- Jest + React Native Testing Library (testes de unidade e de componentes)
- `node:test` (testes do backend, sem dependência)
- ESLint 9 com `eslint-config-expo` e TypeScript em modo `strict`

**Backend**

- Node.js com o módulo nativo `node:http` (sem framework)
- SQLite com o módulo nativo `node:sqlite`
- Nenhuma dependência externa — não há `npm install` dentro de `server/`
- Push pelo FCM (API HTTP v1) com JWT assinado pelo `node:crypto`

## Execução

Requisitos: **Node.js 22 ou superior** e um celular com o Expo Go instalado, na
mesma rede Wi-Fi do computador.

Opcional: copie `.env.example` para `.env` e `server/.env.example` para
`server/.env` para definir endereço, token de acesso e HTTPS (detalhes em
[docs/etapa-08.md](docs/etapa-08.md)). Sem eles, tudo funciona com os valores
padrão de desenvolvimento.

Em um terminal, suba o backend:

```bash
npm run server
```

Em outro terminal, suba o aplicativo:

```bash
npm install
npx expo start
```

Depois leia o QR Code exibido no terminal com o Expo Go.

A câmera e a galeria precisam de um aparelho de verdade (o Expo Go dá conta); em
emulador sem câmera, a tela de Perfil mostra o aviso de recurso indisponível e o
resto do app continua funcionando.

O app descobre sozinho o endereço do backend a partir do host do Metro, e mostra
qual endereço está usando no rodapé da tela inicial. Para apontar para outro
servidor, defina `EXPO_PUBLIC_API_URL` no `.env`. Fora da rede local o endereço
precisa ser `https://` — o app recusa HTTP para a internet.

## Versão instalável (APK)

```bash
npm run apk
```

O APK sai em `dist/MyHub.apk`. O script compila numa cópia em caminho curto
(`D:\myhub-build`), porque no Windows o caminho longo e com espaços faz o CMake
falhar — detalhes em [docs/etapa-11.md](docs/etapa-11.md). Como no
APK não há Metro para descobrir o computador, o endereço do servidor é
escolhido no próprio app, em **Perfil → Servidor** (basta digitar o IP; fica
salvo no aparelho). Para as notificações push, configure o Firebase antes de
gerar o APK — passo a passo em [docs/etapa-11.md](docs/etapa-11.md). Checklist
do dia da apresentação em [docs/apresentacao.md](docs/apresentacao.md).

## Demonstração (para apresentar)

```bash
npm run demo
```

Sobe o backend com um **banco só de demonstração** (`server/data/demo.db`,
recriado a cada execução), com dados inventados: renda, contas fixas, 5 meses
de gastos, três treinos com dias da semana e registros, e lembretes perto de
hoje. O banco normal (`server/data/myhub.db`) não é tocado; para voltar a ele,
use `npm run server`.

O mês atual fica vazio de propósito. O comando gera em `demo/` a fatura e o
extrato desse mês (`fatura-AAAA-MM.csv` e `extrato-AAAA-MM.csv`, só até o dia
de hoje), para importar ao vivo em Finanças. Copie os dois para a pasta
Downloads do celular. Neles o transporte está bem acima da média, e há duas
compras sem categoria (Pet Shop Amigo e Loja do Bairro) para mostrar a troca de
categoria. Rode o comando no dia da apresentação, para as datas baterem com o
calendário.

Roteiro sugerido: Início → Finanças (importar a fatura e o extrato) → Comparar
meses (Transporte) → Calendário (tocar num dia, num lembrete, numa conta, num
treino e em "Gastos do dia") → fechar o app e rodar `npm run push -- avisos` no
computador → tocar na notificação.

## Testes e qualidade

```bash
npm test                 # testes do app
npm run test:coverage    # testes do app com cobertura (mínimo 70%)
npm run test:server      # testes do backend com cobertura (mínimo 70%)
npm run lint             # ESLint
npm run typecheck        # TypeScript
npm run quality          # tudo acima, em sequência
```

| Suíte | Testes | Cobertura de linhas |
|---|---|---|
| App (`src/**/__tests__`) | 359 (unidade, componentes, telas, estado global, push) | 94,4 % |
| Backend (`server/__tests__`) | 61 (unidade + integração HTTP com SQLite em memória + FCM simulado) | 98,9 % |

Os testes não precisam de internet, servidor ou celular: `fetch`, AsyncStorage,
câmera, notificações e banco são simulados. Resultados completos em
[docs/resultados/](docs/resultados/) e explicação em
[docs/etapa-08.md](docs/etapa-08.md).

## Segurança

- **Sem segredos no repositório**: configuração por variáveis de ambiente
  (`.env` e `server/.env`, ignorados pelo Git); só os `.env.example`, sem
  valores, são versionados.
- **Comunicação segura**: a BrasilAPI é acessada só por HTTPS (checado em
  código); o app recusa HTTP fora da rede local; o backend pode subir em HTTPS
  (`TLS_CERT_FILE`/`TLS_KEY_FILE`) e envia cabeçalhos de segurança
  (`nosniff`, `no-store`, HSTS em HTTPS...).
- **Token de acesso opcional** ao backend (`API_TOKEN`): enviado no cabeçalho
  `Authorization: Bearer`, nunca na URL nem no log, comparado em tempo constante.

## Telas

| Tela | Arquivo | O que faz |
|---|---|---|
| Início | `src/screens/Home.tsx` | Painel com o resumo vindo do backend e o cartão "Hoje" (atalho do calendário) |
| Treino | `src/screens/Gym.tsx` | Cadastro dos exercícios |
| Exercício | `src/screens/Exercise.tsx` | Histórico de treinos de um exercício e dias da semana do treino |
| Lembretes | `src/screens/Reminders.tsx` | Lembretes com data, hora e notificação agendada |
| Feriados | `src/screens/Holidays.tsx` | Feriados nacionais vindos da BrasilAPI, com atalho para virar lembrete |
| Perfil | `src/screens/Profile.tsx` | Nome e foto do usuário (câmera ou galeria), notificações push e endereço do servidor |
| Finanças | `src/screens/Finances.tsx` | Renda mensal, sincronização com o banco (Open Finance) ou importação do CSV do Nubank, gastos do mês por categoria, categorias próprias |
| Comparar meses | `src/screens/FinanceHistory.tsx` | Gastos dos últimos 6 meses (total ou por categoria), média, peso de cada categoria no mês |
| Calendário | `src/screens/Calendar.tsx` | Mês com feriados, lembretes, treinos, dia do pagamento, contas fixas e gastos de cada dia; tocar abre o item na tela dele |
| Contas fixas | `src/screens/Bills.tsx` | Despesas esperadas todo mês (nome, valor, dia do vencimento, categoria) |

A navegação é feita por um menu circular acionado no canto inferior da tela,
posicionado para ficar ao alcance do polegar.

## API

Base: `http://<ip-do-computador>:3333` (ou `https://` com TLS configurado)

Com `API_TOKEN` definido no servidor, todas as rotas exceto `/api/health`
exigem o cabeçalho `Authorization: Bearer <token>` (sem ele: 401).

| Método | Caminho |
|---|---|
| GET | `/api/health` |
| GET | `/api/resumo` |
| GET POST | `/api/exercicios` |
| GET PUT DELETE | `/api/exercicios/{id}` |
| POST | `/api/exercicios/{id}/registros` |
| PUT DELETE | `/api/exercicios/{id}/registros/{registroId}` |
| PUT | `/api/exercicios/{id}/dias` |
| GET POST | `/api/lembretes` |
| PUT DELETE | `/api/lembretes/{id}` |
| GET DELETE | `/api/financas/transacoes?mes=AAAA-MM` |
| PUT DELETE | `/api/financas/transacoes/{id}` |
| POST | `/api/financas/importacoes` |
| GET POST | `/api/financas/sincronizacao` |
| GET PUT | `/api/financas/renda` |
| GET POST | `/api/financas/categorias` |
| DELETE | `/api/financas/categorias/{nome}` |
| GET | `/api/financas/historico?ate=AAAA-MM&meses=6` |
| GET POST | `/api/financas/contas` |
| PUT DELETE | `/api/financas/contas/{id}` |
| POST DELETE | `/api/dispositivos` |
| GET | `/api/notificacoes` |
| POST | `/api/notificacoes/teste` |
| POST | `/api/notificacoes/avisos-do-dia` |

Erros são devolvidos como `{ "erro": "mensagem" }`. Detalhes em
[docs/etapa-05.md](docs/etapa-05.md).

## Serviços externos

### Open Finance (Meu Pluggy) — opcional

Com as variáveis `PLUGGY_*` no `server/.env`, o **servidor** busca sozinho as
transações da conta e do cartão no banco, pelo Open Finance, a cada 6 horas (e
quando você toca em "Sincronizar agora" na tela de Finanças). Usa o plano
pessoal gratuito do Pluggy. Sem as variáveis, nada muda: a importação por CSV
continua funcionando. Passo a passo em [docs/etapa-12.md](docs/etapa-12.md).

### BrasilAPI

A tela de Feriados consulta a BrasilAPI:

```
GET https://brasilapi.com.br/api/feriados/v1/{ano}
```

É uma API pública e gratuita, **sem chave nem token**, então não há nenhuma
credencial neste repositório. A tela trata os quatro estados da comunicação:
carregamento, sucesso, erro (do serviço e de rede) e ausência de dados.
Detalhes em [docs/etapa-06.md](docs/etapa-06.md).

## Estado global

O estado compartilhado entre telas usa **Context API + `useReducer`**, sem
biblioteca externa. Os provedores ficam em `src/state/` e são montados por fora
da navegação (em `App.tsx`), para o estado sobreviver à troca de telas e também
valer para o menu circular.

| Estado | Hook | Quem usa |
|---|---|---|
| Perfil (nome e foto) | `usePerfil()` | tela Perfil, cabeçalho do Início e botão do menu circular (todas as telas) |
| Lembretes (lista, pendentes, próximo) | `useLembretes()` | telas de Lembretes, Feriados, Início e Perfil |

As telas não alteram o estado direto: elas chamam ações (`trocarFoto`,
`adicionar`, `alternarConcluido`, `apagar`, ...). Criar um lembrete na tela de
Feriados, por exemplo, já atualiza o contador do Início sem nova consulta ao
backend. Detalhes em [docs/etapa-07.md](docs/etapa-07.md).

## Recursos do dispositivo

| Recurso | Biblioteca | Onde | Permissão |
|---|---|---|---|
| Câmera e galeria de fotos | `expo-image-picker` | tela Perfil (foto do usuário) | câmera e fotos/mídia |
| Notificações agendadas | `expo-notifications` | lembretes | notificações |
| Notificações push | `expo-notifications` + FCM | avisos do servidor (contas, pagamento, treino) | notificações |
| Vibração | `expo-haptics` | sucesso, erro, confirmação, seleção, menu | nenhuma |
| Armazenamento de arquivos | `expo-file-system` | cópia da foto para a pasta do app; leitura do CSV | nenhuma (pasta privada do app) |
| Seletor de arquivos | `expo-document-picker` | tela Finanças (CSV do Nubank) | nenhuma (o sistema abre o seletor) |

As permissões são pedidas **no momento do uso**, não na abertura do app, e os
textos mostrados pelo sistema estão no plugin `expo-image-picker` em `app.json`.
Todo o contato com o hardware fica em `src/device/fotos.ts`, que nunca lança
exceção: ele devolve o resultado classificado (`ok`, `cancelado`,
`sem-permissao`, `indisponivel`, `erro`) e a tela decide o que avisar. Negar a
câmera não impede usar a galeria, cancelar não é tratado como erro e, se o
recurso não existir no ambiente, o resto do app continua funcionando.

## Persistência de dados

Os dados ficam no **SQLite do backend**, em `server/data/myhub.db` (arquivo
ignorado pelo Git, criado na primeira execução).

No aparelho, o **AsyncStorage** guarda uma cópia da última resposta
bem-sucedida. Ela é usada só para leitura, quando o servidor não responde — as
telas mostram uma faixa amarela avisando que os dados podem estar
desatualizados.

O **perfil** é a exceção: ele existe apenas no aparelho. O nome e o caminho da
foto ficam no AsyncStorage, e a imagem em si é um arquivo copiado para a pasta
privada do aplicativo (`<pasta do app>/perfil/`). Nada disso vai para o backend.

## Estrutura de diretórios

```
App.tsx                     navegação e menu circular
index.js
src/
  api/                       chamadas HTTP, checagem de HTTPS e token de acesso
  components/                menu circular, avatar, faixa de aviso, indicador de carga
  device/                    recursos do aparelho (câmera, galeria, arquivos, vibração)
  dominio/                   regras de negócio puras (validações e cálculos), por funcionalidade
  hooks/                     mensagem de sucesso temporária
  navigation/                referência de navegação usada pelo menu
  notifications/             notificações locais (lembretes) e push
  screens/                   telas do app
  state/                     estado global (providers e reducers de perfil e lembretes)
  storage/                   cache local e perfil (AsyncStorage)
  types/                     tipos dos dados e das rotas
  utils/                     formatação de datas, plural e números
  **/__tests__/              testes de cada pasta
server/
  index.js                   sobe o servidor (HTTP ou HTTPS)
  app.js                     roteamento e tratamento de erro
  config.js                  configuração por variáveis de ambiente / server/.env
  seguranca.js               token de acesso e cabeçalhos de segurança
  db.js                      SQLite e criação das tabelas
  http.js                    utilidades de requisição e resposta
  validacao.js               validação dos dados recebidos
  push/                      push pelo FCM, avisos do dia e agendador
  openfinance/               sincronização com o banco pelo Meu Pluggy (cliente, conversão, agendamento)
  rotas/                     endpoints da API
  repositorios/              SQL de cada área
  __tests__/                 testes do backend (node:test)
docs/
  proposta.md                Etapa 1 — proposta e planejamento
  etapa-02.md                Etapa 2 — telas
  etapa-03.md                Etapa 3 — navegação e UX
  etapa-04.md                Etapa 4 — persistência local de dados
  etapa-05.md                Etapa 5 — backend e fluxo completo de negócio
  etapa-06.md                Etapa 6 — integração com a BrasilAPI
  etapa-07.md                Etapa 7 — estado global e recursos do dispositivo
  etapa-08.md                Etapa 8 — segurança, testes e qualidade de código
  etapa-09.md                Etapa 9 — módulo de finanças
  etapa-10.md                Etapa 10 — calendário integrado
  etapa-11.md                Etapa 11 — feedback, push e versão de produção
  etapa-12.md                Etapa 12 — sincronização com o banco (Open Finance)
  apresentacao.md            checklist do dia e mapa do código
  resultados/                saída das execuções de testes, cobertura e lint
  guia-do-codigo.md          explicação do código arquivo por arquivo
```
