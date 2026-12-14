# Etapa 9 — Módulo de Finanças

## Resumo

Novo módulo para a pessoa acompanhar o dinheiro do mês:

- **Renda mensal**: quanto ganha e em que dia o dinheiro cai.
- **Importação do CSV do Nubank**: fatura do cartão e extrato da conta, escolhidos
  no próprio celular.
- **Categorização automática** pelo nome do estabelecimento, com correção manual
  que o app lembra para as próximas importações.
- **Resumo do mês**: gastos, entradas, quanto da renda já foi gasto e gastos por
  categoria. Tocar numa categoria filtra a lista de transações. O total do mês
  também aparece em um cartão na tela Início.
- **Categorias editáveis**: a pessoa cria as próprias categorias e exclui as que
  não usa.

```
src/types/financas.ts                NOVO  Transacao, Renda, TipoDeTransacao
src/dominio/financas.ts              NOVO  leitura do CSV, categorias, resumo do mês, moeda
src/api/financas.ts                  NOVO  chamadas ao backend (importação em partes)
src/device/arquivos.ts               NOVO  seletor de arquivo (expo-document-picker)
src/screens/Finances.tsx             NOVO  tela de Finanças
src/components/GerenciarCategorias.tsx NOVO  folha para criar e excluir categorias
src/screens/FinanceHistory.tsx       NOVO  comparação entre meses
src/screens/Home.tsx                 cartão "Finanças do mês"
App.tsx                              rota Finances e item "Finanças" no menu
server/db.js                         tabelas transacoes, regras_de_categoria, categorias, configuracoes
server/repositorios/financas.js      NOVO  SQL do módulo
server/rotas/financas.js             NOVO  rotas e validação
server/rotas/resumo.js               gastos do mês e renda no /api/resumo
```

## Formatos aceitos

Os dois arquivos são exportados pelo app do Nubank. O app reconhece qual é
pelo cabeçalho, sem a pessoa precisar dizer.

**Fatura do cartão**

```
date,title,amount
2026-11-02,iFood,45.90
2026-11-04,Loja de Roupas - Parcela 2/5,120.00
2026-11-10,Pagamento recebido,-800.00
```

Valor positivo é compra; negativo é pagamento da fatura ou estorno.

**Extrato da conta**

```
Data,Valor,Identificador,Descrição
01/11/2026,-4.50,<uuid>,Compra no débito - MP *PADARIA
05/11/2026,2500.00,<uuid>,Transferência recebida pelo Pix - EMPRESA - <documento> - <banco> Agência: ... Conta: ...
```

Valor negativo é saída; positivo é entrada.

Internamente tudo segue a convenção do extrato (**negativo = saiu dinheiro**).
O leitor também aceita vírgula decimal (`45,90`, `- 1.234,56`), separador `;`,
campos entre aspas e o BOM de arquivos salvos no Windows.

## Regras importantes

**Não contar o mesmo gasto duas vezes.** As compras do cartão já vêm da
fatura. Por isso o "Pagamento de fatura" do extrato e o "Pagamento recebido" da
fatura são marcados como `interno` e não entram em gastos nem em entradas. O mesmo
vale para dinheiro guardado e resgatado de caixinha/RDB. Na lista, essas linhas
aparecem apagadas, com o texto "não entra na conta".

**Estorno abate o gasto.** Um estorno é um gasto com valor positivo, então o
total da categoria diminui.

**Reimportar é seguro.** Cada transação tem um identificador e o banco tem
`UNIQUE (origem, identificador)`:

- no extrato, é a coluna `Identificador` do próprio Nubank;
- na fatura, que não tem identificador, é `data|título|valor|ocorrência`. A
  ocorrência separa duas compras iguais no mesmo dia (dois cafés de R$ 5,00) e
  gera a mesma chave quando o mesmo arquivo é importado de novo.

Importar o mesmo arquivo duas vezes mostra "0 novas · N já estavam salvas".

**Privacidade.** A descrição do Pix traz nome, CPF/CNPJ parcial, banco, agência e
conta da outra pessoa. O app guarda **só o nome**: o resto é descartado na
leitura (`interpretarDescricaoDoExtrato`) e nunca chega ao servidor. Os testes
usam arquivos de exemplo com dados inventados; nenhum extrato real foi
colocado no repositório.

## Categorias

