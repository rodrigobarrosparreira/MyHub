# Etapa 12 — Sincronização com o banco (Open Finance)

## Resumo

Até a etapa 11, as transações entravam só pelo CSV que a pessoa exporta do
app do Nubank. Agora o **servidor** busca as transações sozinho no banco, pelo
**Open Finance**, usando o plano pessoal gratuito do Pluggy (**Meu Pluggy**).

- O Nubank não tem API para pessoa física. O Open Finance é o caminho oficial,
  regulado pelo Banco Central: você autoriza o compartilhamento uma vez no app
  do banco, e ninguém recebe a sua senha.
- O Pluggy é a ponte: ele lê os dados pelo Open Finance e entrega numa API
  comum. O plano pessoal é gratuito (até 5 bancos do mesmo CPF, só para uso
  próprio).
- **Não é em tempo real.** O Pluggy atualiza os dados 1 vez por dia, e os
  bancos mandam com alguns dias de atraso. O servidor consulta a cada 6 horas e
  quando você toca em "Sincronizar agora".
- É opcional. Sem as variáveis `PLUGGY_*`, o app funciona como antes, só com CSV.

```
server/openfinance/cliente.js            NOVO  API do Pluggy: autenticação, contas, transações (paginação por cursor)
server/openfinance/converter.js          NOVO  transação do Pluggy -> formato do app (função pura)
server/openfinance/categorias.js         NOVO  categorização (mesmas palavras do app + categoria do Pluggy)
server/openfinance/sincronizacao.js      NOVO  rodada de sincronização, data de início, situação, agendamento
server/repositorios/sincronizacao.js     NOVO  data de início e situação guardadas no banco
server/rotas/financas.js                 MUDOU GET/POST /api/financas/sincronizacao; CSV não duplica o período do banco
server/config.js / server/index.js       MUDOU variáveis PLUGGY_* e início da sincronização periódica
src/screens/Finances.tsx                 MUDOU cartão "Sincronização com o banco" e botão "Sincronizar agora"
src/dominio/financas.ts                  MUDOU textos da situação e do resultado da importação
src/api/financas.ts / src/api/http.ts    MUDOU chamadas novas; tempo limite maior para sincronizar
```

## Como configurar (uma vez)

