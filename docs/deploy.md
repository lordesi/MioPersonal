# Deploy: come arriva una modifica su miopersonal.it

**Un push su `main` va in produzione.** Quando i test su `main` finiscono verdi, GitHub entra nel server
e aggiorna il sito da solo, in circa 2–4 minuti. Per questo su `main` arriva solo codice passato da una
Pull Request.

```
branch → push → test ✅ → Pull Request → merge su main → test ✅ → deploy → sito aggiornato
```

## Cosa fare per ogni modifica

### 1. Partire sempre da `main` aggiornato

```
git switch main
git pull
git switch -c nome-modifica        # es. chat-allegati, fix-prenotazioni
```

### 2. Sviluppare e provare in locale

```
composer run dev                   # sito su http://miopersonal.test
```

- Per ricreare i dati finti: `php artisan migrate:fresh --seed`. Cancella **solo** il database locale.
- Per provarlo dal telefono: `herd share`.

### 3. Prima del push: gli stessi controlli di GitHub

```
composer ci:check                  # test, stile, tipi
npm run build:ssr                  # il build di produzione deve riuscire
```

### 4. Push del branch

```
git add -A
git commit -m "Descrizione chiara della modifica"
git push -u origin nome-modifica
```

GitHub fa girare i test. Il sito non cambia.

### 5. Pull Request

1. Su GitHub: **Compare & pull request**, con una descrizione di cosa cambia e di come provarlo.
2. Il socio legge le modifiche. Se vuole provarle sul suo PC: `git fetch && git switch nome-modifica`.
3. Aspettate che i test siano verdi ✅.

### 6. Merge = deploy

1. **Merge pull request**: parte il deploy automatico.
2. Lo seguite in GitHub → **Actions** → **deploy**.
3. Alla fine controllate il sito: la pagina modificata, [`/up`](https://miopersonal.it/up) e il login.

### 7. Se qualcosa va storto

- **Il deploy è fallito** (❌ in Actions): GitHub vi manda un'email. Aprite il log del job per vedere il
  passo che si è fermato. Lo script si ferma al primo errore: il sito resta com'era o quasi. Correggete su un
  branch e rifate la Pull Request. Se l'errore era passeggero (rete, GitHub), basta **Actions → deploy →
  Run workflow** su `main`.
- **Il deploy è riuscito ma il sito ha un problema**: tornate alla versione precedente con un nuovo deploy.
    ```
    git switch main && git pull
    git revert <commit-del-merge> -m 1
    git push
    ```
- **Una migrazione ha fatto danni**: fermatevi. Non lanciate altri comandi sul database: serve il backup
  (sotto).

## Regole per le migrazioni

- Aggiungere colonne o tabelle va bene. Le nuove colonne devono essere `nullable()` o avere un default.
- Rinominare o cancellare colonne si fa **in due deploy**: prima il codice smette di usarle, poi in un deploy
  successivo la migrazione le toglie.
- Mai una migrazione che modifica molti dati senza averla provata in locale sui dati demo.
- Prima di una migrazione rischiosa: backup del database (sotto).

## Cose da non fare

- Push diretto su `main` di una modifica non provata.
- Lanciare il deploy di Ploi senza motivo: consuma uno dei 5 deploy del mese. È solo per le emergenze.
- Modificare file direttamente sul server: il deploy successivo li sovrascrive.
- Cambiare le chiavi `VAPID_*` nel `.env`: i telefoni già iscritti smetterebbero di ricevere le push.

## Come funziona

| Pezzo                                                             | Cosa fa                                                                                                                       |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`.github/workflows/tests.yml`](../.github/workflows/tests.yml)   | Test, stile, tipi e build SSR su ogni push di ogni branch                                                                     |
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) | Dopo i test verdi su `main` entra nel server via SSH e lancia lo script; poi controlla `/up` dal server. Un deploy alla volta |
| [`scripts/deploy.sh`](../scripts/deploy.sh)                       | Lo script che gira sul server (sotto)                                                                                         |

