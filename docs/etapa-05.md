# Etapa 5 — Primeira versão funcional da aplicação com backend

## Visão geral da arquitetura

A partir desta etapa o projeto deixa de ser só um aplicativo e passa a ter duas
partes, cada uma com a sua responsabilidade:

```
  Aplicativo (React Native / Expo)            Backend (Node.js)
  ------------------------------              ------------------------
  telas, formulários, validação de  <--HTTP--> regras de negócio,
  formato, navegação, notificações   JSON      validação de dados,
  e cache local                                persistência em SQLite
```

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Interface | `src/screens/`, `src/components/` | mostrar dados, receber entrada, dar retorno ao usuário |
| Acesso ao backend | `src/api/` | montar as requisições HTTP e traduzir erros |
| Cache local | `src/storage/` | guardar a última resposta para o app não ficar vazio sem rede |
| Rotas HTTP | `server/rotas/` | receber a requisição, validar e responder |
| Regras de dados | `server/repositorios/` | o SQL que lê e grava no banco |
| Banco | `server/db.js` | SQLite, tabelas e integridade referencial |

**Nenhuma tela fala com o banco e nenhum repositório sabe que existe HTTP.**

### Decisão: quem é o dono dos dados

Até a Etapa 4 os dados viviam no AsyncStorage do aparelho. Agora o **dono dos
dados é o backend**: toda criação, alteração e exclusão passa por ele, e o
AsyncStorage virou **cache** — uma cópia da última resposta bem-sucedida, usada
apenas para leitura quando o servidor não responde. Isso está escrito nos
comentários de `src/storage/exercicios.ts` e `src/storage/lembretes.ts`.

## Fluxo completo de negócio implementado

O fluxo escolhido é **o acompanhamento de carga de um exercício de academia**,
que cobre o ciclo inteiro `criar → visualizar → alterar → excluir` e atravessa
as duas partes do sistema:

1. **Criar exercício** — na tela *Treino*, o usuário digita "Supino" e toca em
   *Adicionar*. O app faz `POST /api/exercicios`; o backend valida, grava na
   tabela `exercicios` e devolve o exercício criado com o `id` gerado por ele.
2. **Registrar um treino** — o usuário toca no exercício, abre a tela
   *Exercício* e informa peso, séries e repetições. O app faz
   `POST /api/exercicios/{id}/registros`; o backend grava na tabela `registros`
   com a data do momento.
3. **Visualizar o histórico** — a mesma tela lista os registros em ordem
   decrescente e mostra, em verde ou vermelho, a diferença de carga em relação
   ao treino anterior. A lista de *Treino* mostra o último registro de cada
   exercício, e a tela *Início* mostra o último treino de todos.
4. **Alterar um registro** — o lápis preenche o formulário com os valores
   atuais; ao salvar, o app faz `PUT /api/exercicios/{id}/registros/{registroId}`.
5. **Excluir** — a lixeira pede confirmação e faz
   `DELETE /api/exercicios/{id}/registros/{registroId}`. Apagar o exercício
   inteiro (`DELETE /api/exercicios/{id}`) remove junto todo o histórico, por
   causa do `ON DELETE CASCADE` da tabela `registros`.

### Passo a passo para executar o fluxo

1. Em um terminal, na raiz do projeto: `npm run server`.
2. Em outro terminal: `npx expo start` e ler o QR Code com o Expo Go.
3. Na tela *Início*, conferir no rodapé o endereço do servidor que o app está
   usando e ver os dois cartões de resumo.
4. Abrir o menu circular (canto inferior) e ir em **Treino**.
5. Digitar `Supino` e tocar em **Adicionar** — aparece a faixa verde
   `"Supino" adicionado.`
6. Tocar no card **Supino**.
7. Preencher `Peso 60`, `Séries 3`, `Repetições 10` e tocar em
   **Registrar treino**.
