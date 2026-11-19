# Etapa 7 — Gerenciamento de estado global e recursos do dispositivo

## Resumo

| Item | Escolha |
|---|---|
| Mecanismo de estado global | **Context API + `useReducer`** do próprio React |
| Estados globais | **perfil do usuário** (nome e foto) e **lembretes** (lista compartilhada) |
| Recurso nativo | **câmera e galeria de fotos** (`expo-image-picker`), com o arquivo guardado na pasta do app (`expo-file-system`) |
| Permissões | câmera e acesso às fotos |

Arquivos criados ou alterados nesta etapa:

```
src/state/index.tsx              junta os provedores (<EstadoGlobal>)
src/state/PerfilContext.tsx      estado global do perfil
src/state/LembretesContext.tsx   estado global dos lembretes
src/device/fotos.ts              câmera e galeria (único arquivo que fala com o hardware)
src/storage/perfil.ts            perfil gravado no aparelho
src/types/perfil.ts              tipo do perfil e iniciais do nome
src/components/Avatar.tsx        foto do perfil, com iniciais como reserva
src/screens/Profile.tsx          tela de Perfil
App.tsx                          provedores por fora da navegação + rota e item de menu
src/screens/Home.tsx             usa perfil e lembretes do estado global
src/screens/Reminders.tsx        passou a consumir o estado global
src/screens/Holidays.tsx         cria lembrete pela ação do estado global
src/components/RadialMenu.tsx    botão do menu mostra a foto do perfil
src/components/Aviso.tsx         botão da faixa com texto configurável
app.json                         textos das permissões de câmera e fotos
```

## 1. Mecanismo de gerenciamento de estado

**Context API com `useReducer`**, sem biblioteca externa.

Cada área de estado tem um provider que guarda os dados em um `useReducer` e
expõe, por um hook, os valores e as ações. As telas nunca alteram o estado
direto: elas chamam as ações.

```
<EstadoGlobal>              src/state/index.tsx
  <PerfilProvider>          src/state/PerfilContext.tsx     -> usePerfil()
    <LembretesProvider>     src/state/LembretesContext.tsx  -> useLembretes()
      <NavigationContainer> ... telas ...
      <RadialMenu>          menu circular, fora da navegação
```

Por que essa escolha:

- **É o mecanismo nativo do React**, suficiente para o tamanho do app (duas
  áreas de estado). Redux ou Zustand resolveriam o mesmo problema trazendo
  dependência e configuração que o projeto não precisa.
- **`useReducer` em vez de vários `useState`** porque as transições têm regra:
  "recebeu do servidor" limpa o erro, "falhou" troca a lista pela cópia local e
  marca que a conexão caiu. Com o reducer essas transições ficam escritas em um
  lugar só e não dependem da ordem em que a tela chama os `set`.
- **As ações descrevem o que mudou**, não a lista pronta: `adicionou`,
  `atualizou`, `removeu`. Assim duas operações disparadas quase ao mesmo tempo
  não sobrescrevem uma à outra, e a gravação no aparelho (AsyncStorage) acontece
  em um `useEffect` que observa o estado — nenhuma ação precisa se lembrar de
  salvar.
- **Os provedores ficam por fora do `NavigationContainer`** (ver `App.tsx`).
  Isso é importante: o React Navigation monta e desmonta telas, então estado que
  more dentro de uma tela se perde. Além disso, o menu circular é desenhado fora
  da navegação e também precisa ler o perfil.

## 2. Estados tratados como globais

### 2.1 Perfil do usuário — `usePerfil()`

| Campo | Tipo | Onde é usado |
|---|---|---|
| `nome` | `string` | saudação da tela Início, tela Perfil, iniciais do avatar |
| `fotoUri` | `string \| null` | botão do menu circular (todas as telas), cabeçalho do Início, tela Perfil |

Ações: `definirNome`, `trocarFoto`, `removerFoto`.

