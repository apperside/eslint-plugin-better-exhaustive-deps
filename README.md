# eslint-plugin-better-exhaustive-deps

La regola `exhaustive-deps` ufficiale di React per oxlint ed ESLint, con in più l'opzione
`stableHooks`: i nomi degli hook che restituiscono valori stabili e che quindi non
vanno richiesti tra le dipendenze.

## Installazione

Il pacchetto non è pubblicato su npm: si installa da GitHub, nella stessa cartella in cui si
trova `.oxlintrc.json`.

```sh
pnpm add -D oxlint github:apperside/eslint-plugin-better-exhaustive-deps
```

Il lockfile blocca il commit installato. Per passare all'ultima versione:

```sh
pnpm update eslint-plugin-better-exhaustive-deps
```

## Configurazione

In `.oxlintrc.json`:

```json
{
  "plugins": ["react"],
  "jsPlugins": ["eslint-plugin-better-exhaustive-deps"],
  "rules": {
    "react/exhaustive-deps": "off",
    "hooks/exhaustive-deps": ["warn", { "stableHooks": ["useRouter", "useDispatch"] }]
  }
}
```

`"plugins"` sostituisce i plugin attivi di default: se il progetto ha già un elenco, lascia il suo.
La regola nativa va spenta, altrimenti ogni problema viene segnalato due volte.

Con questa configurazione non serve elencare `router` né `push`:

```jsx
const router = useRouter();
const { push } = useRouter();

useEffect(() => {
  router.refresh();
  push('/home');
}, []);
```

I nomi devono corrispondere esattamente. Un valore stabile già elencato tra le dipendenze
non viene segnalato. Resta disponibile anche l'opzione ufficiale `additionalHooks`.

### ESLint

Lo stesso pacchetto funziona in ESLint (provato con la versione 10). In `eslint.config.js`:

```js
import hooks from 'eslint-plugin-better-exhaustive-deps';

export default [
  // ...la tua configurazione per JSX e TypeScript
  {
    plugins: { hooks },
    rules: {
      'hooks/exhaustive-deps': ['warn', { stableHooks: ['useRouter', 'useDispatch'] }],
    },
  },
];
```

Se usi anche `eslint-plugin-react-hooks`, spegni `react-hooks/exhaustive-deps`.

## Quick fix

Nell'editor, ogni dipendenza mancante propone queste correzioni:

1. **Update the dependencies array**: aggiunge le dipendenze. È l'unica applicata da
   `oxlint --fix-suggestions`.
2. **Mark 'useRouter' as a stable hook in this file**: aggiunge in cima al file

   ```js
   // exhaustive-deps-stable-hooks useRouter
   ```

   Vale per tutto il file. Non viene proposta per gli hook di React, come `useState`.
3. **Ignore 'router' in this dependency array**: aggiunge sopra l'array

   ```js
   // exhaustive-deps-disable-next-line router
   ```

   Vale solo per quell'array e per quella variabile: le altre vengono ancora segnalate.
   Accetta anche proprietà, come `props.user`.

La terza compare anche per le dipendenze in più ("unnecessary dependency"). Serve quando un
valore non è usato nel codice ma deve far ricalcolare il risultato:

```js
// exhaustive-deps-disable-next-line refreshKey -- forza il ricalcolo
const data = useMemo(() => load(id), [id, refreshKey]);
```

I commenti si possono scrivere anche a mano, con più nomi separati da virgole e un motivo
dopo `--`:

```js
// exhaustive-deps-disable-next-line router, id -- solo al primo render
```

Non iniziano con `oxlint-disable` di proposito: oxlint li considererebbe inutilizzati e
`--report-unused-disable-directives --fix` li cancellerebbe.

## Limiti

- **È stabile tutto ciò che l'hook restituisce.** Con `const [value, setValue] = useAtom()`
  non viene più segnalato nemmeno `value`: non inserire hook che restituiscono anche dati
  che cambiano.
- **Valori di default:** in `const { items = [] } = useFoo()` anche `items` è considerato
  stabile, benché `[]` sia un nuovo array a ogni render.
- **Contano solo le chiamate dirette.** Questi valori vengono ancora segnalati:
  - `const utils = trpc.useUtils()`
  - `const push = useRouter().push`
  - `const { push } = router`, anche se `router` è stabile
- **I quick fix modificano solo il file aperto.** Per rendere stabile un hook in tutto il
  progetto, aggiungilo a `stableHooks` nella configurazione.
- **Commenti non più necessari:** il plugin non segnala i propri commenti rimasti inutilizzati.
- **Commenti `disable`:** quelli per `react-hooks/exhaustive-deps` non valgono per questa
  regola. Usa `hooks/exhaustive-deps`.
- **Velocità:** è più lenta della regola nativa. Su 1.500 file piccoli, con la sola regola
  attiva: circa 0,22 s contro 0,07 s (Apple M1 Pro).
- I plugin JS di oxlint sono in alpha: ripeti i test quando aggiorni oxlint.

## Sviluppo

```sh
pnpm test    # test con il vero binario oxlint
pnpm check   # verifica che la regola sia allineata al pacchetto ufficiale installato
pnpm sync    # rigenera src/exhaustive-deps.js
```

`src/exhaustive-deps.js` è generato: non modificarlo a mano. I commenti e i quick fix sono in
`src/directives.js`. Per aggiornare la regola, alza la
versione di `eslint-plugin-react-hooks`, poi esegui `pnpm sync` e `pnpm test`. Se il codice
ufficiale è cambiato nei punti modificati, `pnpm sync` si ferma con un errore.

La regola deriva da `eslint-plugin-react-hooks` (Meta Platforms, licenza MIT).
