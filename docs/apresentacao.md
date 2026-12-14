# Apresentação — checklist e mapa do código

## Véspera (com calma, em casa)

1. **Firebase** (só uma vez, ver [etapa-11.md](etapa-11.md#configurar-o-firebase-uma-vez)):
   `google-services.json` na raiz e `server/certs/firebase.json` +
   `FIREBASE_SERVICE_ACCOUNT=server/certs/firebase.json` no `server/.env`.
2. **APK**:
   ```powershell
   npm run apk
   ```
   Leva alguns minutos e gera `dist\MyHub.apk` (compila numa cópia em
   `D:\myhub-build`, porque o caminho desta pasta faz o CMake falhar).
   Instalar no celular: copiar o arquivo pelo cabo e abrir, ou
   `adb install -r dist\MyHub.apk`.
3. **Ensaio completo** na rede que vai usar no dia (de preferência o roteador do
   celular, ver abaixo): servidor → APK → Perfil → Servidor → Ativar
   notificações → `npm run push` com o app fechado → tocar na notificação.
4. **Expo Go** instalado e testado no mesmo celular (para a alteração ao vivo).
5. Copiar `demo/fatura-*.csv` e `demo/extrato-*.csv` para Downloads do celular
   **depois** de rodar `npm run demo` no dia (as datas são do dia).

## Rede no dia

O Wi-Fi da faculdade costuma **isolar os aparelhos** (o celular não enxerga o
notebook). Para não depender dele:

- Ligue o **roteador Wi-Fi do celular** e conecte o notebook nele. O notebook
  ganha internet (o push precisa dela) e os dois ficam na mesma rede.
- No Windows, deixe essa rede como **Privada** (ou libere o Node no firewall),
  senão a porta 3333 fica bloqueada.
- Descubra o IP do notebook: `ipconfig` → "Endereço IPv4" do adaptador Wi-Fi.
- No app: **Perfil → Servidor**, digite só o IP (ex.: `192.168.43.20`) →
  "Testar e usar". Não precisa gerar outro APK.

## No dia, na ordem

```bash
npm run demo          # terminal 1: backend com dados de demonstração (deixe aberto)
npx expo start        # terminal 2: só se for mexer no código (Expo Go)
npm run push          # terminal 3: dispara a notificação de teste
npm run push -- avisos   # avisos de hoje (contas, pagamento, treino)
```

1. Abra o APK. Se o Início mostrar erro de conexão: Perfil → Servidor.
2. O app se registra de novo para o push sozinho ao abrir (o `npm run demo`
   recria o banco, então isso importa). Confira em Perfil → Notificações:
   "1 aparelho registrado".
3. Roteiro: Início (cartão Hoje) → Finanças (importar fatura e extrato) →
   Comparar meses → Calendário → tocar num item → Contas fixas → **fechar o
   app** → `npm run push -- avisos` no notebook → notificação chega → tocar →
   abre Contas fixas com a conta destacada.

### Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Não foi possível falar com o servidor" | O servidor está rodando? Mesma rede? IP certo em Perfil → Servidor? Firewall? |
| Push: "O servidor está sem o Firebase configurado" | Falta `FIREBASE_SERVICE_ACCOUNT` no `server/.env` (reinicie o servidor depois) |
| Push: "não conseguiu se registrar no Firebase" | O APK foi gerado sem o `google-services.json` |
| Notificação não chega | Notebook e celular com internet? Permissão de notificações dada? Modo "Não perturbe"? |
| Tocar na notificação abre o Início, não a tela do aviso | Com 2 ou mais avisos, o Android junta tudo num grupo. Tocar no grupo fechado só abre o app: **abra o grupo (setinha) e toque no aviso** |
| Build falha com "Metaspace" ou "EBUSY" | O `npm run apk` já trata os dois; se repetir, feche o Android Studio e rode de novo |
| Expo Go não conecta no Metro | `npx expo start --tunnel` (usa a internet em vez da rede local) |

## Alteração de código ao vivo

O APK é a versão "de produção": ele **não** recebe alterações. Para mostrar uma
mudança, use o **Expo Go** com `npx expo start`: salvou o arquivo, o celular
atualiza na hora (Fast Refresh). No Expo Go o endereço do servidor é descoberto
sozinho. Só o push não funciona no Expo Go do Android (o app explica isso na
tela); todo o resto, sim.

Mudanças no **servidor** (`server/`) exigem parar (`Ctrl+C`) e rodar
`npm run demo` de novo — e o banco de demonstração é recriado.

---

## Mapa do código: como achar o que mudar

### Pense em camadas, de fora para dentro

```
O que a pessoa VÊ e TOCA          src/screens/<Tela>.tsx      (layout, estilos, textos, botões)
Peças repetidas entre telas       src/components/             (Aviso, Carregando, menu, alertas)
REGRA (validação, cálculo, texto) src/dominio/<area>.ts       (funções puras, sem tela)
O que VIAJA para o servidor       src/api/<area>.ts + src/types/<area>.ts
O servidor RECEBE e VALIDA        server/rotas/<area>.js
O servidor GUARDA                 server/repositorios/<area>.js + server/db.js (tabelas)
Celular: câmera, arquivos, vibração src/device/   ·   notificações: src/notifications/
Configuração do app               app.json / app.config.js / .env
```

Pergunta-guia: **"isso é aparência, regra ou dado?"**
Aparência → tela. Regra → `dominio`. Dado guardado → API + servidor.

### Nome da tela → arquivo

| Na tela | Arquivo | Regras em |
|---|---|---|
| Início | `screens/Home.tsx` | — |
| Treino / um exercício | `screens/Gym.tsx` / `screens/Exercise.tsx` | `dominio/exercicios.ts`, `dominio/registros.ts` |
| Finanças / Comparar meses | `screens/Finances.tsx` / `screens/FinanceHistory.tsx` | `dominio/financas.ts` |
| Contas fixas | `screens/Bills.tsx` | `dominio/financas.ts` (`validarConta`) |
| Lembretes / Feriados | `screens/Reminders.tsx` / `screens/Holidays.tsx` | `dominio/lembretes.ts`, `dominio/feriados.ts` |
| Calendário | `screens/Calendar.tsx` | `dominio/calendario.ts` |
| Perfil | `screens/Profile.tsx` (+ `ConfigurarServidor`, `ConfigurarNotificacoes`) | `dominio/perfil.ts` |
| Menu circular | `App.tsx` (itens) e `components/RadialMenu.tsx` (desenho) | — |

### O atalho que mais funciona

**Procure o texto que aparece na tela.** Todo texto do app está escrito no
código, em português. No VS Code: `Ctrl+Shift+F` e cole o texto. Para abrir um
arquivo pelo nome: `Ctrl+P`.

### Exemplos (pedido → onde → o que mudar)

**1. "Deixa o botão 'Adicionar conta' verde."**
Aparência → tela. `Ctrl+Shift+F` "Adicionar conta" → `src/screens/Bills.tsx`.
O `<Pressable style={styles.botao}>` em volta do texto diz o nome do estilo.
No fim do arquivo, em `styles.botao`, troque `backgroundColor: "#0F172A"` por
`"#15803D"`. Salve: o Expo Go atualiza.

**2. "O nome da conta pode ter no máximo 40 caracteres."**
Regra → `dominio`, e o servidor também confere (nunca confiar só no app):
- `src/dominio/financas.ts`, em `validarConta`: `limpo.length > 60` e a
  mensagem "no máximo 60 caracteres" → 40.
- `server/rotas/financas.js`, em `lerConta`: `textoObrigatorio(corpo.nome, "nome", 60)` → 40.
- Rode `npm test` e `npm run test:server`: se algum teste conferia o 60, ele
  aponta exatamente onde.

**3. "A comparação com a média só deve alertar acima de 20%."**
Regra → `src/dominio/financas.ts`, constante `LIMIAR_DA_MEDIA = { fracao: 0.1, reais: 10 }`
→ `fracao: 0.2`. Uma linha, porque a regra está num lugar só.

**4. "Põe 'Feriados' de volta no menu."**
`App.tsx`, lista `menuItems`: copie um item e troque `id`, `name`, `icon`
(nomes em ionic.io/ionicons) e `onPress: () => navigate('Holidays')`.

**5. "Os avisos push devem sair a partir das 7h."**
Nem é código: `server/.env` → `HORA_DOS_AVISOS=7` e reinicie o servidor. (O
padrão 8 está em `server/config.js`, função `lerHora`.)

**6. "Troca a mensagem de quando o servidor está fora do ar."**
Ela vale para o app todo, então está no cliente HTTP: `src/api/http.ts`,
`throw new ErroDeApi("Não foi possível falar com o servidor ...")`.

**7. "Apagar deveria vibrar diferente."**
`src/components/alerta.ts` decide a vibração dos alertas (confirmação =
`"aviso"`); os tipos estão em `src/device/vibracao.ts`.

**8. "Adiciona um campo 'observação' na conta fixa."** (o pedido mais longo:
atravessa todas as camadas, na ordem do dado)
1. `src/types/financas.ts`: `observacao: string` em `ContaFixa`.
2. `src/screens/Bills.tsx`: um `TextInput` novo e o valor no objeto enviado.
3. `src/dominio/financas.ts`: validar o tamanho em `validarConta`.
4. `src/api/financas.ts`: já envia o objeto inteiro (nada a mudar).
5. `server/rotas/financas.js`: ler `corpo.observacao` em `lerConta`.
6. `server/repositorios/financas.js`: incluir a coluna nos `INSERT`/`UPDATE`/`SELECT`.
7. `server/db.js`: coluna nova + migração (`ALTER TABLE`, como já existe para
   `dias_da_semana`).

Explique enquanto faz: "a tela só desenha; a regra está no domínio; o servidor
valida de novo e grava".