**Por que é global:** o perfil não pertence a nenhuma tela. Ele é editado na
tela Perfil, mas aparece no cabeçalho do Início e no botão do menu circular, que
está visível em **todas** as telas. Se cada tela tivesse a sua cópia em
`useState`, trocar a foto no Perfil não mudaria o menu nem o Início até alguém
recarregar — e o app mostraria duas versões do mesmo usuário ao mesmo tempo.

Ele também precisa sobreviver à navegação: ao sair da tela Perfil, o React
Navigation desmonta a tela, e com ela morreria qualquer estado local.

### 2.2 Lembretes — `useLembretes()`

| Campo | Significado |
|---|---|
| `lembretes` | lista ordenada por data |
| `carregando`, `erro`, `semConexao` | situação da última comunicação com o backend |
| `pendentes` | quantos não foram concluídos (cartão do Início e da tela Perfil) |
| `proximo` | próximo lembrete pendente no futuro |

Ações: `recarregar`, `adicionar`, `alternarConcluido`, `apagar`.

**Por que é global:** três telas mexem na mesma lista.

| Tela | O que faz com a lista |
|---|---|
| Lembretes (`Reminders.tsx`) | cria, conclui, reabre e apaga |
| Feriados (`Holidays.tsx`) | cria lembrete a partir de um feriado da BrasilAPI |
| Início (`Home.tsx`) | mostra o total de pendentes e o próximo |
| Perfil (`Profile.tsx`) | mostra o total de pendentes |

Até a Etapa 6, cada tela tinha a própria lista em `useState` e buscava tudo de
novo no backend ao receber o foco: a mesma informação carregada três vezes, com
telas desencontradas — criar um lembrete em Feriados não mexia no contador do
Início, porque o Início só descobriria isso na próxima consulta.

Com o estado global, a ação `adicionar` atualiza a única lista que existe, e as
quatro telas mudam juntas, sem nova requisição.

Junto com a lista, o provider ficou dono das **regras do lembrete**: agendar a
notificação no aparelho antes de salvar no servidor e cancelá-la quando o
lembrete é concluído, apagado ou quando o servidor recusa a gravação. Antes essa
sequência estava copiada em duas telas.

## 3. Recurso nativo utilizado

**Câmera e galeria de fotos**, pelo `expo-image-picker`, com a imagem escolhida
copiada para a pasta permanente do aplicativo pelo `expo-file-system`.

| Item | Valor |
|---|---|
| Biblioteca | `expo-image-picker` (SDK 57) |
| Apoio | `expo-file-system` (cópia e exclusão do arquivo) |
| Funções usadas | `requestCameraPermissionsAsync`, `requestMediaLibraryPermissionsAsync`, `launchCameraAsync`, `launchImageLibraryAsync` |
| Arquivo do projeto | `src/device/fotos.ts` |
| Onde aparece | tela Perfil (escolha), Início e menu circular (exibição) |

### Por que esse recurso

O MyHub já usava **notificações** desde a Etapa 5, então a Etapa 7 pedia um
recurso que o app ainda não tinha.

Câmera e galeria foram escolhidas porque resolvem algo que o app realmente quer
fazer — ele é um painel pessoal do dia a dia, e identidade visual é o uso mais
natural de uma foto — e porque é um recurso **que o app não consegue simular**:
a imagem só pode vir do hardware do aparelho ou do acervo pessoal do usuário.

Além disso, é o caso que melhor exercita o que a etapa pede avaliar: são **duas
permissões distintas** (câmera e fotos), o fluxo tem vários desfechos de falha
fáceis de reproduzir em banca (negar, bloquear, cancelar) e o resultado é um
arquivo que precisa ser gerenciado — copiado, substituído e apagado.

### Permissões necessárias