8. Repetir com `Peso 62,5` — o histórico passa a mostrar `+2.5 kg` em verde.
9. Tocar no lápis de um registro, trocar o peso e tocar em **Salvar alteração**.
10. Tocar na lixeira e confirmar — o registro some da lista e do banco.
11. Voltar para **Início**: o cartão *Treino* reflete o que acabou de acontecer,
    porque o resumo é recalculado pelo backend a cada visita à tela.

O mesmo ciclo existe para **Lembretes** (criar, concluir, apagar), com a
diferença de que a notificação continua sendo agendada no próprio aparelho.

## Funcionalidades integradas nesta etapa

| Vinha de | O que mudou |
|---|---|
| Etapa 2 (telas) | A tela *Início*, que era um texto fixo, virou um painel com o resumo vindo do backend |
| Etapa 3 (navegação) | O menu circular continua igual; as telas agora tratam carregamento e erro |
| Etapa 4 (persistência) | O AsyncStorage deixou de ser a fonte dos dados e virou cache de leitura |
| Etapa 4 (notificações) | O `notificacaoId` passou a ser guardado junto do lembrete no banco |

## O backend

### Tecnologia

- **Node.js** com o módulo nativo `node:http` — sem framework.
- **SQLite** através do módulo nativo `node:sqlite` (disponível a partir do
  Node 22), ou seja, um banco **SQL** de verdade, como previsto na proposta da
  Etapa 1.
- **Zero dependências**: não existe `npm install` dentro de `server/`, não há
  `node_modules` próprio e nada é baixado da internet para o servidor subir.

Essa escolha foi deliberada: o enunciado deixa o backend livre, e um servidor
sem dependências é mais fácil de inspecionar e de executar na correção do que um
projeto com framework e dezenas de pacotes transitivos.

### Estrutura

```
server/
  index.js              sobe o servidor HTTP, aplica CORS e roteia
  db.js                 abre o SQLite e cria as tabelas
  http.js               ErroHttp, leitura do corpo e resposta em JSON
  validacao.js          validação dos dados recebidos
  rotas/
    exercicios.js       /api/exercicios e /api/exercicios/{id}/registros
    lembretes.js        /api/lembretes
    resumo.js           /api/resumo (painel da tela inicial)
  repositorios/
    exercicios.js       SQL de exercícios e registros
    lembretes.js        SQL de lembretes
  data/myhub.db         banco (ignorado pelo Git)
```

### Banco de dados

```sql
CREATE TABLE exercicios (
    id        TEXT PRIMARY KEY,
    nome      TEXT NOT NULL,
    criado_em TEXT NOT NULL
);

CREATE TABLE registros (
    id           TEXT PRIMARY KEY,
    exercicio_id TEXT    NOT NULL REFERENCES exercicios(id) ON DELETE CASCADE,
    data         TEXT    NOT NULL,
    peso         REAL    NOT NULL,
    series       INTEGER NOT NULL,
    repeticoes   INTEGER NOT NULL
);

CREATE TABLE lembretes (
    id             TEXT PRIMARY KEY,
    titulo         TEXT    NOT NULL,
    texto          TEXT    NOT NULL DEFAULT '',
    quando         TEXT    NOT NULL,
    concluido      INTEGER NOT NULL DEFAULT 0,
    notificacao_id TEXT,
    criado_em      TEXT    NOT NULL
);
```

Diferença importante em relação à Etapa 4: os registros deixaram de ficar
aninhados dentro do exercício e viraram **tabela própria com chave estrangeira**.
O `PRAGMA foreign_keys = ON` garante que apagar um exercício apague os seus
registros.

Os `id` passaram a ser **UUID gerados no servidor** (`crypto.randomUUID()`), no
lugar do `Date.now().toString()` usado antes no aparelho — dois aparelhos
poderiam gerar o mesmo número no mesmo milissegundo.

### Endpoints