Lo script, sul server come utente `ploi`, nella cartella `/home/ploi/miopersonal.it`:

1. blocca i deploy concorrenti e si ferma al primo errore;
2. `git fetch` e `git reset --hard` sul commit che ha passato i test (solo commit di `main`; un commit più
   vecchio di quello online viene saltato);
3. `composer install --no-dev --optimize-autoloader`;
4. `optimize:clear`, poi `migrate --force`;
5. `npm ci`, poi `npm run build:ssr`;
6. `optimize`, `storage:link`, `queue:restart`, `inertia:stop-ssr` (il daemon lo fa ripartire col codice
   nuovo), ricarica di PHP-FPM;
7. scrive ora, commit ed esito in `/home/ploi/deploys.log`.

Lo script arriva al server **dal commit che si sta pubblicando** (via SSH, non dal file già sul server).
Per vedere gli ultimi deploy: `tail /home/ploi/deploys.log`.

### Sul server e su GitHub (fatto il 13/11/2026)

| Cosa                                                         | Dove                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Chiave di GitHub Actions per entrare nel server              | Ploi → server → SSH keys → **GitHub Actions deploy**. Per revocarla: eliminatela lì        |
| Secret `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_SSH_KEY` | GitHub → Settings → Environments → **production** (usabile solo da `main`)                 |
| Chiave del server per scaricare il codice (sola lettura)     | GitHub → Settings → Deploy keys → **Server produzione**; sul server `~/.ssh/github_deploy` |
| Worker della coda                                            | Ploi → server → Queue (`queue:work database`)                                              |
| Scheduler (`schedule:run` ogni minuto)                       | Ploi → server → Cronjobs                                                                   |
| Server SSR (`php8.4 artisan inertia:start-ssr`)              | Ploi → Daemons, cartella del sito, utente `ploi`                                           |

`DEPLOY_KNOWN_HOSTS` è l'impronta del server: se un giorno il server viene reinstallato cambia, e il deploy
si rifiuta di collegarsi. Si rigenera dal server con:

```
echo "2.28.40.245 $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"
```

### Il bottone di Ploi (solo emergenza)

Lo script di deploy in Ploi fa la stessa cosa di GitHub, sull'ultimo commit di `main`:

```
cd /home/ploi/miopersonal.it
git fetch origin main
git show origin/main:scripts/deploy.sh | bash -s -- "$(git rev-parse origin/main)"
```

Usatelo solo se GitHub Actions non funziona: consuma uno dei 5 deploy del mese.

## Cloudflare

Il dominio è su Cloudflare (piano Free). Le visite al sito le conta **Cloudflare Web Analytics**: lo script è
in `resources/views/app.blade.php`, i numeri arrivano in Admin · Statistiche da
`App\Support\CloudflareAnalytics`.

| Cosa                                                                   | Dove                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Web Analytics, installazione **manuale** ("Enable with JS Snippet")    | Cloudflare → Observability → Analytics → Web analytics → miopersonal.it → Manage site      |
| `CLOUDFLARE_ANALYTICS_TOKEN`, `CLOUDFLARE_SITE_TAG`                    | Il token dello snippet (pubblico) e il tag del sito                                        |
| `CLOUDFLARE_ACCOUNT_ID`                                                | Cloudflare → Domains → miopersonal.it → Overview, riquadro **API**                         |
| `CLOUDFLARE_API_TOKEN` (solo lettura, token "MioPersonal statistiche") | Cloudflare → My Profile → API Tokens. Se lo rigenerate, aggiornatelo nel `.env` del server |

Senza queste variabili il sito funziona: niente script e "—" al posto delle visite.

### Protezione dagli attacchi

