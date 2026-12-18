# Hook stabili in exhaustive-deps: design e piano

**Scopo:** togliere i falsi positivi di `exhaustive-deps` sugli hook custom che
restituiscono valori stabili, senza commenti `disable` nel codice.

## Approcci considerati

- **Plugin JS per oxlint (scelto).** Oxlint resta quello ufficiale e in CI basta
  un pacchetto. I plugin JS sono in alpha.
- **Fork di oxc.** Regola nativa e controllo completo del language server, ma
  servono build per ogni piattaforma e riallineamenti continui.

## Decisioni

- Opzione `stableHooks`: elenco di nomi esatti, niente regex.
- È stabile tutto ciò che l'hook restituisce: valore intero, oggetto o array destrutturato.
- Un valore stabile già presente tra le dipendenze non viene segnalato.
- Senza l'opzione, il comportamento è quello della regola ufficiale.
- La regola è estratta da `eslint-plugin-react-hooks` (MIT) con uno script ripetibile,
  che si ferma se il codice ufficiale cambia nei punti modificati.

## Fuori dalla fase 1

- Stabilità parziale (per esempio solo il setter). La lista potrà accettare oggetti in futuro.
- Quick fix "segna come stabile".
- Pubblicazione su npm.

## Piano

1. Test end-to-end in `test/`, eseguiti con il vero binario oxlint.
2. `scripts/sync-upstream.mjs` genera `src/exhaustive-deps.js`; `--check` verifica che sia allineato.
3. `src/index.js` espone il plugin `hooks`.
4. README con installazione, configurazione e limiti.
5. Verifica come pacchetto installato in un altro progetto e nel language server.

## Fase 2: quick fix

- "Segna come stabile" scrive `// exhaustive-deps-stable-hooks <hook>` in cima al file: un
  plugin JS può modificare solo il file aperto, non la configurazione.
- "Ignora variabile" scrive `// exhaustive-deps-disable-next-line <variabile>` sopra l'array.
- **Scartato `oxlint-disable-next-line hooks/exhaustive-deps(variabile)`:** oxlint non lo
  applica e, con `--report-unused-disable-directives --fix`, lo cancella.
- La correzione delle dipendenze resta la prima, perché `--fix-suggestions` applica solo quella.