Os passos 1 a 6 são os que o Pluggy indica em
[pluggy.ai/meu-pluggy](https://www.pluggy.ai/meu-pluggy).

1. **Crie sua conta no Meu Pluggy** em [meu.pluggy.ai](https://meu.pluggy.ai).
2. **Conecte o Nubank** dentro do Meu Pluggy e conclua a autorização no app do
   Nubank. A conexão só vale quando aparece listada no Meu Pluggy.
3. **Crie sua conta no Dashboard** em [dashboard.pluggy.ai](https://dashboard.pluggy.ai),
   de preferência com o mesmo e-mail. O aviso de "trial de 15 dias" não afeta o
   plano pessoal.
4. **Crie uma aplicação** no Dashboard (uma só serve para todos os bancos).
5. **Copie o Client ID e o Client Secret** da aba "Aplicação".
6. **Crie uma conexão na aplicação com o conector "MeuPluggy"** (não o
   conector do banco, nem Sandbox). Repita para cada banco.
7. **Copie o Item ID** de cada conexão (um UUID) na lista de conexões do
   Dashboard. A API do plano pessoal não lista as conexões, por isso o ID vai
   no `.env`.
8. No computador que roda o servidor, preencha o `server/.env`:

   ```bash
   PLUGGY_CLIENT_ID=...
   PLUGGY_CLIENT_SECRET=...
   PLUGGY_ITEM_IDS=uuid-do-nubank          # vários bancos: separados por vírgula
   PLUGGY_INICIO=                          # opcional, ver "Sem duplicar com o CSV"
   ```

9. Suba o servidor (`npm run server`). Ele mostra
   `Open Finance ligado: 1 banco(s), sincronização a cada 6 h.` e já faz a
   primeira sincronização.

O Client Secret dá acesso aos seus dados bancários. Ele fica só no
`server/.env`, que o Git ignora. Nunca coloque em commit, chat ou print; se
vazar, gere outro no Dashboard.

## Como funciona

```
Nubank ──Open Finance──> Pluggy (atualiza 1x/dia)
                            │
          a cada 6 h e no botão "Sincronizar agora"
                            ▼
            servidor do MyHub (server/openfinance)
             converte, categoriza e grava no SQLite
                            │
                            ▼
                 app: tela de Finanças
```

A cada rodada, para cada banco configurado:

1. Consulta a conexão (`GET /items/{id}`) para saber se a autorização ainda vale.
2. Lista as contas (`GET /accounts?itemId=`). Só a **conta corrente** e o
   **cartão de crédito** entram; poupança e investimentos ficam de fora.
3. Busca as transações (`GET /v2/transactions`), seguindo a paginação.
4. Converte cada uma para o formato do app, o mesmo do CSV:
   - conta: valor negativo = saída (igual ao extrato);
   - cartão: a compra chega positiva e vira negativa (igual à fatura);
     pagamento de fatura vira "movimento interno"; estorno abate o gasto;
   - pagamento de fatura, caixinha (RDB) e transferência para si mesmo não
     contam como gasto nem como entrada;
   - lançamentos **pendentes** são ignorados: podem mudar ou sumir;
   - CPF, CNPJ e dados bancários de terceiros são tirados da descrição.
5. Grava com a mesma função da importação do CSV. Cada transação do Pluggy tem
   um ID fixo (`pluggy:<id>`), então buscar o mesmo período de novo não
   duplica nada.

Cada rodada busca de novo os **últimos 30 dias** desde o último sucesso, para
pegar o que o banco mandou atrasado.

### Categorias

A categoria sugerida segue esta ordem:

1. A categoria que **você** escolheu antes para o mesmo estabelecimento
   ("lembrar para os próximos").
2. As mesmas palavras usadas no CSV (`ifood` = Alimentação, `uber` = Transporte...).
   Um teste compara a lista do servidor com a do app e falha se uma mudar sem a outra.
3. A categoria que o Pluggy dá à transação ("Groceries", "Gas stations"...).
4. Entrada = Receitas; Pix e transferência = Transferências; o resto = Outros.

### Sem duplicar com o CSV

O mesmo gasto não pode entrar pelo CSV e pelo banco, porque os dois têm
identificadores diferentes. Por isso existe uma **data de início** para cada
origem (conta e cartão):

- **antes** dela valem os CSVs que você já importou;
- **a partir** dela, só o Open Finance. Um CSV que cobre esse período ainda pode
  ser importado: as linhas anteriores à data entram, as outras são ignoradas, e
  o app avisa ("4 já vêm do banco").

Na primeira sincronização que dá certo, a data é calculada e guardada: o dia
seguinte à última transação importada por CSV daquela origem ou, se não houver
nenhuma, o começo do mês de 5 meses atrás (6 meses de histórico para a tela de
comparação). Para escolher a data, use `PLUGGY_INICIO=AAAA-MM-DD`.

### Quando a autorização vence

O consentimento do Open Finance tem validade. Quando vence, o Pluggy marca a
conexão como `LOGIN_ERROR` ou `OUTDATED`, e o app mostra:
"A autorização do Open Finance venceu (Nubank). Reconecte em meu.pluggy.ai."
É só refazer a conexão no Meu Pluggy. No plano pessoal não dá para fazer isso
pelo app.

## Endpoints novos

| Método | Caminho | O que faz |
|---|---|---|
| GET | `/api/financas/sincronizacao` | Situação: configurada, última sincronização, data de início, bancos e erros. Sem IDs das conexões. |
| POST | `/api/financas/sincronizacao` | Sincroniza agora e responde quando termina (`409` se não estiver configurada). Se já houver uma rodada em andamento, espera por ela. |

`POST /api/financas/importacoes` passou a devolver também `daSincronizacao`:
quantas linhas do CSV ficaram de fora por já virem do banco.

## Segurança

- Client Secret e Item IDs só no `server/.env` (ignorado pelo Git). O app
  nunca os recebe.
- Mensagens de erro do Pluggy chegam ao app sem o segredo e sem a query string.
- O `next` da paginação só é seguido se for uma query string; o endereço é
  sempre o da API do Pluggy.
- Configuração pela metade (só o Client ID, por exemplo) ou Item ID fora do
  formato UUID impede o servidor de subir, com a explicação.

## Limitações

- Atualização diária, com atraso de alguns dias. Para ver um gasto na hora,
  ficou como possível próximo passo ler as notificações do Nubank no Android
  (transação provisória, confirmada depois pelo Open Finance).
- O Open Finance não informa o número da parcela ("3/10"); a parcela aparece
  só com o nome do estabelecimento.
- Só conta corrente e cartão de crédito.
- Os nomes das categorias do Pluggy não foram conferidos um a um: o servidor
  procura palavras (em inglês e em português), então uma categoria nova do
  Pluggy cai em Outros até ganhar uma palavra.

## Testes

`server/__tests__/openfinance.test.js` (nenhuma chamada sai para a internet:
o Pluggy é simulado):

- conversão de compras, estornos, pagamento de fatura, Pix, caixinha, débito;
  pendentes e dados incompletos ignorados; fuso de Brasília; limpeza de CPF/CNPJ;
- cliente: autenticação reaproveitada e renovada, paginação, erros explicados
  sem o segredo, `next` estranho;
- configuração das variáveis;
- sincronização: data de início a partir do CSV, revisão de 30 dias sem
  duplicar, CSV do período sincronizado ignorado, banco com erro sem impedir os
  outros, rodadas simultâneas viram uma, situação sem os IDs das conexões.

No app: textos da situação (`src/dominio/__tests__/financas.test.ts`), chamadas
(`src/api/__tests__/financas.test.ts`) e o cartão na tela de Finanças
(`src/screens/__tests__/Finances.test.tsx`).