| Método | Caminho | O que faz |
|---|---|---|
| GET | `/api/health` | verificação rápida de que o servidor está no ar |
| GET | `/api/resumo` | painel da tela inicial |
| GET | `/api/exercicios` | lista os exercícios com os registros de cada um |
| POST | `/api/exercicios` | cria um exercício |
| GET | `/api/exercicios/{id}` | um exercício com o histórico |
| PUT | `/api/exercicios/{id}` | renomeia |
| DELETE | `/api/exercicios/{id}` | apaga o exercício e o histórico |
| POST | `/api/exercicios/{id}/registros` | registra um treino |
| PUT | `/api/exercicios/{id}/registros/{registroId}` | altera um registro |
| DELETE | `/api/exercicios/{id}/registros/{registroId}` | apaga um registro |
| GET | `/api/lembretes` | lista os lembretes |
| POST | `/api/lembretes` | cria um lembrete |
| PUT | `/api/lembretes/{id}` | altera (aceita alteração parcial) |
| DELETE | `/api/lembretes/{id}` | apaga |

Respostas: `200` para leitura e alteração, `201` para criação, `204` para
exclusão, `400` para dado inválido, `404` para recurso inexistente, `405` para
método errado no caminho certo e `500` para erro inesperado. Todo erro vem no
formato `{ "erro": "mensagem em português" }`.

## Tratamento de entradas inválidas

A validação acontece **nas duas pontas**, e isso é proposital: o aplicativo
valida para dar retorno imediato sem ida ao servidor, e o servidor valida porque
não pode confiar em quem chama a API.

### No aplicativo

| Situação | O que acontece |
|---|---|
| Nome do exercício vazio ou só espaços | `Alert`: "Escreva o nome do exercício." |
| Peso, séries ou repetições em branco | `Alert`: "Preencha peso, séries e repetições." |
| Valor que não é número | `Alert`: "Peso, séries e repetições precisam ser números." |
| Valor zero ou negativo | `Alert`: "Os valores precisam ser maiores que zero." |
| Séries ou repetições quebradas (2,5) | `Alert`: "Séries e repetições precisam ser números inteiros." |
| Lembrete sem título | `Alert`: "O lembrete precisa de um título." |
| Lembrete com data no passado | `Alert`: "Escolha uma data e hora que ainda não passaram." |
| Botão tocado duas vezes | o botão fica desabilitado enquanto a requisição está no ar |

O app também aceita vírgula como separador decimal (`60,5` vira `60.5`).

### No backend (`server/validacao.js`)

| Regra | Mensagem devolvida |
|---|---|
| Campo de texto ausente | `O campo "nome" é obrigatório.` |
| Texto só com espaços | `O campo "nome" não pode ficar vazio.` |
| Texto longo demais | `O campo "nome" pode ter no máximo 80 caracteres.` |
| Valor não numérico | `O campo "peso" deve ser um número.` |
| Número zero ou negativo | `O campo "peso" deve ser maior que zero.` |
| Número acima do limite | `O campo "peso" deve ser menor ou igual a 1000.` |
| Séries/repetições fracionadas | `O campo "séries" deve ser um número inteiro.` |
| Data que o JavaScript não entende | `O campo "quando" não contém uma data válida.` |
| Lembrete no passado | `A data do lembrete precisa estar no futuro.` |
| `concluido` que não é booleano | `O campo "concluido" deve ser verdadeiro ou falso.` |
| Corpo que não é JSON | `O corpo da requisição não é um JSON válido.` |
| Corpo acima de 100 KB | `Corpo da requisição grande demais.` |

Quando o backend recusa, a mensagem dele é exibida ao usuário no `Alert` do
aplicativo — não há mensagem genérica escondendo o motivo.

## Mecanismos de feedback

| Momento | Feedback |
|---|---|
| Esperando o servidor | `ActivityIndicator` com texto ("Buscando exercícios no servidor...") — componente `src/components/Carregando.tsx` |
| Operação concluída | faixa **verde** no topo da tela que some em 2,5 s ("Treino registrado.", "Lembrete salvo no servidor.") — componente `src/components/Aviso.tsx` com o hook `src/hooks/useMensagem.ts` |
| Servidor fora do ar | faixa **amarela** "Sem conexão com o servidor. Mostrando os dados salvos no aparelho." com botão **Tentar novamente** |
| Erro devolvido pela API | faixa **vermelha** com a mensagem do servidor e botão **Tentar novamente** |
| Erro ao gravar | `Alert` com título do que falhou e a mensagem exata do backend |
| Lista vazia | texto "Nenhum exercício cadastrado ainda." / "Nenhum lembrete ainda." |
| Enquanto salva | botão desabilitado, com texto "Salvando..." |
| Atualizar manualmente | puxar a lista para baixo (*pull to refresh*) |

