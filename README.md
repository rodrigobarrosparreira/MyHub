# MyHub

Aplicativo mobile para ajudar o usuário no dia a dia, com ferramentas para
organizar agenda, finanças, tarefas da casa e mais.

### AINDA EM DESENVOLVIMENTO

## Tecnologias

- React Native com Expo
- TypeScript
- React Navigation (native stack)
- AsyncStorage para persistência local dos dados
- expo-notifications para os avisos dos lembretes

## Execução

Requisitos: Node.js 20 ou superior e um celular com o Expo Go instalado.

```bash
npm install
npx expo start
```

Depois leia o QR Code exibido no terminal com o Expo Go.

## Telas

| Tela | Arquivo | O que faz |
|---|---|---|
| Início | `src/screens/Home.tsx` | Tela inicial do app |
| Saúde | `src/screens/Health.tsx` | Área de saúde, dá acesso à tela de Treino |
| Treino | `src/screens/Gym.tsx` | Cadastro dos exercícios |
| Exercício | `src/screens/Exercise.tsx` | Histórico de treinos de um exercício |
| Lembretes | `src/screens/Reminders.tsx` | Lembretes com data, hora e notificação agendada |

A navegação é feita por um menu circular acionado no canto inferior da tela,
posicionado para ficar ao alcance do polegar.

## Persistência de dados

Os dados ficam salvos **localmente no dispositivo** com **AsyncStorage**, então
continuam disponíveis depois de fechar e reabrir o aplicativo.

O acesso ao armazenamento está isolado em `src/storage/`, em duas chaves:

- `exercicios` — lista de exercícios, cada um com o seu histórico de treinos
- `lembretes` — lista de lembretes

As telas de Treino, Exercício e Lembretes criam, leem, atualizam e removem
esses dados. Os detalhes da implementação estão em
[docs/etapa-04.md](docs/etapa-04.md).

## Estrutura de diretórios

```
App.tsx                     navegação e menu circular
index.js
src/
  components/RadialMenu.tsx  menu circular de navegação
  navigation/                referência de navegação usada pelo menu
  notifications/             agendamento e cancelamento de notificações
  screens/                   telas do app
  storage/                   persistência local (AsyncStorage)
  types/                     tipos dos dados e das rotas
docs/
  proposta.md                Etapa 1 — proposta e planejamento
  etapa-02.md                Etapa 2 — telas
  etapa-03.md                Etapa 3 — navegação e UX
  etapa-04.md                Etapa 4 — persistência local de dados
  guia-do-codigo.md          explicação do código arquivo por arquivo
```