| Cosa                                                                                                 | Dove                                                     |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Proxy (nuvola arancione) su `miopersonal.it` e `www`                                                 | Cloudflare → DNS → Records                               |
| SSL **Full (strict)** e **Always Use HTTPS**                                                         | Cloudflare → SSL/TLS                                     |
| Certificato del server: Cloudflare Origin Certificate (15 anni)                                      | Cloudflare → SSL/TLS → Origin Server; installato in Ploi |
| **Bot Fight Mode**                                                                                   | Cloudflare → Security → Bots                             |
| Regola **Flood**: oltre 100 richieste in 10 secondi dallo stesso IP (tranne `/build/` e `/storage/`) | Cloudflare → Security → WAF → Rate limiting rules        |
| Porte 80 e 443 aperte solo agli IP di Cloudflare; la 22 (SSH) a tutti                                | Hetzner → Firewalls                                      |

- **Sotto attacco**: Cloudflare → Overview → **Under Attack Mode**, finché passa.
- **Gli IP di Cloudflare** ([cloudflare.com/ips](https://www.cloudflare.com/ips/)) cambiano raramente: se
  cambiano, aggiornateli in `app/Support/Cloudflare.php` **e** nel firewall di Hetzner.
- Il deploy entra nel server via SSH con l'IP, non con il dominio: la nuvola arancione non lo tocca. Il
  controllo di `/up` dopo il deploy si fa dal server stesso.

## Monitoraggio

Se il sito si ferma, arriva un messaggio su Telegram (🚨 DOWN, ⚠️ DEGRADATO, ✅ ONLINE). Lo manda un
Cloudflare Worker, nel repository privato `hetzner_uptime_monitor`, che controlla ogni 3 minuti.

**Come funziona.** Il Worker non può chiedere lo stato al sito: Bot Fight Mode blocca le sue richieste
(403 con `cf-mitigated: challenge`), e il firewall di Hetzner fa entrare solo Cloudflare. Così è il server a
scrivere al Worker:

1. Ogni minuto lo scheduler lancia `php artisan monitor:heartbeat`. Il comando chiede `/health` a Nginx sul
   server stesso (passa da Nginx, PHP-FPM, Laravel, PostgreSQL e Redis), legge lo stato dei servizi di
   `MONITOR_UNITS` e manda tutto al Worker.
2. Il Worker, ogni 3 minuti, guarda l'ultimo battito e chiede anche `https://miopersonal.it/health` come un
   visitatore. Un 403 di Cloudflare non conta come guasto; un 52x (Cloudflare non raggiunge il server), un
   timeout o un 5xx sì.
3. Allarme dopo **2 controlli di fila** andati male (circa 6 minuti); un solo messaggio per guasto, e uno
   quando torna tutto a posto. Nessun battito da più di 5 minuti significa server, PHP o cron fermi.

| Cosa                                                         | Dove                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| `/health`: `{"status":"ok"}` 200, `degraded` 200, `fail` 503 | `App\Http\Controllers\HealthController`, `App\Support\HealthCheck` |
| Controlli: database e Redis essenziali; coda, SSR e disco no | `App\Support\HealthCheck`                                          |
| `MONITOR_HEARTBEAT_URL`, `MONITOR_TOKEN`, `MONITOR_UNITS`    | `.env` del server; `MONITOR_TOKEN` è lo stesso salvato nel Worker  |
| Telegram e soglie                                            | Worker: secret `TELEGRAM_*` e `wrangler.jsonc` del monitor         |

- Chiunque vede solo `status`. Con `Authorization: Bearer <MONITOR_TOKEN>` si vede anche quale controllo è
  fallito: solo nomi e `ok`/`fail`, mai errori, host o query (quelli finiscono nel log).
- Senza `MONITOR_HEARTBEAT_URL` il comando non manda niente: in locale e nei test non serve.
- Se cambiate `MONITOR_TOKEN`, cambiatelo **anche** nel Worker (`npx wrangler secret put MONITOR_TOKEN`),
  altrimenti dopo 5 minuti arriva l'allarme "nessun segnale dal server".

## Backup automatici

Ogni notte alle 02:30 UTC lo scheduler lancia [`scripts/backup.sh`](../scripts/backup.sh) (solo in
produzione):

- **database**: un `pg_dump` per notte in `db/` su Backblaze B2. Le copie con più di 30 giorni vengono
  cancellate. Le ultime 7 restano anche sul server, in `~/backups/…-notte.dump`;
- **foto e attestati**: `storage/app/public` e `storage/app/private` in `files/current/`. Quello che il sito
  cancella o sostituisce finisce in `files/deleted-AAAA-MM-GG/`, che viene tolto dopo 30 giorni. Non vengono
  copiati gli allegati dei «Messaggi» (`chat/`, il sito li cancella dopo 10 giorni) né le copie WebP delle foto
  (le rifà `php8.4 artisan photos:variants`);
- **tutto cifrato** sul server da rclone prima di partire: Backblaze vede solo file illeggibili;
- **Healthchecks.io** riceve un segnale all'inizio e alla fine. Se una notte manca, manda un'email.

Si torna indietro di 30 giorni al massimo, ed è voluto: l'informativa promette che i dati di un account
eliminato spariscono dalle copie di sicurezza entro 30 giorni. Il log è in `storage/logs/backup.log`.

Finché il server non ha il remote rclone `miopersonal-backup`, lo script si ferma e scrive
"Backup skipped" nel log.

**Le chiavi**:

- la chiave di Backblaze (keyID e applicationKey);
- le **due password di rclone** (password e salt): senza queste i backup non si aprono più;
- l'indirizzo di Healthchecks.

Stanno nel gestore di password di tutti e due e sul server (`~/.config/rclone/rclone.conf` e
`BACKUP_HEALTHCHECK_URL` nel `.env`), mai nel repository.

Lanciarlo a mano e vedere cosa c'è su B2:

```
cd /home/ploi/miopersonal.it && bash scripts/backup.sh
rclone ls miopersonal-backup:db/
rclone size miopersonal-backup:
```

**Prova di ripristino** (ogni 3 mesi e prima del lancio). Non tocca il sito:

```
mkdir -p /tmp/ripristino
rclone copy miopersonal-backup:db/ /tmp/ripristino/ --max-age 2d
pg_restore --list /tmp/ripristino/*.dump | head -20
rclone ls miopersonal-backup:files/current/ | head
rm -rf /tmp/ripristino
```

Deve comparire l'elenco delle tabelle (`users`, `bookings`…) e alcune foto.

**Ripristino vero**: sostituisce i dati del sito, quindi **chiamatevi prima e fatelo con Claude**.

1. Prima un backup a mano dello stato attuale (sezione sotto).
2. Il database: `rclone copy miopersonal-backup:db/<file>.dump ~/backups/`, poi
   `pg_restore --clean --if-exists` con gli stessi parametri di `pg_dump` qui sotto.
3. I file: `rclone copy miopersonal-backup:files/current/public storage/app/public`, e lo stesso per
   `private`. Un file cancellato per sbaglio si recupera da `files/deleted-<giorno>/`.
4. `php8.4 artisan photos:variants` rifà le copie WebP delle foto.

Se il server non c'è più, su un server nuovo basta reinstallare rclone e rifare i due remote con le stesse
chiavi e le stesse password: i backup tornano leggibili.

## Backup del database

Prima di un rilascio delicato. Sul server (`ssh ploi@2.28.40.245`):

```
cd /home/ploi/miopersonal.it && mkdir -p ~/backups
set -a; . <(grep -E '^DB_(HOST|PORT|DATABASE|USERNAME|PASSWORD)=' .env); set +a
PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -p "${DB_PORT:-5432}" -U "$DB_USERNAME" -Fc \
  -f ~/backups/miopersonal-$(date +%F-%H%M).dump "$DB_DATABASE"
ls -lh ~/backups
```

Poi copiatelo sul PC, da PowerShell (senza essere collegati al server):

```
scp ploi@2.28.40.245:backups/miopersonal-AAAA-MM-GG-HHMM.dump .
```

Il file contiene i dati veri degli utenti: tenetelo in un posto sicuro e cancellatelo quando non serve più.
Per ripristinarlo **chiamatevi prima**: `pg_restore --clean` sostituisce il database.
