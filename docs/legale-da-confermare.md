# Documenti legali: cosa confermare prima della pubblicazione

Le pagine [Informativa privacy](../resources/js/pages/public/privacy.tsx),
[Termini e condizioni](../resources/js/pages/public/terms.tsx) e
[Cookie policy](../resources/js/pages/public/cookies.tsx) descrivono quello che il codice fa oggi. **Sono
bozze**: prima del lancio vanno lette da un professionista (avvocato o consulente privacy). Nessuno di questi
testi garantisce da solo la conformità al GDPR, al Codice privacy o al Codice del consumo.

Per ora i dati mancanti (sezione 1) sono **omessi** dalle pagine, non segnalati: quando arrivano vanno
aggiunti nei punti indicati, aggiornando `legalUpdatedOn` in `legal-info.ts`.

I dati dei titolari sono in un solo posto: [lib/legal-info.ts](../resources/js/lib/legal-info.ts). I cookie
in [lib/cookie-catalog.ts](../resources/js/lib/cookie-catalog.ts), da cui leggono sia la cookie policy sia
«Impostazioni cookie».

## 1. Dati da aggiungere (oggi omessi dalle pagine)

| Dove                                      | Cosa serve                                                                                                                                                                                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Privacy · Titolare; Termini · Il servizio | Indirizzo postale completo per le comunicazioni (art. 13.1.a GDPR; art. 7 d.lgs. 70/2003). Oggi ci sono solo nome e comune dei due contitolari.                                                                                                                                   |
| Privacy · Titolare                        | DPO: scrivere «non nominato perché non obbligatorio» (art. 37 GDPR) oppure nome e contatti. Da valutare con il consulente (altezza e peso sono dati sulla salute).                                                                                                                |
| Termini · Il servizio                     | Se MioPersonal diventa un’attività economica (abbonamenti, commissioni, società): forma giuridica, sede, P.IVA, REA, PEC.                                                                                                                                                         |
| Privacy · Per quanto tempo                | Conservazione delle **segnalazioni di contenuti** (`reports`) e del **registro attività del team** (`admin_activity_log`, con IP): oggi non c’è cancellazione automatica e l’informativa non ne indica i tempi. Decidere i tempi e aggiungere il comando in `routes/console.php`. |

## 2. Decisioni e verifiche da confermare

- **Contitolarità**: l’informativa dice che esiste un accordo di contitolarità (art. 26) e che se ne manda il
  contenuto essenziale su richiesta. Va scritto e firmato, se non esiste già.
- **Ruolo del trainer per il suo elenco clienti**: i trainer inseriscono a mano persone senza account (nome,
  email, telefono, obiettivo, note private, pagamenti). Questi dati restano al trainer anche quando il cliente
  elimina il proprio account (`DeleteUser` cancella solo i «Messaggi»). Va deciso con il consulente se per
  questi dati il trainer è titolare e MioPersonal responsabile (art. 28: servirebbe un accordo nei Termini per i
  trainer) o se MioPersonal è titolare: oggi l’informativa li descrive senza qualificarli.
- **Accordi con i fornitori (art. 28)** e garanzie per i trasferimenti negli USA: Hetzner, Brevo, Cloudflare,
  Sentry, Backblaze. Controllare che i DPA siano accettati negli account e che Cloudflare, Sentry e Backblaze
  siano certificate nel Data Privacy Framework (dataprivacyframework.gov) o coperte da clausole standard.
- **Registro dei trattamenti (art. 30)** e **valutazione d’impatto (art. 35)**: da valutare, anche per altezza e
  peso (art. 9) e per la percentuale di presenza mostrata ai trainer.
- **Statistiche solo con consenso**: con questo intervento il cookie `mp_visitor` e Cloudflare Web Analytics
  partono solo dopo «Accetta» (scelta prudente). Le linee guida del Garante del 10 giugno 2021 permettono di
  usare senza consenso i cookie analitici di prima parte che producono solo statistiche aggregate: se il
  consulente conferma, si può tornare indietro, ma allora vanno cambiati banner, cookie policy e informativa.
  Effetto da sapere: le visite ai profili degli ospiti che non accettano non vengono più contate, e i numeri di
  Cloudflare Web Analytics scendono.
- **Termini · Sospensione**: il preavviso di 30 giorni prima di chiudere l’account di un trainer viene dal
  Regolamento (UE) 2019/1150 (P2B). Confermare che si applica e che il team lo rispetterà.
- **Termini · Recensioni**: «le recensioni non sono mai pagate né scambiate con vantaggi» è un impegno
  (Codice del consumo, pratiche commerciali scorrette): confermarlo.
- **Termini · Segnalazioni e moderazione**: i passaggi descritti (motivazione per email, riesame) sono quelli
  del Regolamento (UE) 2022/2065 (DSA). Il team deve seguirli davvero dall’area Segnalazioni.
- **Privacy · Minori**: «se ci accorgiamo che un account appartiene a un minore lo chiudiamo» è un impegno del
  team, non un controllo automatico.
- **Privacy · Sicurezza**: l’obbligo di avvisare il Garante entro 72 ore in caso di violazione (art. 33) richiede
  una procedura interna: chi decide, chi scrive.
- **Cloudflare**: oggi il sito non riceve cookie di Cloudflare (`__cf_bm`, `cf_clearance`), verificato il
  5 dicembre 2026. Se si attivano Bot Fight Mode, Turnstile o le sfide del WAF compaiono: vanno aggiunti a
  `cookie-catalog.ts` tra quelli tecnici.

## 3. Quando cambia qualcosa

- Nuovo cookie, nuova memoria del browser o nuovo script esterno: aggiungerlo a `cookie-catalog.ts`. Se non è
  tecnico, va caricato solo con il consenso (`applyConsent` in
  [lib/cookie-consent.ts](../resources/js/lib/cookie-consent.ts) per il browser, `CookieConsent::allowsAnalytics`
  per il server), e va alzato `CookieConsent::POLICY_VERSION`, così il banner richiede la scelta a tutti.
- Un nuovo strumento di marketing o profilazione richiede anche la categoria «Marketing» in
  `cookieCategories` (il campo `marketing` esiste già nel database e nel cookie).
- Nuovi dati raccolti o nuovi fornitori: aggiornare l’informativa nello stesso commit, e `legalUpdatedOn` in
  `legal-info.ts`.
