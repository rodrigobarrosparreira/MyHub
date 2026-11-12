# Etapa 6 — Integração com API ou serviço externo

## API utilizada

**BrasilAPI** — conjunto de APIs públicas sobre dados do Brasil, mantido pela
comunidade e disponível em <https://brasilapi.com.br>.

Dentro dela, o recurso usado é o de **feriados nacionais**.

| Item | Valor |
|---|---|
| Serviço | BrasilAPI |
| Base URL | `https://brasilapi.com.br/api` |
| Documentação | <https://brasilapi.com.br/docs> |
| Protocolo | HTTPS, REST, respostas em JSON |
| Autenticação | **nenhuma** — a API é pública e não usa chave, token ou cadastro |
| Custo | gratuita |

### Por que essa API

O MyHub é um app de organização do dia a dia, e os lembretes são a sua área mais
usada. Saber quando caem os feriados nacionais é exatamente o tipo de informação
que o aplicativo não tem como calcular sozinho — datas como Carnaval, Sexta-feira
Santa e Corpus Christi dependem da Páscoa e mudam todo ano. Buscar isso em um
serviço externo resolve um problema real do app, em vez de ser uma integração
colocada só para cumprir o enunciado.

Somando a isso: é gratuita, não exige credencial (então nada sensível precisa
entrar no repositório) e responde em português.

## Endpoint utilizado

### Consulta de feriados de um ano

```
GET https://brasilapi.com.br/api/feriados/v1/{ano}
```

| Item | Valor |
|---|---|
| Método HTTP | `GET` |
| Tipo de operação | **consulta de dados** |
| Parâmetro | `ano` — inteiro entre 1900 e 2199, enviado no caminho |
| Cabeçalho enviado | `Accept: application/json` |
| Corpo enviado | nenhum (é um GET) |
| Tempo limite no app | 10 segundos |

Exemplo real:

```
GET https://brasilapi.com.br/api/feriados/v1/2026
```

## Estrutura dos dados

### Dados enviados

Nada no corpo. O único dado que o aplicativo manda é o **ano**, no próprio
caminho da URL. Não há cabeçalho de autenticação, cookie nem identificação do
usuário — a requisição não carrega nenhuma informação pessoal.

### Dados recebidos em caso de sucesso (HTTP 200)

Um array de objetos:

```json
[
  { "date": "2026-01-01", "name": "Confraternização mundial", "type": "national", "weekday": "quinta-feira" },
  { "date": "2026-02-16", "name": "Carnaval",                 "type": "national", "weekday": "segunda-feira" },
  { "date": "2026-12-25", "name": "Natal",                    "type": "national", "weekday": "sexta-feira" }
]
```

| Campo | Tipo | Significado |
|---|---|---|
| `date` | string | data do feriado em `AAAA-MM-DD` |
| `name` | string | nome do feriado |
| `type` | string | abrangência; neste endpoint vem sempre `"national"` |
| `weekday` | string | dia da semana (campo extra, **não usado** pelo app) |

O tipo correspondente no aplicativo está em `src/types/feriado.ts` e mantém de
propósito os nomes em inglês da API, para ficar claro, lendo o código, o que veio
de fora.

O app **não usa** o campo `weekday`: o dia da semana é calculado a partir de
`date`, assim a tela continua correta mesmo se esse campo extra deixar de vir.

### Dados recebidos em caso de erro (HTTP 404)

```json
{
  "message": "Ano fora do intervalo suportado entre 1900 e 2199.",
  "type": "feriados_range_error",
  "name": "NotFoundError"
}
```

O aplicativo lê o campo `message` e mostra esse texto direto na tela, sem
substituir por uma mensagem genérica.

## Fluxo de comunicação

```
  Tela Feriados                src/api/feriados.ts            BrasilAPI
  (Holidays.tsx)               (cliente do serviço)
       |                              |                           |
       |  carregar(ano)               |                           |
       |----------------------------->|                           |
       |                              |  GET /feriados/v1/2026    |
       |                              |-------------------------->|
       |   [estado: carregando]       |                           |
       |                              |      200 + array JSON     |
       |                              |<--------------------------|
       |                              | confere o formato de cada |
       |                              | item e descarta o resto   |
       |   lista de feriados          |                           |
       |<-----------------------------|                           |
       |   [estado: sucesso / vazio]  |                           |
```

Passo a passo:

1. A tela `src/screens/Holidays.tsx` é aberta pelo menu circular (**Feriados**)
   ou pelo atalho na tela de Lembretes.
2. Um `useEffect` dispara `buscarFeriados(ano)` sempre que o ano muda.
3. `src/api/feriados.ts` monta a URL, usa `fetch` com `AbortController` para o
   tempo limite de 10 s e envia a requisição.
4. A resposta é lida como texto e convertida com `JSON.parse`.
5. Se o status não for de sucesso, o `message` da BrasilAPI vira um
   `ErroDoServicoExterno`.
6. Se for sucesso, o app confere que a resposta é mesmo um array e que cada item
   tem `date` e `name` como string. Itens fora do formato são descartados, para
   um campo faltando não derrubar a tela.
7. A tela aplica o filtro "apenas os que ainda vão acontecer" e desenha a lista.

### Integração com o backend da Etapa 5

Cada feriado da lista tem um botão **Lembrete**. Ao tocar nele, o aplicativo:

1. agenda a notificação local para as **09:00** do dia do feriado;
2. envia `POST /api/lembretes` para o **backend do próprio projeto**
   (`server/`), com o título `Feriado: {nome}`;
3. se o backend recusar, cancela a notificação agendada e mostra o motivo.

Ou seja, o dado consultado no serviço externo vira um registro no banco SQLite
do projeto — a Etapa 6 encosta na Etapa 5 em vez de ficar isolada.