## Principais decisões técnicas

1. **Backend sem framework e sem dependências.** `node:http` + `node:sqlite`
   bastam para o tamanho do projeto, e qualquer pessoa consegue rodar com
   `npm run server` sem instalar nada a mais.
2. **SQLite com tabela de registros separada.** Agora que existe um banco SQL,
   o histórico virou uma tabela com chave estrangeira em vez de um array dentro
   do JSON do exercício.
3. **Id gerado no servidor.** Evita colisão e deixa claro quem manda nos dados.
4. **AsyncStorage rebaixado a cache.** Atende o "persistência local, quando
   aplicável" do enunciado sem criar duas fontes da verdade: o cache só é lido
   quando o servidor não responde, e nunca é usado para gravar.
5. **Endereço do backend descoberto sozinho.** `src/api/config.ts` usa o host do
   Metro (o mesmo IP que o Expo Go já usa) para montar `http://IP:3333`. Assim o
   app funciona no celular sem ninguém editar código. Para apontar para outro
   endereço basta a variável `EXPO_PUBLIC_API_URL`.
6. **Um cliente HTTP só.** `src/api/http.ts` concentra tempo limite (8 s),
   tradução do erro do servidor e distinção entre "sem conexão" e "o servidor
   recusou", que é o que permite as faixas amarela e vermelha serem diferentes.
7. **Rollback da notificação.** No lembrete, a notificação é agendada antes do
   `POST`; se o servidor recusar, ela é cancelada, para não sobrar um aviso no
   aparelho sem lembrete correspondente no banco.
8. **Endpoint `/api/resumo`.** A tela inicial precisa de dados das duas áreas;
   em vez de o app fazer duas listagens e contar na mão, o backend devolve o
   resumo pronto em uma requisição.

## Instruções para execução e teste

### Requisitos

- **Node.js 22 ou superior** (o backend usa o módulo nativo `node:sqlite`).
- Celular com **Expo Go**, na **mesma rede Wi-Fi** do computador.

### Subir o backend

```bash
npm run server
```

Saída esperada:

```
MyHub API ouvindo em http://localhost:3333
Banco de dados: .../MyHub/server/data/myhub.db
```

O servidor escuta em `0.0.0.0`, então também responde pelo IP da máquina na
rede local, que é como o celular o alcança.

### Subir o aplicativo

```bash
npm install
npx expo start
```

Ler o QR Code com o Expo Go. O endereço do backend em uso aparece no rodapé da
tela *Início*.

### Testar a API sem o aplicativo

```bash
curl http://localhost:3333/api/health
```

```bash
curl -X POST http://localhost:3333/api/exercicios -H "Content-Type: application/json" -d "{\"nome\":\"Supino\"}"
```

```bash
curl http://localhost:3333/api/exercicios
```

Para ver a validação respondendo:

```bash
curl -X POST http://localhost:3333/api/exercicios -H "Content-Type: application/json" -d "{\"nome\":\"  \"}"
```

### Testar o comportamento sem servidor

1. Com o app já aberto e a lista carregada, encerrar o `npm run server`
   (`Ctrl + C`).
2. Puxar a lista para baixo: aparece a faixa amarela e os dados do cache.
3. Tentar adicionar um exercício: aparece o `Alert` dizendo que não foi possível
   falar com o servidor.
4. Subir o servidor de novo e tocar em **Tentar novamente**: a faixa some e a
   lista volta a vir do banco.

### Onde ficam os dados

Em `server/data/myhub.db`. A pasta está no `.gitignore`, então o banco não vai
para o repositório — ele é criado vazio na primeira execução. Para começar do
zero, basta apagar o arquivo e subir o servidor outra vez.
