# Etapa 4 — Persistência local de dados

## Mecanismo de persistência utilizado

**AsyncStorage** (pacote `@react-native-async-storage/async-storage`, versão 2.2.0).

É o armazenamento chave-valor assíncrono do React Native. Cada chave guarda uma
string, então os dados são serializados com `JSON.stringify` ao salvar e
reconstruídos com `JSON.parse` ao carregar.

O acesso ao AsyncStorage fica isolado em dois módulos dentro de `src/storage/`,
e nenhuma tela chama o AsyncStorage diretamente:

- `src/storage/exercicios.ts` — chave `exercicios`
- `src/storage/lembretes.ts` — chave `lembretes`

## Justificativa da escolha

Na Etapa 1 eu havia previsto um banco SQL, mas isso pressupunha um backend em
Node.js. Como a Etapa 4 pede **persistência local no dispositivo**, um banco
remoto não resolveria o requisito.

Escolhi o AsyncStorage pelos seguintes motivos:

- **É o mecanismo adequado à tecnologia escolhida.** O projeto é React Native
  com Expo, e o AsyncStorage é a solução de persistência local padrão desse
  ecossistema, já disponível no Expo e funcionando no Expo Go sem precisar de
  build nativo.
- **O volume e a forma dos dados são simples.** São duas listas pequenas
  (exercícios e lembretes), lidas inteiras e gravadas inteiras. Não há consultas
  por campo, filtros complexos, relacionamentos ou junções que justificassem um
  banco relacional como o SQLite.
- **A API é mínima.** `getItem` e `setItem` cobrem tudo que o app precisa, o que
  mantém o código das telas legível e concentra a persistência em dois arquivos
  de menos de 20 linhas cada.
- **É assíncrono por natureza**, então não bloqueia a interface durante a
  leitura e a gravação.

Se no futuro o app crescer para o módulo financeiro previsto na proposta — com
consultas por período e por categoria — a troca para `expo-sqlite` fica
localizada: basta reescrever os dois módulos de `src/storage/`, porque as telas
dependem apenas das funções `carregar*` e `salvar*`, e não do AsyncStorage em si.

## Estrutura dos dados armazenados

### Chave `exercicios`

Guarda um array de `Exercicio` (tipos em `src/types/gym.ts`). Cada exercício
carrega dentro de si o seu próprio histórico de treinos:

```ts
type Registro = {
    id: string;          // timestamp em string, gerado no cadastro
    data: string;        // data/hora do treino em ISO 8601
    peso: number;        // carga em kg
    series: number;
    repeticoes: number;
};

type Exercicio = {
    id: string;          // timestamp em string, gerado no cadastro
    nome: string;        // ex.: "Supino"
    registros: Registro[];
};
```

Exemplo do que fica gravado na chave `exercicios`:

```json
[
  {
    "id": "1759600000000",
    "nome": "Supino",
    "registros": [
      {
        "id": "1759600100000",
        "data": "2025-10-04T21:35:00.000Z",
        "peso": 40,
        "series": 3,
        "repeticoes": 10
      }
    ]
  }
]
```

### Chave `lembretes`

Guarda um array de `Lembrete` (tipo em `src/types/lembrete.ts`):

```ts
type Lembrete = {
    id: string;                    // timestamp em string, gerado no cadastro
    titulo: string;
    texto: string;                 // detalhes, pode ser string vazia
    quando: string;                // data/hora do aviso em ISO 8601
    concluido: boolean;
    notificacaoId: string | null;  // id da notificação agendada, para poder cancelar
};
```

Exemplo do que fica gravado na chave `lembretes`:

```json
[
  {
    "id": "1759600200000",
    "titulo": "Tomar remédio",
    "texto": "Depois do almoço",
    "quando": "2025-10-05T15:00:00.000Z",
    "concluido": false,
    "notificacaoId": "a1b2c3d4"
  }
]
```

As datas são guardadas em ISO 8601 (`toISOString()`) porque é um formato de
texto, que o JSON aceita, e que volta a virar `Date` com `new Date(iso)` sem
ambiguidade de fuso ou de ordem dia/mês.

## Descrição das operações de persistência implementadas

### Camada de armazenamento

Os dois módulos de `src/storage/` têm a mesma forma — uma função de leitura e
uma de gravação:

```ts
// src/storage/exercicios.ts
const CHAVE = "exercicios";

export async function carregarExercicios(): Promise<Exercicio[]> {
    const texto = await AsyncStorage.getItem(CHAVE);

    if (texto === null) {
        return [];
    }

    return JSON.parse(texto);
}

export async function salvarExercicios(exercicios: Exercicio[]): Promise<void> {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(exercicios));
}
```

Quando a chave ainda não existe, `getItem` devolve `null` e a função retorna
lista vazia — é o caso da primeira abertura do app.

### As cinco operações pedidas no enunciado

| Operação | Onde está no código | Como funciona |
|---|---|---|
| **1. Criar** | `salvar()` em `src/screens/Gym.tsx`, `salvar()` em `src/screens/Exercise.tsx`, `adicionar()` em `src/screens/Reminders.tsx` | Monta o novo objeto com `id: Date.now().toString()` e o acrescenta à lista |
| **2. Armazenar** | `salvarExercicios` / `salvarLembretes` | `AsyncStorage.setItem` com a lista serializada em JSON |
| **3. Recuperar** | `carregarExercicios` / `carregarLembretes`, chamadas no `useFocusEffect` de `Gym.tsx` e nos `useEffect` de `Exercise.tsx` e `Reminders.tsx` | `AsyncStorage.getItem` + `JSON.parse` ao montar a tela, alimentando o estado com `setExercicios` / `setLembretes` |
| **4. Atualizar** | `salvar()` com `editandoId` preenchido em `Gym.tsx` (renomeia o exercício) e em `Exercise.tsx` (altera peso/séries/repetições de um registro); `alternarConcluido()` em `Reminders.tsx` | Usa `.map()` para substituir apenas o item cujo `id` coincide, e regrava a lista inteira |
| **5. Remover** | `apagarExercicio()` em `Gym.tsx`, `apagarRegistro()` em `Exercise.tsx`, `apagar()` em `Reminders.tsx` | Usa `.filter()` para excluir o item pelo `id` e regrava a lista inteira. Pede confirmação em um `Alert` antes |

