# Etapa 10 — Calendário integrado

## Resumo

Um calendário mensal, no estilo do Google Agenda, que junta num lugar só tudo o
que o app já sabe sobre datas:

| No calendário | De onde vem | Tocar leva para |
|---|---|---|
| Feriados nacionais | BrasilAPI (Etapa 6) | Feriados, no ano do feriado, com ele destacado |
| Dia do pagamento | renda em Finanças (Etapa 9) | Finanças, no mês |
| Contas fixas (despesas esperadas) | **nova** tela Contas fixas | Contas fixas, com a conta destacada |
| Lembretes, com a hora | Lembretes (Etapa 5) | Lembretes, com o lembrete destacado |
| Treinos planejados e feitos | **novos** dias da semana de cada exercício + registros de treino | o Exercício |
| Gastos do dia | extrato e fatura importados (Etapa 9) | Finanças, mostrando só as transações daquele dia |

```
src/dominio/calendario.ts             NOVO  monta os eventos de cada dia (regra pura)
src/screens/Calendar.tsx              NOVO  grade do mês + lista do dia escolhido
src/screens/Bills.tsx                 NOVO  contas fixas: criar, alterar, excluir
src/screens/Exercise.tsx              escolha dos dias da semana do treino
src/screens/Gym.tsx                   mostra os dias de cada exercício
src/screens/Finances.tsx              abre filtrada por um dia
src/screens/Reminders.tsx             destaca o lembrete vindo do calendário
src/screens/Holidays.tsx              abre no ano e no feriado vindos do calendário
src/dominio/financas.ts               validarConta, filtrarPorDia
src/api/financas.ts, exercicios.ts    contas fixas e dias do treino
App.tsx                               rotas Calendar e Bills; "Calendário" no menu
server/db.js                          tabela contas_fixas; coluna exercicios.dias_da_semana (migração)
server/repositorios/*.js, rotas/*.js  rotas novas (abaixo)
```

## A tela

- **Cabeçalho**: setas para o mês anterior e o próximo, e o botão "Hoje".
- **Legenda que filtra**: uma fileira com os seis tipos (Feriados, Pagamento,
  Contas, Lembretes, Treinos, Gastos), cada um com a sua cor. Tocar num tipo
  esconde ou mostra esse tipo na grade e na lista.
- **Grade do mês**, de domingo a sábado. Hoje tem um anel azul; o dia escolhido
  fica preenchido. Embaixo de cada número aparecem pontinhos com as cores dos
  tipos que acontecem naquele dia. Os dias do mês vizinho aparecem apagados, e
  tocar num deles já troca de mês.
- **Lista do dia escolhido**: cada evento com ícone, cor, título e detalhe
  ("R$ 1.200,00 · Moradia", "Feito: 40 kg · 3x10", "R$ 50,50 · 2 transações").
  Lembretes mostram a hora; lembretes concluídos e treinos feitos levam um
  sinal de "feito". Tocar abre a tela de onde aquela informação vem.
- **Atalhos** para Contas fixas e para os dias de treino.

A cor nunca aparece sozinha: na lista cada tipo tem ícone e texto, e o leitor
de tela lê o tipo, a hora, o título e o detalhe.

## Regras (src/dominio/calendario.ts)

- Tudo é calculado no **fuso do aparelho**: um lembrete às 23h30 de São Paulo
  fica no dia certo, mesmo que em UTC já seja o dia seguinte.
- **Treinos**: aparecem em todo dia da semana marcado no exercício
  ("Treino planejado") e também em qualquer dia com registro, mesmo fora do
  plano ("Feito: ..."). Um exercício sem dias e sem registro no mês não aparece.
- **Contas e pagamento no dia 31** (ou 29, 30) caem no último dia dos meses mais
  curtos.
- **Gastos do dia** somam só o que é gasto. Pagamento de fatura e caixinha
  (movimentação interna) e entradas ficam de fora; um estorno sozinho não vira
  "gasto".
- Dentro do dia, a ordem é: feriado, pagamento, contas, lembretes (pela hora),
  treinos e gastos.

## Carregamento

O calendário busca as fontes ao mesmo tempo (`Promise.allSettled`). Se uma
falhar (por exemplo, a BrasilAPI sem internet), as outras aparecem normalmente
e uma faixa amarela diz o que não carregou, com "Tentar novamente". Os feriados
de cada ano ficam guardados enquanto a tela está aberta, para não consultar a
BrasilAPI a cada troca de mês. Sem servidor, os treinos saem do cache do
aparelho. A tela recarrega ao receber o foco: depois de marcar os dias de um
treino ou criar uma conta, o calendário já volta atualizado.

## Navegação até o item

Cada evento guarda um `destino` (tela + parâmetros). As telas de destino
aceitam esses parâmetros:

| Tela | Parâmetros | O que faz |
|---|---|---|
| Finanças | `{ mes, dia? }` | abre no mês; com `dia`, mostra só aquele dia (faixa com "Ver todas") |
| Lembretes | `{ destaque }` | borda azul no lembrete e rolagem até ele |
| Feriados | `{ ano, data }` | abre no ano, com o ano inteiro e o feriado destacado |
| Contas fixas | `{ destaque }` | borda na conta e rolagem até ela |
| Exercício | `{ id, nome }` | o histórico do exercício |

Assim como já era em Finanças, os parâmetros novos são aplicados durante a
renderização (e não num efeito), para funcionar também quando a tela de destino
já está aberta na pilha.

## Atalho na tela inicial

A tela Início ganhou o cartão **Hoje**, o primeiro da lista: mostra a data e
até três eventos do dia (com o ícone e a cor de cada tipo) e "+N no calendário"
quando há mais. Tocar no cartão abre o Calendário. A busca dos dados é a mesma
do calendário (`src/api/calendario.ts`), e os feriados de um ano consultados
numa tela não são consultados de novo na outra.

## Menu

O item "Feriados" do menu circular virou **"Calendário"**: os feriados
continuam a um toque, no próprio calendário (e no atalho da tela de Lembretes).

A tela **Saúde** saiu: ela só tinha um botão que levava para Treino. O item do
menu agora abre Treino direto, um toque a menos. O menu ficou com seis itens:
Início, Treino, Finanças, Lembretes, Calendário e Perfil.

## API

| Método | Caminho | O que faz |
|---|---|---|
| PUT | `/api/exercicios/{id}/dias` | `{ diasDaSemana: [1, 3, 5] }` (0 = domingo); 400 se repetir ou sair de 0 a 6 |
| GET POST | `/api/financas/contas` | contas fixas, em ordem de vencimento; `{ nome, valor, dia, categoria }` |
| PUT DELETE | `/api/financas/contas/{id}` | altera ou exclui |

`GET /api/exercicios` e `/api/exercicios/{id}` passaram a trazer
`diasDaSemana`. Bancos criados antes desta etapa ganham a coluna nova
automaticamente ao subir o servidor (`ALTER TABLE` só quando ela não existe).
Excluir uma categoria move as contas fixas dela para "Outros", como já
acontecia com as transações.

## Interface e Lei de Fitts

- dias da grade com 52 dp de altura; setas, "Hoje", filtros da legenda, dias da
  semana do treino e chips de categoria com no mínimo 48 dp;
- cada evento da lista é uma linha inteira tocável (60 dp);
- em Contas fixas, "Excluir" fica separado do resto da linha e pede
  confirmação.

## Dados de demonstração

`npm run demo` (arquivo `server/demo.js`) recria um banco separado,
`server/data/demo.db`, com dados inventados e sobe o servidor com ele. Também
gera em `demo/` a fatura e o extrato do mês atual (até o dia de hoje) para
importar ao vivo. O roteiro e os detalhes estão no README, na seção
"Demonstração".

O app foi testado de ponta a ponta com esses dados num emulador Android
(Pixel 7, Android 16, Expo Go), como um usuário: importação dos dois CSVs,
comparação por categoria, calendário e a abertura de cada tipo de evento. O
teste encontrou e corrigiu:

- chaves repetidas nos botões dos dias do treino ("Q" e "S" aparecem duas vezes);
- o valor em cima da barra cortado ("R$ 5.075,...") — agora sem centavos;
- o rótulo da média em cima da barra do mês escolhido — agora fica à esquerda;
- o dia escolhido no calendário desenhado como quadrado no Android;
- a rolagem até o item destacado (Feriados e Lembretes) falhando quando o item
  ainda não tinha sido desenhado.

## Testes

| Arquivo | O que cobre |
|---|---|
| `src/dominio/__tests__/calendario.test.ts` | grade do mês (4, 5 e 6 semanas), último dia do mês, todas as fontes no dia certo, ordem, treinos planejados x feitos, gastos sem fatura/entrada/estorno, destinos |
| `src/screens/__tests__/Calendar.test.tsx` | eventos do dia, navegação de cada tipo, legenda que filtra, troca de mês e "Hoje", falha parcial com "Tentar novamente", atalhos |
| `src/screens/__tests__/Bills.test.tsx` | total, criar com validação, alterar, excluir com confirmação, erros |
| `Exercise`, `Finances`, `Reminders`, `Holidays` (testes das telas) | dias do treino (e desfazer no erro), filtro por dia, destaque, abertura vinda do calendário |
| `server/__tests__/api.test.js`, `financas.test.js` | dias do treino e contas fixas: validação, ordem, 404, categoria excluída |

Resultado: **app 332 testes (94,3 % das linhas)** e **backend 47 testes (98,6 %
das linhas)**. Lint e `tsc --noEmit` sem erros.