| Permissão | Quando é pedida | Declarada em |
|---|---|---|
| Câmera (`android.permission.CAMERA`, `NSCameraUsageDescription`) | no toque em "Tirar foto" | plugin `expo-image-picker` em `app.json` |
| Fotos / mídia (`android.permission.READ_MEDIA_IMAGES`, `NSPhotoLibraryUsageDescription`) | no toque em "Escolher da galeria" | plugin `expo-image-picker` em `app.json` |

Em `app.json`:

```json
[
  "expo-image-picker",
  {
    "cameraPermission": "O MyHub usa a câmera para você tirar a foto do seu perfil.",
    "photosPermission": "O MyHub acessa suas fotos para você escolher a imagem do seu perfil."
  }
]
```

Os textos acima são os que o sistema operacional mostra na caixa de permissão.
Nenhuma permissão é pedida na abertura do app: cada uma é solicitada no momento
em que o usuário pede a ação correspondente, e negar uma não impede a outra.

Não há permissão de escrita: a cópia da foto vai para a pasta privada do próprio
aplicativo, que não exige autorização.

## 4. Fluxo de utilização

```
Tela Perfil
  |
  |-- "Tirar foto"            -> escolherFoto("camera")
  |-- "Escolher da galeria"   -> escolherFoto("galeria")
                                     |
                                     1. pede a permissão da origem escolhida
                                     2. abre a câmera ou a galeria do sistema
                                     3. usuário enquadra/escolhe a imagem (recorte 1:1, qualidade 0,6)
                                     4. copia o arquivo para <pasta do app>/perfil/foto-<hora>.jpg
                                     5. devolve o resultado classificado
                                     |
                      PerfilProvider  -> grava o caminho no AsyncStorage
                                      -> atualiza o estado global
                                      -> apaga o arquivo da foto anterior
                                     |
              a nova foto aparece na tela Perfil, no cabeçalho do Início
              e no botão do menu circular, em qualquer tela
```

Dois detalhes do fluxo que não são óbvios:

- **Por que copiar o arquivo.** A câmera e a galeria devolvem um arquivo em área
  temporária, que o sistema pode apagar quando precisar de espaço. Sem a cópia,
  a foto do perfil desapareceria sozinha depois de algum tempo.
- **Por que o nome do arquivo leva a hora.** O componente `Image` do React
  Native guarda a imagem em memória pela URI. Reaproveitar o mesmo nome faria a
  tela continuar mostrando a foto antiga depois da troca.

Só `src/device/fotos.ts` importa `expo-image-picker` e `expo-file-system`. As
telas chamam `escolherFoto()` e recebem um resultado já classificado:

```ts
type ResultadoDaFoto =
    | { situacao: "ok"; uri: string; guardadaNoApp: boolean }
    | { situacao: "cancelado" }
    | { situacao: "sem-permissao"; origem: OrigemDaFoto; podePedirDeNovo: boolean }
    | { situacao: "indisponivel" }
    | { situacao: "erro"; mensagem: string };
```

## 5. Tratamento de falhas e de indisponibilidade

`escolherFoto()` **nunca lança exceção**: toda falha volta descrita no retorno,
e a tela decide o que mostrar.