| Categoria | Exemplos de palavras |
|---|---|
| Alimentação | ifood, padaria, mercado, emporio, restaurante |
| Transporte | uber, 99app, posto, estacionamento, redemob |
| Moradia | aluguel, condomínio, energia, saneago, internet |
| Saúde | farmácia, drogaria, hospital, academia |
| Educação | faculdade, curso, alura, livraria |
| Assinaturas | netflix, spotify, hbo, disney, amazon prime |
| Compras | amazon, mercado livre, shopee, magalu |
| Lazer | cinema, ingresso, steam |
| Taxas | iof, juros, multa, tarifa, anuidade |
| Transferências | Pix/transferência enviada sem palavra conhecida |
| Receitas | entrada sem palavra conhecida |
| Outros | o que não casou com nada |

As palavras são conferidas em ordem, das mais específicas para as mais gerais
(`mercado livre` antes de `mercado`). Ao trocar a categoria de uma transação, a
chave "Usar também nas outras compras deste lugar" (ligada por padrão) grava uma
regra no servidor. A regra:

1. muda todas as transações já salvas do mesmo estabelecimento;
2. vale para as próximas importações, com prioridade sobre a sugestão automática.

A chave da regra ignora acentos, maiúsculas e a parcela (`Loja - Parcela 2/5`
→ `loja`), então a escolha feita em uma parcela vale para as outras.

### Ver por categoria

No cartão "Gastos por categoria", cada linha é um botão que mostra a quantidade
de transações. Tocar nela filtra a lista, e uma faixa acima da lista mostra a
categoria, quantas transações são e o total, com o botão "Ver todas". O uso
principal é abrir "Outros", reclassificar o que está lá e ver a lista esvaziar.

### Criar e excluir categorias

A lista de categorias fica no servidor (tabela `categorias`), começando pelas da
tabela acima. Há dois caminhos:

- o botão **"Criar ou excluir categorias"** abre uma folha com todas elas, um
  campo para criar e uma lixeira em cada categoria que pode ser excluída;
- dentro de uma transação, o chip **"+ Nova categoria"** cria a categoria e já a
  aplica à transação aberta.

Regras:

- O nome tem até 30 caracteres, e "saude" é recusado se já existe "Saúde"
  (acento e maiúscula não contam). São no máximo 40 categorias.
- **Outros, Receitas, Transferências e Movimentação interna são fixas**: o app
  as usa sozinho (a última, por exemplo, para o pagamento da fatura). Elas
  aparecem com um cadeado e sem lixeira.
- Ao excluir uma categoria, as transações dela vão para "Outros" e as regras
  que apontavam para ela são apagadas. Se a sugestão automática de uma
  importação futura apontar para uma categoria excluída (ex.: "Lazer"), a
  transação entra em "Outros".
- As categorias padrão são criadas só na primeira execução. Uma categoria padrão
  excluída não volta quando o servidor reinicia.

## Comparar meses

A tela **Comparar meses** abre pelo botão "Comparar com outros meses" da tela
de Finanças. Ela mostra:

- o total gasto no mês escolhido e uma frase como "R$ 225,00 acima da média dos
  2 meses anteriores", com ícone de seta, além da cor;
- um gráfico de barras dos últimos 6 meses. Todas as barras são azuis, e o mês
  escolhido aparece no tom escuro, com o valor escrito em cima. Uma linha cinza
  marca a média dos outros meses. Tocar numa barra mostra o valor daquele mês;
- acima do gráfico, uma fileira de botões ("Todas", "Alimentação",
  "Transporte"...) escolhe o que o gráfico mostra: o total ou **uma categoria mês
  a mês**. Com uma categoria escolhida aparecem:
  - quanto ela pesou no total: "Transporte foi 40% dos gastos de novembro (nos
    outros meses, 15%)". É isso que separa "gastei mais com tudo" de "gastei
    muito com transporte em relação ao resto";
  - o botão "Ver transações de Transporte em novembro", que volta para Finanças
    já filtrada;
- logo abaixo do gráfico, uma tabela mês a mês com os mesmos números em texto: o
  valor, a fatia do mês (com categoria escolhida) e se o mês ficou acima,
  abaixo ou na média dos outros. Ela também serve de versão acessível do gráfico;
- a comparação por categoria: gasto do mês, média, diferença em reais e em %, e
  a situação ("acima da média", "abaixo da média", "na média", "não tinha antes").
  Tocar numa categoria leva essa categoria para o gráfico.

Regras da comparação (`compararMeses` em `src/dominio/financas.ts`):

- **A média usa só os meses que têm dados.** Um mês que a pessoa não importou
  aparece no gráfico com "—" e não entra na média. Sem isso, um mês vazio
  puxaria a média para baixo e tudo pareceria "acima da média".
