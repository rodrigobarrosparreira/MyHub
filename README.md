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
- expo-file-system para guardar a foto do perfil na pasta do app

**Backend**

- Node.js com o módulo nativo `node:http` (sem framework)
- SQLite com o módulo nativo `node:sqlite`
- Nenhuma dependência externa — não há `npm install` dentro de `server/`

## Execução

Requisitos: **Node.js 22 ou superior** e um celular com o Expo Go instalado, na
mesma rede Wi-Fi do computador.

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
servidor, defina `EXPO_PUBLIC_API_URL` antes de iniciar o Expo.

## Telas

| Tela | Arquivo | O que faz |
|---|---|---|
| Início | `src/screens/Home.tsx` | Painel com o resumo vindo do backend |
| Saúde | `src/screens/Health.tsx` | Área de saúde, dá acesso à tela de Treino |
| Treino | `src/screens/Gym.tsx` | Cadastro dos exercícios |
| Exercício | `src/screens/Exercise.tsx` | Histórico de treinos de um exercício |
| Lembretes | `src/screens/Reminders.tsx` | Lembretes com data, hora e notificação agendada |
| Feriados | `src/screens/Holidays.tsx` | Feriados nacionais vindos da BrasilAPI, com atalho para virar lembrete |
| Perfil | `src/screens/Profile.tsx` | Nome e foto do usuário, tirada na câmera ou escolhida na galeria |

A navegação é feita por um menu circular acionado no canto inferior da tela,
posicionado para ficar ao alcance do polegar.

## API

Base: `http://<ip-do-computador>:3333`

| Método | Caminho |
|---|---|
| GET | `/api/health` |
| GET | `/api/resumo` |
| GET POST | `/api/exercicios` |
| GET PUT DELETE | `/api/exercicios/{id}` |
| POST | `/api/exercicios/{id}/registros` |
| PUT DELETE | `/api/exercicios/{id}/registros/{registroId}` |
| GET POST | `/api/lembretes` |
| PUT DELETE | `/api/lembretes/{id}` |

Erros são devolvidos como `{ "erro": "mensagem" }`. Detalhes em
[docs/etapa-05.md](docs/etapa-05.md).

## Serviço externo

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
| Armazenamento de arquivos | `expo-file-system` | cópia da foto para a pasta do app | nenhuma (pasta privada do app) |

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
  api/                       chamadas HTTP ao backend e à BrasilAPI
  components/                menu circular, avatar, faixa de aviso, indicador de carga
  device/                    recursos do aparelho (câmera e galeria)
  hooks/                     mensagem de sucesso temporária
  navigation/                referência de navegação usada pelo menu
  notifications/             agendamento e cancelamento de notificações
  screens/                   telas do app
  state/                     estado global (perfil e lembretes)
  storage/                   cache local e perfil (AsyncStorage)
  types/                     tipos dos dados e das rotas
server/
  index.js                   servidor HTTP e roteamento
  db.js                      SQLite e criação das tabelas
  http.js                    utilidades de requisição e resposta
  validacao.js               validação dos dados recebidos
  rotas/                     endpoints da API
  repositorios/              SQL de cada área
docs/
  proposta.md                Etapa 1 — proposta e planejamento
  etapa-02.md                Etapa 2 — telas
  etapa-03.md                Etapa 3 — navegação e UX
  etapa-04.md                Etapa 4 — persistência local de dados
  etapa-05.md                Etapa 5 — backend e fluxo completo de negócio
  etapa-06.md                Etapa 6 — integração com a BrasilAPI
  etapa-07.md                Etapa 7 — estado global e recursos do dispositivo
  guia-do-codigo.md          explicação do código arquivo por arquivo
```
