# Sicurezza delle pagine

## Chi può toccare un record: le Policy

Ogni indirizzo privato con l'ID di un record (una prenotazione, un cliente, una foto, un corso…) controlla che il record
sia di chi lo apre con una Policy di [app/Policies](../app/Policies): `Gate::authorize('asClient', $booking)`,
`'asTrainer'`, `'asGym'`. Se il record è di un altro la risposta è **404**, come se non esistesse (un 403 direbbe che
l'ID è vero). Le regole comuni sono in [ChecksOwnership](../app/Policies/Concerns/ChecksOwnership.php); i test sono
`tests/Unit/OwnershipPoliciesTest` e `tests/Feature/OwnershipTest`.

Quando si aggiunge qualcosa:

- **una rotta privata con un `{record}`**: `Gate::authorize(...)` come prima riga, prima di validare o salvare, e una
  riga in `OwnershipTest` con l'utente sbagliato;
- **un modello nuovo di proprietà di qualcuno**: la sua `…Policy` in `app/Policies` (Laravel la trova da solo dal nome);
- **un figlio di un record già controllato** (la nota di un cliente, la foto di un corso): basta verificare che
  appartenga al padre, come fanno già i controller;
- **le regole che non sono di proprietà** (profilo approvato, evento nascosto, seduta già passata) restano nei controller.

Le decisioni dell'admin su trainer e palestre rileggono il profilo bloccato (`lockForUpdate()`): due admin che
decidono nello stesso momento fanno una sola decisione e una sola email.

## Il pannello admin: ruoli e permessi

Ogni persona del team ha un ruolo (`users.admin_role`, [AdminRole](../app/Enums/AdminRole.php)):

| Ruolo       | Cosa può fare                                                                  |
| ----------- | ------------------------------------------------------------------------------ |
| Super admin | Tutto, compresi i ruoli del team                                               |
| Admin       | Tutto tranne i ruoli del team                                                  |
| Assistenza  | Utenti, trainer, prenotazioni, messaggi, problemi e segnalazioni; non sospende |
| Analista    | Solo numeri: Panoramica, Analisi, Statistiche e Finanze, senza nomi né email   |

- **Entrare nel team** si fa solo dal server: `php artisan admin:grant email --role=support` (ruoli: `super_admin`,
  `admin`, `support`, `analyst`; senza `--role` è `admin`). Dal sito nessuno diventa admin.
- **Ogni rotta di `/admin`** chiede un permesso ([AdminPermission](../app/Enums/AdminPermission.php)) con il middleware
  `admin.can:…`, controllato a ogni richiesta: un ruolo cambiato vale dal clic successivo. Menu e pulsanti nascosti
  sono solo una cortesia. Un admin senza ruolo non apre nulla (403).
- **Contro l'escalation**: il ruolo cambia solo un super admin, mai il proprio, e l'ultimo super admin resta tale;
  `admin_role` non è `fillable`.
- **Sessione**: la password viene richiesta di nuovo ogni 3 ore (`password.confirm`).
- **Registro attività**: ogni azione del team, con chi, quando e da quale IP; anche i cambi di ruolo e `admin:grant`.
- Una rotta admin nuova va dentro il gruppo giusto di `routes/web.php` e in `tests/Feature/AdminRolesTest`.

## Content-Security-Policy

La Content-Security-Policy (CSP) dice al browser da dove una pagina può caricare script, stili, immagini e
connessioni. Se un giorno qualcuno riuscisse a infilare uno script nel sito (per esempio in un testo scritto da un
utente), il browser si rifiuterebbe di eseguirlo.

### A che punto siamo

La policy **blocca**. Ogni pagina HTML ha due header `Content-Security-Policy`, e il browser li
applica tutti e due:

| Header                              | Cosa fa                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| `Content-Security-Policy` (primo)   | `frame-ancestors 'none'`: nessuno ci mette in un frame (anche su JSON, file, 404) |
| `Content-Security-Policy` (secondo) | la policy completa: il browser **blocca** quello che non è permesso e lo segnala  |

Prima, dal 21/11/2026, la policy completa era solo `Content-Security-Policy-Report-Only` (non bloccava nulla). Il
03/12/2026 la verifica: nei log di produzione solo segnalazioni esterne (browser interno di Facebook/Instagram,
Google Traduttore, un'estensione con `wasm-eval`, una prova a mano), nessuna del nostro codice; in Chrome 0 violazioni
su 15 pagine pubbliche in produzione e su tutte le pagine dell'area trainer e cliente in locale (chat, calendario,
scheda cliente, prenotazione), desktop e telefono.

La policy è in [ContentSecurityPolicy](../app/Support/ContentSecurityPolicy.php) e la manda
[SecurityHeaders](../app/Http/Middleware/SecurityHeaders.php), solo sulle pagine HTML (riconosciute dal
`Content-Type`: le pagine di errore come la 404 lo ricevono dopo il middleware, quindi hanno solo `frame-ancestors`).
Ogni richiesta ha il suo `nonce`, lo stesso che Vite mette sui suoi tag `<script>` (`Vite::useCspNonce()`).

Cosa è permesso:

| Cosa        | Da dove                                                                                |
| ----------- | -------------------------------------------------------------------------------------- |
| Script      | il nostro build; gli inline solo con il nonce; il beacon di Cloudflare Web Analytics   |
| Stili       | i nostri e gli inline (sfondo in `app.blade.php`, `style={…}` di React, Radix, sonner) |
| Immagini    | le nostre, `data:` e `blob:` (anteprime delle foto, crop, story image)                 |
| Connessioni | le nostre, Sentry (`*.ingest.de.sentry.io`), Cloudflare (`cloudflareinsights.com`)     |
| Altro       | nessun plugin (`object-src 'none'`), `<base>` e form solo verso di noi                 |

I dati della pagina Inertia e il JSON-LD della SEO sono `<script type="application/json">`: il browser non li esegue,
quindi non servono nonce. In locale, con `npm run dev`, è permesso anche il dev server di Vite.

### Le segnalazioni

Il browser manda ogni violazione a `POST /csp-report`
([CspReportController](../app/Http/Controllers/CspReportController.php)), fuori dal gruppo web: niente sessione,
cookie, CSRF o visite contate, al massimo 30 al minuto per indirizzo. Ogni violazione diversa finisce **una volta al
giorno** in `storage/logs/csp-AAAA-MM-GG.log` (14 giorni), senza IP né utente, con gli indirizzi senza query string e
con i token tolti (`/reset-password/{token}`).

Per leggerle in produzione (via SSH, utente `ploi`):

```
tail -n 50 /home/ploi/miopersonal.it/storage/logs/csp-$(date +%F).log
```

Nel log `disposition` dice `enforce` (bloccato) o `report` (solo segnalato, con `CSP_REPORT_ONLY=true`).

In locale Herd aggiunge due script inline suoi (`__HERD_EARLY_ERRORS__`) a ogni pagina: il browser li blocca, in
console compaiono come errori CSP e finiscono nel log locale. Sono di Herd, non del sito, e in produzione non ci sono.
Per provare il sito senza Herd: `npm run build`, poi `php artisan serve --port=8123`.

### Se blocca qualcosa di nostro

Sintomo: un pezzo del sito non funziona più (uno script, un'immagine, una connessione) e in console c'è
`Refused to … because it violates the following Content Security Policy directive`.

- **Per rimediare subito** (senza deploy): nel `.env` del server `CSP_REPORT_ONLY=true`, poi
  `php artisan optimize` (la configurazione è in cache). La policy torna `Content-Security-Policy-Report-Only`: non
  blocca nulla e continua a segnalare. `frame-ancestors 'none'` resta.
- **Per sistemare**: aggiungere la fonte giusta in `ContentSecurityPolicy` con una Pull Request, poi rimettere
  `CSP_REPORT_ONLY=false` (e `php artisan optimize`).
- In alternativa, `git revert` della PR che ha acceso il blocco, su un branch e con una Pull Request.

Quando si aggiunge qualcosa al sito:

- **uno script o un servizio esterno nuovo** (mappe, pagamenti, video): aggiungere il suo dominio nella direttiva
  giusta, altrimenti il browser lo blocca;
- **mai `<script>` inline senza `nonce="{{ Vite::cspNonce() }}"`**, mai `eval()` o `new Function()`;
- **un `<iframe>`** (YouTube, mappe): serve `frame-src` con il suo dominio.
