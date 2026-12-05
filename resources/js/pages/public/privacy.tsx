import { Link } from '@inertiajs/react';
import type { LegalSection } from '@/components/legal/legal-page';
import LegalPage, {
    LegalList,
    LegalNote,
    LegalParagraph,
} from '@/components/legal/legal-page';
import {
    legalContactEmail,
    legalOwners,
    legalUpdatedOn,
} from '@/lib/legal-info';
import { cookies, terms } from '@/routes/legal';

// To be checked by a lawyer before the public launch.
// Each sentence describes what the code does today: change them together.
// What is still missing is left out for now (docs/legale-da-confermare.md).

function Email() {
    return (
        <a href={`mailto:${legalContactEmail}`} className="underline">
            {legalContactEmail}
        </a>
    );
}

const sections: LegalSection[] = [
    {
        id: 'titolare',
        title: 'Chi è il titolare del trattamento',
        content: (
            <>
                <LegalParagraph>
                    MioPersonal è un progetto in fase beta, gestito a titolo
                    personale e senza scopo di lucro da due persone fisiche,
                    contitolari del trattamento ai sensi dell’art. 26 del
                    Regolamento (UE) 2016/679 («GDPR»):{' '}
                    {legalOwners
                        .map((owner) => `${owner.name} (${owner.town})`)
                        .join(' e ')}
                    .
                </LegalParagraph>
                <LegalParagraph>
                    Decidiamo insieme come e perché trattare i tuoi dati e ci
                    dividiamo i compiti tra di noi. Puoi esercitare i tuoi
                    diritti nei confronti di ciascuno dei due, scrivendo a{' '}
                    <Email />. Su richiesta ti mandiamo il contenuto essenziale
                    del nostro accordo di contitolarità.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'interessati',
        title: 'A chi si rivolge questa informativa',
        content: (
            <LegalList
                items={[
                    'A chi visita il sito o usa l’app installata, anche senza account.',
                    'Ai clienti, che cercano un trainer, prenotano e usano la loro area.',
                    'Ai personal trainer, che pubblicano un profilo e gestiscono le prenotazioni.',
                    'A chi ci scrive dalla pagina Contatti o con «Segnala un problema».',
                    'Alle persone che un trainer aggiunge a mano all’elenco dei propri clienti, anche se non hanno un account (vedi «Da dove arrivano i dati»).',
                ]}
            />
        ),
    },
    {
        id: 'dati',
        title: 'Quali dati raccogliamo',
        content: (
            <>
                <LegalList
                    items={[
                        'Dati dell’account: nome, cognome, nome utente (visibile nell’indirizzo del profilo pubblico dei trainer), email, telefono e password (salvata in forma cifrata), con la data in cui hai accettato i termini. Se chiedi di cambiare email, quella nuova finché non la confermi.',
                        'Se usi «Continua con Google»: l’identificativo del tuo account Google, nome, cognome ed email. Non riceviamo la tua password Google né la tua foto.',
                        'Profilo cliente, se lo completi: foto, città in cui ti alleni, obiettivo, discipline, orari preferiti, budget indicativo e trainer salvati nei preferiti.',
                        '«Su di te», se lo compili: anno di nascita, sesso, livello, da quanto ti alleni, quanto ti muovi, quante volte a settimana vorresti allenarti, sport praticati e una nota per il trainer.',
                        'Altezza e peso, solo se scegli di indicarli dando il consenso apposito; con lo stesso consenso, il peso che segni nel tempo nella tua «Panoramica».',
                        'Il diario della «Panoramica», se lo usi: gli allenamenti che segni (tipo, giorno e, se li scrivi, minuti, fatica e una nota), il tuo obiettivo settimanale e i traguardi raggiunti, calcolati anche dalle sedute prenotate qui.',
                        'Con chi condividi i progressi (trainer per trainer, se lo attivi) e le note che i tuoi trainer scrivono per te.',
                        'Profilo trainer: foto e galleria, presentazione, anni di esperienza, discipline, obiettivi con cui lavori, zone, nome e indirizzo dei luoghi in cui alleni, indicazioni per arrivare, servizi, pacchetti e prezzi, orari di lavoro, certificazioni e relativi attestati.',
                        'Elenco clienti del trainer: per ogni cliente nome, e, se il trainer li inserisce, email, telefono, obiettivo, note private, pagamenti segnati a mano (importo, data e una nota) e una nota condivisa con il cliente. Le note private e i pagamenti li vede solo il trainer.',
                        'Google Calendar del trainer, se lo colleghi: l’identificativo e l’email dell’account Google e le chiavi di accesso (salvate cifrate), per scrivere le sedute in un calendario «MioPersonal» creato apposta. Solo se attivi «Blocca gli orari occupati», leggiamo anche gli orari di inizio e fine in cui sei impegnato nei tuoi calendari Google, mai titoli, luoghi, partecipanti o dettagli degli impegni.',
                        'Social del trainer, se li colleghi (Instagram, TikTok, Facebook, YouTube): l’identificativo dell’account, il nome utente (su Facebook il nome) e il link al profilo. Non conserviamo le chiavi di accesso che il social ci dà, né leggiamo post, messaggi o follower. Se scrivi a mano il tuo nome Instagram, salviamo solo quello.',
                        'Prenotazioni: trainer scelto, servizio, data, orario, luogo, stato della prenotazione con la sua storia (richiesta, conferma, proposta di un altro orario, annullamento) e i pacchetti di sedute con le sedute usate.',
                        '«Invita un amico»: se ti unisci alla seduta di un altro con il suo link di invito, il fatto che hai accettato o rinunciato.',
                        'Lista d’attesa: il trainer e il giorno per cui hai chiesto di essere avvisato se si libera un posto.',
                        'Assenze: se non ti presenti a una seduta confermata, il trainer può segnarla come «saltata».',
                        'Recensioni e risposte pubblicate sulla piattaforma.',
                        'Segnalazioni di contenuti («Segnala» su un profilo o una recensione): chi segnala, il contenuto, il motivo, la descrizione facoltativa e l’esito deciso dal team.',
                        '«Messaggi» tra te e i tuoi trainer: il testo, le foto, i PDF (per esempio le schede di allenamento) e i messaggi vocali allegati, la data di invio e quando hai aperto la conversazione.',
                        'Notifiche: quelle che vedi nella campanella del sito e, se le attivi sul tuo dispositivo, le notifiche push. Per inviarle salviamo l’indirizzo tecnico e le chiavi che il browser ci dà per quel dispositivo.',
                        'Messaggi che ci invii dalla pagina Contatti.',
                        'Quello che ci invii con «Segnala un problema»: il testo, lo screenshot se lo alleghi, la pagina in cui eri (senza i dettagli dell’indirizzo, come filtri o codici), il tipo di dispositivo e di browser, la dimensione dello schermo e se usavi l’app installata. Non registriamo il contenuto della pagina.',
                        'Dati tecnici: indirizzo IP, tipo di browser, registri di accesso, data dell’ultima attività e giorni in cui hai usato il sito, cookie tecnici.',
                        'Statistiche: le ricerche fatte (città, discipline, filtri usati e numero di risultati), salvate senza collegarle a te. Per contare una volta sola chi apre il profilo di un trainer salviamo, per ogni giorno, un codice cifrato da cui non si risale a te: lo ricaviamo dal tuo account o, se non hai fatto l’accesso e hai accettato le statistiche, dal cookie mp_visitor. Le visite al sito le conta Cloudflare Web Analytics, anche questo solo se accetti le statistiche: a noi arrivano solo i totali.',
                        'Da dove sei arrivato quando ti sei iscritto: il canale (per esempio Google, Instagram o il nome di una campagna) e la prima pagina vista.',
                        'Le tue scelte sui cookie, con data e versione della cookie policy, per poter dimostrare il consenso.',
                        'Per i membri del team di MioPersonal: le azioni fatte nell’area di amministrazione (per esempio l’approvazione di un profilo), con data e indirizzo IP.',
                        'Solo nel tuo browser, mai sui nostri server: la bozza della registrazione trainer, finché la invii o ricominci.',
                    ]}
                />
                <LegalNote>
                    Altezza e peso possono dire qualcosa sulla tua salute: li
                    salviamo solo con il tuo consenso esplicito e puoi
                    cancellarli quando vuoi da «Modifica profilo»; togliendo il
                    consenso cancelliamo anche il peso segnato nel tempo. Non
                    chiediamo altri dati sulla salute (malattie, infortuni,
                    farmaci): ti chiediamo di non inserirli nei messaggi, nelle
                    note o nelle recensioni.
                </LegalNote>
            </>
        ),
    },
    {
        id: 'fonti',
        title: 'Da dove arrivano i dati',
        content: (
            <>
                <LegalParagraph>
                    Quasi tutti i dati ce li dai tu, quando usi il sito. Alcuni
                    arrivano da altri:
                </LegalParagraph>
                <LegalList
                    items={[
                        'da Google, se usi «Continua con Google» o, da trainer, colleghi Google Calendar;',
                        'dai social che un trainer collega al profilo;',
                        'dai trainer: le sedute segnate come saltate, le note condivise con te e, se un trainer ti aggiunge a mano al suo elenco clienti, il nome e gli eventuali email, telefono e obiettivo che inserisce;',
                        'dagli altri utenti: le recensioni e le risposte, le segnalazioni, gli inviti a una seduta.',
                    ]}
                />
                <LegalParagraph>
                    Il trainer che aggiunge una persona al proprio elenco
                    clienti deve avere il diritto di farlo e informarla. Se
                    pensi di essere stato aggiunto senza saperlo, scrivici a{' '}
                    <Email />.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'finalita',
        title: 'Perché li usiamo e su quale base',
        content: (
            <LegalList
                items={[
                    'Creare e gestire il tuo account, anche con l’accesso tramite Google, e le prenotazioni, compresi inviti, liste d’attesa e pacchetti: esecuzione del servizio che ci chiedi (art. 6.1.b GDPR).',
                    'Permettere ai trainer di gestire il proprio elenco clienti, le note e i pagamenti segnati a mano: esecuzione del servizio che il trainer ci chiede (art. 6.1.b). Per le persone aggiunte a mano, che non hanno un account, il nostro legittimo interesse a offrire ai trainer questo strumento (art. 6.1.f).',
                    'Scrivere le sedute del trainer nel suo Google Calendar e, solo se attiva «Blocca gli orari occupati», non far prenotare gli orari in cui è già impegnato: esecuzione del servizio che il trainer ci chiede collegando il calendario (art. 6.1.b).',
                    'Verificare i profili dei trainer prima di pubblicarli: esecuzione del servizio e nostro legittimo interesse a una piattaforma affidabile (art. 6.1.b e 6.1.f).',
                    'Inviarti email e notifiche di servizio, per esempio la conferma di una prenotazione (art. 6.1.b). Le notifiche push solo se le attivi tu sul dispositivo, e le spegni quando vuoi.',
                    'Mostrare ai trainer a cui chiedi una seduta la tua percentuale di presenza, calcolata sulle sedute svolte con tutti i trainer e su quelle segnate come saltate: legittimo interesse dei trainer a organizzare il proprio lavoro (art. 6.1.f). Puoi opporti scrivendoci.',
                    'Mostrare ai trainer a cui chiedi una seduta quello che scrivi in «Su di te», perché possano prepararla su misura: esecuzione del servizio (art. 6.1.b). Altezza e peso solo con il tuo consenso esplicito (art. 9.2.a GDPR), che puoi revocare togliendo la spunta: li cancelliamo subito.',
                    'Mostrarti nella «Panoramica» i tuoi allenamenti, l’obiettivo e i traguardi: esecuzione del servizio (art. 6.1.b). Il peso nel tempo solo con il consenso esplicito (art. 9.2.a).',
                    'Mostrare i tuoi progressi a un trainer solo se attivi la condivisione con lui: il tuo consenso (art. 6.1.a, e 9.2.a per il peso), che revochi spegnendo l’interruttore.',
                    'Oggi non inviamo newsletter né novità promozionali. Se lo faremo, sarà solo con il tuo consenso, revocabile in ogni momento (art. 6.1.a).',
                    'Gestire le segnalazioni di contenuti e rimuovere quelli illeciti o contrari ai termini: legittimo interesse a una piattaforma sicura (art. 6.1.f) e obblighi del Regolamento (UE) 2022/2065 sui servizi digitali (art. 6.1.c).',
                    'Leggere e risolvere i problemi che ci segnali con «Segnala un problema» o dalla pagina Contatti, e risponderti per email: legittimo interesse a far funzionare bene il servizio e a rispondere a chi ci scrive (art. 6.1.f).',
                    'Proteggere la piattaforma da abusi e accessi non autorizzati e tenere traccia delle azioni del team: legittimo interesse (art. 6.1.f).',
                    'Statistiche interne per migliorare il servizio (quanti utenti sono attivi, cosa si cerca e non si trova, quante persone aprono un profilo): legittimo interesse (art. 6.1.f), con dati anonimi o cifrati. Il cookie mp_visitor e Cloudflare Web Analytics solo con il tuo consenso alle statistiche (art. 6.1.a GDPR e art. 122 del Codice privacy), che revochi da «Impostazioni cookie».',
                    'Rispettare obblighi di legge e difendere i nostri diritti in caso di contestazioni (art. 6.1.c e 6.1.f).',
                ]}
            />
        ),
    },
    {
        id: 'conferimento',
        title: 'Quali dati sono obbligatori',
        content: (
            <>
                <LegalParagraph>
                    Per creare un account servono nome, cognome, nome utente,
                    email, telefono e password (con Google, i dati che Google ci
                    passa): senza non possiamo registrarti. Per pubblicare un
                    profilo trainer servono anche i dati richiesti nella
                    registrazione trainer, che il team verifica.
                </LegalParagraph>
                <LegalParagraph>
                    Tutto il resto è facoltativo: profilo cliente, «Su di te»,
                    altezza e peso, diario, foto, collegamenti con Google
                    Calendar e con i social, notifiche push, statistiche. Se non
                    lo indichi puoi usare comunque MioPersonal; solo alcune
                    funzioni, come i suggerimenti su misura, saranno meno
                    precise.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'google-calendar',
        title: 'Google Calendar e dati ricevuti da Google',
        content: (
            <>
                <LegalParagraph>
                    Il collegamento con Google Calendar è facoltativo e
                    riservato ai trainer. Con il permesso che ci dai su Google
                    creiamo un calendario «MioPersonal» sul tuo account e ci
                    scriviamo solo le tue sedute ed eventi confermati: non
                    leggiamo né modifichiamo gli altri tuoi calendari.
                </LegalParagraph>
                <LegalParagraph>
                    Solo se attivi «Blocca gli orari occupati», con un permesso
                    in più, vediamo l’elenco dei tuoi calendari e gli orari di
                    inizio e fine in cui sei impegnato. Non riceviamo titoli,
                    descrizioni, luoghi o partecipanti dei tuoi impegni. Usiamo
                    questi orari solo per non far prenotare ai clienti un orario
                    in cui sei già impegnato; i clienti vedono solo che
                    quell’orario non è disponibile.
                </LegalParagraph>
                <LegalParagraph>
                    Non vendiamo i dati ricevuti da Google, non li usiamo per
                    pubblicità né per addestrare modelli di intelligenza
                    artificiale, non li condividiamo con terzi e nessuno del
                    team li legge, salvo che tu ce lo chieda, per sicurezza o
                    per obblighi di legge. L’uso e il trasferimento ad altre app
                    delle informazioni ricevute dalle API di Google rispettano
                    le{' '}
                    <a
                        href="https://developers.google.com/terms/api-services-user-data-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                    >
                        Google API Services User Data Policy
                    </a>
                    , inclusi i requisiti di Uso limitato (Limited Use).
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'destinatari',
        title: 'Chi può vedere i tuoi dati',
        content: (
            <>
                <LegalList
                    items={[
                        'Il trainer a cui chiedi una seduta vede nome e cognome, servizio, data e orario, la tua percentuale di presenza e quello che hai scritto in «Su di te» (con altezza e peso solo se li hai indicati); email e telefono solo dopo che ha confermato una tua prenotazione.',
                        'Il trainer vede anche quello che lui stesso inserisce nel suo elenco clienti (note private, pagamenti): il cliente non vede note private e pagamenti, solo la nota condivisa.',
                        'Un trainer con cui ti sei allenato vede i tuoi progressi (allenamenti, settimane di fila, obiettivo e, con il consenso, il peso) solo se attivi la condivisione con lui; le note del diario restano tue e le sedute con altri trainer compaiono senza il loro nome.',
                        'Se ti unisci alla seduta di un altro con «Invita un amico», chi ti ha invitato vede il tuo nome e se hai accettato o rinunciato; il trainer vede chi partecipa alla seduta.',
                        'I «Messaggi» e i loro allegati li vedete solo tu e il trainer con cui scrivi.',
                        'Se condividi un traguardo, l’immagine la crei tu sul tuo dispositivo e decidi tu dove pubblicarla.',
                        'Sul profilo pubblico del trainer, visibile a tutti, compaiono nome e cognome, nome utente, foto, presentazione, servizi e prezzi, certificazioni (titolo ed ente, non l’attestato), il nome e l’indirizzo degli studi in cui allena, i social collegati (con il link al profilo) e le recensioni.',
                        'Nelle recensioni compaiono il tuo nome e l’iniziale del cognome, per esempio «Anna B.».',
                        'Il team di MioPersonal, ciascuno solo per le pagine che il proprio ruolo gli consente: per verificare i profili dei trainer, rispondere alle tue richieste e gestire le segnalazioni.',
                        'Se usi «Continua con Google», Google sa che hai fatto l’accesso a MioPersonal: per quella parte è un titolare autonomo, con la sua informativa.',
                        'Se colleghi un social, quella piattaforma (Meta per Instagram e Facebook, TikTok, Google per YouTube) sa che hai autorizzato MioPersonal: per quella parte è un titolare autonomo, con la sua informativa.',
                        'Se sei un trainer e colleghi Google Calendar, Google riceve le sedute che scriviamo nel tuo calendario «MioPersonal» (servizio, nome del cliente, luogo, data e orario): per il tuo account Google è un titolare autonomo, con la sua informativa.',
                        'Se attivi le notifiche push, il servizio di notifiche del tuo browser (per esempio Google per Chrome, Apple per Safari, Mozilla per Firefox) le recapita al tuo dispositivo. Il contenuto viaggia cifrato.',
                        'I fornitori che ci aiutano a far funzionare il servizio, nominati responsabili del trattamento: Hetzner Online GmbH (Germania) per i server, Brevo (Sendinblue SAS, Francia) per l’invio delle email, Cloudflare (Cloudflare Inc., USA) per la rete che porta il sito fino a te, la protezione dagli attacchi e, solo con il tuo consenso, il conteggio delle visite, Sentry (Functional Software Inc., USA) per la segnalazione degli errori tecnici e Backblaze (Backblaze Inc., USA) per conservare le copie di sicurezza. A Sentry arrivano solo i dettagli dell’errore (pagina, browser, punto del codice in cui si è verificato), senza nome, email o indirizzo IP e senza cookie. Le copie di sicurezza le cifriamo sui nostri server prima di inviarle: Backblaze non può leggerle.',
                        'Le autorità, solo quando la legge ce lo impone.',
                    ]}
                />
                <LegalParagraph>
                    Non vendiamo né cediamo i tuoi dati a terzi per finalità di
                    marketing.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'luogo',
        title: 'Dove sono conservati',
        content: (
            <LegalParagraph>
                I dati sono conservati su server di Hetzner situati nell’Unione
                europea. Anche le segnalazioni di errore restano nella regione
                europea di Sentry, e le copie di sicurezza, cifrate, nella
                regione europea di Backblaze. Sentry, Cloudflare e Backblaze
                però sono società statunitensi, come alcuni servizi di notifica
                dei browser, quindi per un eventuale accesso dagli Stati Uniti
                valgono le garanzie previste dagli artt. 45 e 46 del GDPR: la
                decisione di adeguatezza sul Data Privacy Framework UE-USA, per
                le società certificate, e le clausole contrattuali standard
                della Commissione europea.
            </LegalParagraph>
        ),
    },
    {
        id: 'conservazione',
        title: 'Per quanto tempo li teniamo',
        content: (
            <LegalList
                items={[
                    'Dati dell’account, del profilo e storico delle prenotazioni: finché l’account è attivo.',
                    'Quando elimini l’account lo blocchiamo subito e annulliamo le prenotazioni future; dopo 30 giorni, il tempo per cambiare idea accedendo di nuovo, cancelliamo i dati dell’account, la foto, le preferenze e i preferiti. Dalle copie di sicurezza spariscono entro 30 giorni.',
                    'Dopo l’eliminazione restano, senza alcun collegamento a te, le prenotazioni passate nello storico del trainer e le recensioni che hai scritto, che compaiono come «Utente anonimo».',
                    'Se un trainer chiude il profilo, cancelliamo anche servizi, foto, attestati, recensioni ricevute, elenco clienti con note e pagamenti, e prenotazioni legate al profilo.',
                    'Elenco clienti del trainer (nome, contatti, note e pagamenti): finché il trainer non toglie il cliente dal suo elenco o chiude il profilo. Restano nell’elenco del trainer anche se il cliente elimina il proprio account, come in un’agenda; si cancellano invece i «Messaggi» e il collegamento con l’account.',
                    'Social collegati dal trainer: finché non li scolleghi da «Modifica profilo» (premendo «Scollega» li cancelliamo subito) o chiudi il profilo. Puoi anche revocare l’accesso dalle impostazioni del social: il collegamento resta finché non lo scolleghi qui.',
                    'Google Calendar del trainer: le chiavi di accesso finché non lo scolleghi dalle Impostazioni (premendo «Scollega» le cancelliamo subito, insieme al calendario «MioPersonal» creato sul tuo account Google) o chiudi il profilo. Gli orari occupati letti con «Blocca gli orari occupati» li sostituiamo a ogni lettura, ogni 10 minuti circa, e li cancelliamo subito quando disattivi l’opzione o scolleghi il calendario. Puoi anche revocare l’accesso dalle impostazioni del tuo account Google.',
                    'Attestati caricati dai trainer: li cancelliamo appena il team approva o rifiuta il profilo. Restano titolo, ente e anno della certificazione.',
                    'Lista d’attesa: fino al giorno per cui l’hai chiesta; poi la cancelliamo.',
                    'Notifiche della campanella: 90 giorni. Iscrizione alle notifiche push: finché non le disattivi, elimini l’account o il browser la annulla.',
                    'Registri tecnici di accesso: 14 giorni.',
                    'Segnalazioni di errore (Sentry): 30 giorni.',
                    '«Messaggi» tra cliente e trainer: il testo finché esiste il rapporto (il cliente nei «Clienti» del trainer) e lo cancelliamo con l’account del cliente o quando il trainer chiude il profilo. Foto, PDF e messaggi vocali allegati li cancelliamo 10 giorni dopo l’invio.',
                    'Messaggi dalla pagina Contatti: li salviamo sul sito, perché il team li legga, e li cancelliamo 12 mesi dopo l’invio. Arrivano anche nella casella email del team, dove li teniamo 12 mesi dalla risposta.',
                    '«Segnala un problema», con lo screenshot: 90 giorni dall’invio, poi li cancelliamo; prima, se elimini l’account. Se ti rispondiamo per email, la conversazione resta nella casella del team come i messaggi dalla pagina Contatti.',
                    'Scelte sui cookie: 12 mesi dalla scelta, per poter dimostrare il consenso.',
                    'Visite ai profili (il codice cifrato di chi li ha aperti, per giorno): 25 mesi, per confrontare un anno con quello prima.',
                ]}
            />
        ),
    },
    {
        id: 'sicurezza',
        title: 'Come proteggiamo i dati',
        content: (
            <LegalParagraph>
                Il sito funziona solo su connessione cifrata (HTTPS). Le
                password sono salvate in forma cifrata e non le può leggere
                nessuno, nemmeno noi; le chiavi di accesso a Google Calendar
                sono cifrate e le copie di sicurezza sono cifrate prima di
                lasciare i nostri server. Ogni membro del team accede solo alle
                pagine di amministrazione che il suo ruolo gli consente, e le
                azioni fatte lì vengono registrate. Nessun sistema è sicuro al
                100%: se succede qualcosa che mette a rischio i tuoi dati, ti
                avvisiamo e lo comunichiamo al Garante quando la legge lo
                richiede.
            </LegalParagraph>
        ),
    },
    {
        id: 'decisioni',
        title: 'Decisioni automatizzate',
        content: (
            <LegalParagraph>
                Non prendiamo decisioni basate solo su un trattamento
                automatizzato che abbiano effetti giuridici o altrettanto
                importanti su di te (art. 22 GDPR). L’ordine dei risultati della
                ricerca e la percentuale di presenza sono calcolati in
                automatico, ma servono solo a mostrare le informazioni: come
                ordiniamo i trainer è spiegato nei{' '}
                <Link href={`${terms.url()}#ordine`}>Termini e condizioni</Link>
                , e la decisione di confermare una seduta resta del trainer.
            </LegalParagraph>
        ),
    },
    {
        id: 'cookie',
        title: 'Cookie',
        content: (
            <LegalParagraph>
                Usiamo cookie tecnici e, solo con il tuo consenso, strumenti di
                statistica. Tutti i dettagli, e come cambiare la tua scelta,
                nella <Link href={cookies.url()}>Cookie policy</Link>.
            </LegalParagraph>
        ),
    },
    {
        id: 'diritti',
        title: 'I tuoi diritti',
        content: (
            <>
                <LegalParagraph>
                    In ogni momento puoi chiederci di accedere ai tuoi dati
                    (art. 15 GDPR), correggerli (art. 16), cancellarli (art.
                    17), limitarne l’uso (art. 18), riceverli in un formato
                    leggibile per passarli a un altro servizio (portabilità,
                    art. 20) o opporti al trattamento basato sul legittimo
                    interesse, come la percentuale di presenza (art. 21). Puoi
                    revocare i consensi dati, senza effetti sui trattamenti già
                    fatti.
                </LegalParagraph>
                <LegalParagraph>
                    Nome e telefono li correggi da solo nelle Impostazioni, dove
                    puoi anche cambiare la scelta sui cookie ed eliminare
                    l’account. Per cambiare email, ricevere una copia dei tuoi
                    dati o per tutto il resto scrivi a <Email /> o usa la pagina
                    Contatti, argomento «Privacy e dati». Per proteggere i tuoi
                    dati potremmo chiederti di confermare la tua identità.
                </LegalParagraph>
                <LegalParagraph>
                    Rispondiamo entro un mese, prorogabile di altri due nei casi
                    più complessi, e te lo diciamo. Se pensi che i tuoi dati non
                    siano trattati correttamente, puoi presentare reclamo al
                    Garante per la protezione dei dati personali (
                    <a
                        href="https://www.garanteprivacy.it"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        garanteprivacy.it
                    </a>
                    ) o all’autorità del Paese UE in cui vivi o lavori.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'minori',
        title: 'Minori',
        content: (
            <LegalParagraph>
                MioPersonal è riservato a chi ha almeno 18 anni. Non raccogliamo
                consapevolmente dati di minori: se ci accorgiamo che un account
                appartiene a un minore, lo chiudiamo e cancelliamo i suoi dati.
            </LegalParagraph>
        ),
    },
    {
        id: 'modifiche',
        title: 'Modifiche a questa informativa',
        content: (
            <LegalParagraph>
                Se cambiamo qualcosa di importante te lo diciamo via email o con
                un avviso sulla piattaforma prima che si applichi. In alto trovi
                sempre la data dell’ultimo aggiornamento.
            </LegalParagraph>
        ),
    },
];

export default function Privacy() {
    return (
        <LegalPage
            pageName="Privacy policy"
            title="Informativa sulla privacy"
            intro="Come MioPersonal raccoglie e usa i tuoi dati quando cerchi un trainer, prenoti una seduta o ti iscrivi come personal trainer, e quali sono i tuoi diritti (artt. 13 e 14 GDPR)."
            updatedOn={legalUpdatedOn}
            sections={sections}
        />
    );
}