Todas as telas seguem o mesmo padrão de gravação, concentrado em uma função
`atualizarLista` / `atualizarRegistros`: primeiro atualiza o estado do React
(para a tela responder na hora) e em seguida grava a lista completa no
AsyncStorage.

```ts
// src/screens/Gym.tsx
async function atualizarLista(novaLista: Exercicio[]) {
    setExercicios(novaLista);
    await salvarExercicios(novaLista);
}
```

Ou seja: **não existe nenhum caminho de alteração de dados que não passe por
uma gravação no AsyncStorage**. Criar, editar e apagar sempre persistem.

### Dado persistido usado junto com outro recurso

No caso dos lembretes, o campo `notificacaoId` guarda o identificador devolvido
pelo `expo-notifications` ao agendar o aviso. Isso permite que, ao concluir ou
apagar um lembrete depois de reabrir o app, a notificação correspondente seja
cancelada — algo que só é possível porque esse id ficou persistido junto com o
lembrete.

## Identificação das telas que utilizam os dados persistidos

| Tela | Arquivo | Dados que usa | O que faz com eles |
|---|---|---|---|
| **Treino** | `src/screens/Gym.tsx` | chave `exercicios` | Lista os exercícios cadastrados em um `FlatList`, mostrando no card o último treino registrado. Cadastra, renomeia e apaga exercícios |
| **Exercício** | `src/screens/Exercise.tsx` | chave `exercicios` (os `registros` de um exercício) | Lista o histórico de treinos do exercício em ordem decrescente, calculando a diferença de carga em relação ao treino anterior. Registra, edita e apaga registros |
| **Lembretes** | `src/screens/Reminders.tsx` | chave `lembretes` | Lista os lembretes ordenados por data/hora. Cria, marca como concluído e apaga lembretes |

As telas `Home.tsx` e `Health.tsx` continuam sendo telas de navegação e não
consomem dados persistidos.

A tela **Treino** usa `useFocusEffect` em vez de `useEffect` justamente por
causa da persistência: ao voltar da tela de Exercício, ela recarrega os dados do
AsyncStorage para que o card mostre o treino que acabou de ser registrado.

## Instruções para execução e teste

### Requisitos

- Node.js 20 ou superior
- Celular com o Expo Go instalado

### Execução

```bash
npm install
npx expo start
```

Depois leia o QR Code exibido no terminal com o Expo Go.

### Teste das operações

**Exercícios e histórico de treino**

1. Abra o menu circular (botão no canto inferior) e vá em **Treino**.
2. Digite um nome no campo e toque em **Adicionar** — *criação e armazenamento*.
3. Toque no lápis do card, mude o nome e toque em **Salvar** — *atualização*.
4. Toque no card para abrir a tela do exercício.
5. Preencha peso, séries e repetições e toque em **Registrar treino** —
   *criação de um registro*.
6. Toque no lápis de um registro, altere os valores e salve — *atualização*.
7. Toque na lixeira de um registro e confirme — *remoção*.
8. Volte para **Treino**: o card já mostra o último treino — *recuperação*.
9. Toque na lixeira de um exercício e confirme — *remoção do exercício e de
   todo o seu histórico*.

**Lembretes**

1. No menu circular, vá em **Lembretes**.
2. Preencha o título, os detalhes, escolha data e hora e toque em
   **Adicionar lembrete** — *criação e armazenamento*.
3. Toque no círculo à esquerda do card — *atualização do campo `concluido`*.
4. Toque na lixeira e confirme — *remoção*.

## Procedimento usado para verificar a persistência após encerrar e reabrir a aplicação

O teste foi feito desta forma:

1. Com o app aberto no Expo Go, cadastrei o exercício **Supino** e registrei um
   treino de 40 kg, 3 séries de 10 repetições.
2. Criei o lembrete **Tomar remédio** para o dia seguinte e marquei um segundo
   lembrete como concluído.
3. **Fechei o aplicativo por completo**, não apenas minimizei: saí do Expo Go e
   removi o app da lista de aplicativos recentes do Android, de modo que o
   processo fosse encerrado e o estado do React fosse perdido.
4. Abri o Expo Go novamente e entrei no projeto.
5. Entrei na tela **Treino**: o exercício Supino continuava na lista, e o card
   já exibia "Último: 40 kg · 3x10".
6. Abri o exercício: o registro de 40 kg continuava no histórico, com a data em
   que foi criado.
7. Entrei na tela **Lembretes**: os dois lembretes continuavam lá, na ordem
   correta de data/hora, e o que eu havia marcado como concluído continuava
   marcado, com o título riscado.
8. Repeti o procedimento depois de **apagar** um exercício e um lembrete: após
   fechar e reabrir, os itens apagados não voltaram, confirmando que a remoção
   também foi gravada e não ficou só em memória.

Como nenhuma das telas guarda dado em memória sem gravar, e todas carregam a
lista do AsyncStorage ao serem montadas, o que aparece na tela depois de
reabrir o app vem necessariamente do armazenamento local do dispositivo.