| Situação | Como o app se comporta |
|---|---|
| **Permissão negada** (dá para pedir de novo) | faixa amarela explicando, sugerindo o outro caminho ("tire uma foto na câmera" / "escolha da galeria"). O botão continua funcionando: tocar nele pede a permissão outra vez |
| **Permissão bloqueada** (`canAskAgain: false`) | mesma faixa, agora com o botão **"Abrir ajustes"**, que leva aos ajustes do app pelo `Linking.openSettings()` — é o único caminho possível quando o sistema não mostra mais a caixa de permissão |
| **Usuário cancelou** | nada acontece e nada é dito: fechar a câmera sem tirar foto é uso normal, não erro |
| **Recurso indisponível no ambiente** | o `require` do módulo nativo é feito sob demanda, dentro de `try/catch`. Falhando, `recursoDeFotosDisponivel()` devolve false, a tela Perfil mostra a faixa "câmera e galeria não estão disponíveis neste ambiente" e **o resto do app continua funcionando** (nome, lembretes, navegação) |
| **Falha ao copiar o arquivo** | a foto é aplicada mesmo assim, usando a URI temporária, e a tela avisa que ela pode ser perdida se o aparelho limpar os arquivos temporários (`guardadaNoApp: false`) |
| **Erro do sistema** (câmera ocupada, arquivo ilegível) | faixa vermelha com a mensagem devolvida pelo sistema |
| **Arquivo salvo que não abre** | o `Avatar` cai nas iniciais do nome pelo `onError` da imagem e avisa o provider, que limpa o caminho do estado global — assim as outras telas não insistem em um arquivo quebrado |
| **Arquivo que sumiu entre sessões** | na abertura do app, o provider confere com `fotoAindaExiste()` se o caminho gravado ainda existe; se não existir, grava o perfil sem foto |
| **Sem nenhuma foto** | o `Avatar` mostra as iniciais do nome, ou "?" quando nem o nome foi preenchido — nunca um quadrado vazio |

O mesmo cuidado vale para os lembretes, que já vinham das etapas anteriores e
agora estão no provider: sem servidor, a lista vem do cache do AsyncStorage com
a faixa amarela de aviso; se o servidor recusa a gravação, a notificação
agendada é cancelada para não sobrar aviso de um lembrete que não existe.

## 6. Execução e teste

### Executar

```bash
npm install
npm run server      # em um terminal
npx expo start      # em outro terminal
```

Leia o QR Code com o **Expo Go** em um aparelho na mesma rede Wi-Fi do
computador. Câmera e galeria precisam de aparelho de verdade — em emulador sem
câmera, o app cai no tratamento de indisponibilidade/erro descrito acima.

### Testar o recurso nativo

1. Abra o menu circular (canto inferior direito) e toque em **Perfil**.
2. Toque em **Tirar foto** e **aceite** a permissão de câmera. Tire a foto e
   recorte. Confira: a foto aparece no avatar da tela Perfil, no cabeçalho da
   tela **Início** e no **botão do menu circular**, em qualquer tela.
3. Toque em **Escolher da galeria**, aceite a permissão de fotos e escolha uma
   imagem. A foto anterior é substituída e o arquivo antigo é apagado.
4. Escreva um nome e toque em **Salvar nome**. Volte ao Início: a saudação passa
   a ser "Olá, <nome>!".
5. **Feche o app e abra de novo**: nome e foto continuam lá (AsyncStorage +
   arquivo na pasta do app).
6. Toque em **Remover foto** e confirme: o avatar volta para as iniciais do
   nome, nas três posições.

### Testar as falhas

| Teste | Resultado esperado |
|---|---|
| Tocar em "Tirar foto" e **negar** a permissão | faixa amarela explicando e sugerindo a galeria; tocar no botão novamente pede a permissão de novo |
| Negar marcando "não perguntar novamente" (ou negar nos ajustes do Android) | faixa amarela com o botão **"Abrir ajustes"**, que abre a tela de permissões do app |
| Abrir a câmera e **voltar sem tirar foto** | nada muda, nenhuma mensagem de erro |
| Apagar o arquivo da foto por fora do app e reabrir | avatar volta para as iniciais, sem tela quebrada |

### Testar o estado global

1. Com o app aberto na tela **Início**, veja o cartão de Lembretes.
2. Vá em **Feriados**, escolha um feriado e toque em **criar lembrete**.
3. Volte ao **Início**: o contador de pendentes e o "Próximo" já estão
   atualizados — e o mesmo número aparece no cartão da tela **Perfil**.
4. Em **Lembretes**, conclua um item e volte ao Início: o contador cai na hora.
5. Desligue o backend (`Ctrl+C` no terminal do servidor) e puxe a lista para
   baixo em Lembretes: aparece a faixa amarela de "sem conexão" com os dados do
   cache, e o cartão do Início continua mostrando a última lista conhecida.