- **Fora da média = pelo menos 10% e pelo menos R$ 10,00 de diferença.** As
  duas condições juntas evitam alarme por centavos: um cafezinho de R$ 8 a mais
  é 40%, mas não importa.
- Sem nenhum mês anterior com dados, a tela pede para importar os meses
  anteriores em vez de comparar com zero.
- No gráfico e na tabela (`serieMensal`), cada mês é comparado com a média dos
  **outros** meses com dados da janela. Assim dá para achar qual mês fugiu do
  normal, e não só o mês escolhido.

O gráfico segue as boas práticas de visualização: uma só cor para magnitude,
o destaque por tom e não por outra cor, rótulo só no valor que importa, a linha
de média discreta, e a situação de cada categoria com ícone e texto, nunca só
com cor (pensando em daltonismo).

## API

| Método | Caminho | O que faz |
|---|---|---|
| GET | `/api/financas/transacoes?mes=AAAA-MM` | transações do mês |
| DELETE | `/api/financas/transacoes?mes=AAAA-MM` | apaga o mês (para refazer uma importação) |
| POST | `/api/financas/importacoes` | `{ transacoes: [...] }`, até 300 por envio → `{ importadas, repetidas }` |
| PUT | `/api/financas/transacoes/{id}` | `{ categoria, lembrar }` → `{ transacao, alteradas }` |
| DELETE | `/api/financas/transacoes/{id}` | apaga uma transação |
| GET PUT | `/api/financas/renda` | `{ valorMensal, diaDoPagamento }` |
| GET | `/api/financas/categorias` | `[{ nome, fixa }]` |
| POST | `/api/financas/categorias` | `{ nome }` → 201; 409 se já existe parecida |
| DELETE | `/api/financas/categorias/{nome}` | → `{ movidas }`; 400 se for fixa |
| GET | `/api/financas/historico?ate=AAAA-MM&meses=6` | totais por mês e categoria (2 a 24 meses), com `temDados` |

O `/api/resumo` ganhou `financas: { gastosDoMes, rendaMensal }` para o cartão
da tela Início.

O CSV é lido **no aplicativo**, e o servidor recebe as transações já
interpretadas. Isso evita subir o arquivo inteiro e mantém o backend sem
dependências. Mesmo assim, o servidor confere cada campo (origem e tipo de uma
lista fechada, data real, valor numérico, tamanhos máximos). Um
item inválido recusa o envio inteiro, e a gravação é feita dentro de uma
transação do SQLite (tudo ou nada). O app manda arquivos grandes em partes de 200
para caber no limite de 100 KB do corpo da requisição.

## Interface e Lei de Fitts

A tela nova já segue o retorno da apresentação anterior:

- todo alvo de toque tem **no mínimo 48 dp** de altura (setas do mês, linhas da
  lista, opções de categoria, campos e botões);
- a ação principal, "Importar CSV do Nubank", é o maior botão da tela (56 dp,
  largura total);
- a escolha de categoria abre em uma folha que sobe da parte de baixo da tela,
  perto do polegar, com as opções em "chips" grandes;
- "Apagar" fica no canto oposto a "Fechar" e longe das categorias, e ainda pede
  confirmação, para evitar toque destrutivo por engano.

## Testes

| Arquivo | O que cobre |
|---|---|
| `src/dominio/__tests__/financas.test.ts` | CSV, valores, datas, formatos, descrições do extrato, categorias, importação, resumo, renda, meses, moeda (49 testes) |
| `src/api/__tests__/financas.test.ts` | envio em partes e caminhos com mês/id codificados |
| `src/device/__tests__/arquivos*.test.ts` | seletor de arquivo: ok, cancelado, grande demais, erro, módulo ausente |
| `src/screens/__tests__/FinanceHistory.test.tsx` | comparação: total x média, gráfico (toque nas barras, mês sem dados), categoria mês a mês com fatia do total, troca de mês, erro |
| `src/screens/__tests__/Finances.test.tsx` | tela inteira: resumo, meses, filtro por categoria, importação, renda, troca/criação/exclusão de categoria, erros |
| `server/__tests__/financas.test.js` | rotas: renda, importação com repetidas, validação, regras de categoria, criação/exclusão de categorias, exclusão, resumo |

Resultado: **app 301 testes (94,4 % das linhas)** e **backend 46 testes (98,4 %
das linhas)**. Lint e `tsc --noEmit` sem erros.