Repare que a data precisa ser convertida com cuidado: `new Date("2026-12-25")`
seria lido como meia-noite em **UTC**, o que no horário de Brasília cai no dia
24. Por isso `dataDoFeriado()` separa ano, mês e dia na mão e monta a data no
fuso do aparelho.

## Tratamento dos estados

Todos os quatro estados pedidos no enunciado existem na tela de Feriados.

| Estado | Quando acontece | O que aparece |
|---|---|---|
| **Carregamento** | enquanto a requisição está no ar | `ActivityIndicator` com o texto "Consultando os feriados na BrasilAPI..." (`src/components/Carregando.tsx`) |
| **Sucesso** | HTTP 200 com feriados na lista | lista de cards com nome, data, dia da semana e o botão **Lembrete** |
| **Erro** | HTTP de erro, resposta fora do formato, ou falha de rede | faixa **vermelha** (erro do serviço) ou **amarela** (celular sem internet) com a mensagem e o botão **Tentar novamente** |
| **Ausência de dados** | HTTP 200 mas nenhum feriado a mostrar | ícone de calendário vazio e o texto "Nenhum feriado ainda por vir em {ano}.", com a dica de desmarcar o filtro |

Detalhes de implementação:

- Os estados são quatro variáveis na tela: `carregando`, `erro`, `semConexao` e
  a própria lista `feriados`.
- "Sem internet" e "o serviço recusou" são tratados como coisas diferentes:
  `ErroDoServicoExterno` guarda a flag `semConexao`, e a faixa muda de cor e de
  texto de acordo.
- O botão **Tentar novamente** refaz a mesma consulta sem precisar sair da tela.
- Puxar a lista para baixo (*pull to refresh*) também refaz a consulta.
- Durante a criação do lembrete, o botão daquele feriado fica desabilitado e
  escrito "Criando...", e o resultado aparece como faixa verde ou `Alert`.

## Instruções para executar e testar a integração

### Pré-requisitos

- Backend rodando (`npm run server`) — necessário só para o botão **Lembrete**;
  a consulta dos feriados funciona sem ele.
- Aparelho com **acesso à internet** (a BrasilAPI é um serviço na nuvem; não
  basta estar na rede local).

### Testar o estado de sucesso

1. `npx expo start` e abrir o app no Expo Go.
2. Abrir o menu circular e escolher **Feriados** (ou ir em *Lembretes* e tocar
   em "Criar a partir de um feriado nacional").
3. Aparece o indicador de carregamento e, em seguida, a lista dos feriados que
   ainda vão acontecer no ano corrente.
4. Usar as setas `‹` e `›` para trocar de ano e ver a consulta sendo refeita.

### Testar o estado de ausência de dados

Escolher um **ano já passado** com o filtro "Mostrar apenas os que ainda vão
acontecer" marcado: a BrasilAPI responde 200 com os 14 feriados, nenhum deles
está no futuro, e a tela mostra o estado vazio. Desmarcar o filtro faz a lista
reaparecer.

### Testar o estado de erro

- **Erro vindo do serviço:** navegar até um ano fora do intervalo aceito (antes
  de 1900 ou depois de 2199). A BrasilAPI responde 404 e a tela mostra a faixa
  vermelha com a mensagem *"Ano fora do intervalo suportado entre 1900 e 2199."*
- **Erro de rede:** colocar o celular em modo avião e tocar em **Tentar
  novamente**. A tela mostra a faixa amarela pedindo para verificar a conexão.

### Testar a integração com o backend

1. Com o `npm run server` rodando, tocar em **Lembrete** em qualquer feriado
   futuro.
2. Aparece a faixa verde "Lembrete criado para {feriado}.".
3. Ir para a tela **Lembretes**: o lembrete está lá, às 09:00 do dia do feriado.
4. Conferir que ele foi mesmo para o banco:

```bash
curl http://localhost:3333/api/lembretes
```

5. Para ver o tratamento de erro desse caminho, encerrar o `npm run server` e
   tocar em **Lembrete** de novo: aparece o `Alert` dizendo que não foi possível
   falar com o servidor, e a notificação que havia sido agendada é cancelada.

### Testar a API fora do aplicativo

```bash
curl https://brasilapi.com.br/api/feriados/v1/2026
```

```bash
curl -i https://brasilapi.com.br/api/feriados/v1/1800
```

## Configuração do serviço

**Não há nada para configurar e nada a esconder.** A BrasilAPI é pública: não
exige cadastro, chave de API, token nem cabeçalho de autenticação. Por isso:

- não existe arquivo de credenciais neste repositório;
- nenhuma chave, token ou senha foi incluída no código ou no histórico do Git;
- a única constante relacionada ao serviço é a base URL, declarada em
  `src/api/feriados.ts`:

```ts
export const BRASIL_API_URL = "https://brasilapi.com.br/api";
```

Se um dia o serviço passar a exigir credencial, o lugar de colocá-la será uma
variável de ambiente lida pelo backend (`server/`), que faria a chamada no lugar
do aplicativo — nunca uma constante no código do app, porque o bundle do app
fica no aparelho do usuário e pode ser lido.

## Arquivos envolvidos

| Arquivo | Papel |
|---|---|
| `src/api/feriados.ts` | cliente HTTP do serviço externo, erros e validação do formato |
| `src/types/feriado.ts` | formato dos dados recebidos |
| `src/screens/Holidays.tsx` | tela, os quatro estados e a criação do lembrete |
| `src/components/Aviso.tsx` | faixa de erro, aviso e sucesso |
| `src/components/Carregando.tsx` | estado de carregamento |
| `src/api/lembretes.ts` | gravação do lembrete no backend do projeto |
| `App.tsx`, `src/types/navigation.ts` | rota e item "Feriados" no menu circular |
