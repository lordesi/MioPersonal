import { Link } from '@inertiajs/react';
import type { LegalSection } from '@/components/legal/legal-page';
import LegalPage, {
    LegalList,
    LegalParagraph,
} from '@/components/legal/legal-page';
import {
    legalContactEmail,
    legalOwnerNames,
    legalUpdatedOn,
} from '@/lib/legal-info';
import { cookies, privacy } from '@/routes/legal';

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
        id: 'servizio',
        title: 'Il servizio e chi lo gestisce',
        content: (
            <>
                <LegalParagraph>
                    MioPersonal è una piattaforma che permette di trovare
                    personal trainer in tutta Italia, consultarne il profilo e
                    prenotare una seduta, e ai trainer di gestire profilo,
                    agenda e clienti. È in fase beta e gratuita per clienti e
                    trainer.
                </LegalParagraph>
                <LegalParagraph>
                    MioPersonal è gestito a titolo personale, senza scopo di
                    lucro, da due persone fisiche: {legalOwnerNames}. Puoi
                    scriverci a <Email />.
                </LegalParagraph>
                <LegalParagraph>
                    Usando MioPersonal accetti questi termini. Come trattiamo i
                    tuoi dati lo spieghiamo nell’
                    <Link href={privacy.url()}>Informativa privacy</Link> e, per
                    i cookie, nella{' '}
                    <Link href={cookies.url()}>Cookie policy</Link>.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'account',
        title: 'Il tuo account',
        content: (
            <LegalList
                items={[
                    'Per prenotare o pubblicare un profilo serve un account, anche con «Continua con Google». Devi avere almeno 18 anni.',
                    'I dati che inserisci devono essere veri e aggiornati. Il nome utente non deve imitare altre persone, marchi o MioPersonal.',
                    'L’account è personale: non cederlo e non usare quello di altri. Sei responsabile della sicurezza della tua password e di ciò che avviene con il tuo account; se pensi che qualcuno lo usi senza permesso, cambia la password e scrivici.',
                ]}
            />
        ),
    },
    {
        id: 'ruolo',
        title: 'Il ruolo di MioPersonal',
        content: (
            <>
                <LegalParagraph>
                    I trainer sono professionisti indipendenti: MioPersonal non
                    è il loro datore di lavoro e non è parte dell’accordo tra
                    cliente e trainer. L’accordo per la seduta lo concludete
                    direttamente voi: prezzi, modalità di pagamento e
                    svolgimento della seduta sono concordati tra cliente e
                    trainer, e il trainer ne risponde verso il cliente.
                </LegalParagraph>
                <LegalParagraph>
                    I prezzi mostrati sul profilo sono indicati dal trainer.
                    MioPersonal non incassa pagamenti: paghi il trainer
                    direttamente, nei modi concordati con lui, che ti rilascia i
                    documenti fiscali previsti dalla legge.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'prenotazioni',
        title: 'Prenotazioni',
        content: (
            <LegalList
                items={[
                    'Quando prenoti, lo slot resta riservato per te finché il trainer conferma o rifiuta la richiesta, al massimo per 24 ore dall’invio.',
                    'Se il trainer non risponde entro 24 ore, la richiesta decade e lo slot torna libero. Lo stato di ogni richiesta lo trovi nella tua area cliente; ti avvisiamo con una notifica quando il trainer conferma.',
                    'Alcuni trainer confermano in automatico («Conferma immediata» sul profilo): in quel caso la prenotazione è confermata appena la invii.',
                    'Dopo la conferma il trainer riceve la tua email e il tuo telefono per organizzare la seduta. Nome e indirizzo dello studio sono indicati sul suo profilo.',
                    'Con «Invita un amico» puoi condividere il link di una seduta per più persone: chi lo usa si unisce alla tua prenotazione.',
                    'Se un giorno è pieno puoi metterti in lista d’attesa: ti avvisiamo se si libera un posto, ma il posto non è riservato finché non prenoti.',
                ]}
            />
        ),
    },
    {
        id: 'cancellazioni',
        title: 'Cancellazioni e assenze',
        content: (
            <LegalList
                items={[
                    'Una richiesta non ancora confermata puoi annullarla dalla tua area fino all’inizio della seduta.',
                    'Una prenotazione confermata puoi annullarla gratuitamente fino al termine indicato sul profilo del trainer: 12, 24 o 48 ore prima (di norma 24). Dopo il termine non si può più annullare dalla piattaforma: accordati direttamente con il trainer.',
                    'Per cambiare orario annulli e prenoti di nuovo. Il trainer può proporti un altro orario: la seduta si sposta solo se accetti, e finché non rispondi resta quello di prima. Mentre c’è una proposta puoi anche annullare gratis.',
                    'Il trainer può rifiutare una richiesta non ancora confermata. Se dopo la conferma non può più fare la seduta, la annulla e ti avvisiamo con una notifica; una seduta di un pacchetto torna disponibile.',
                    'Entro 7 giorni dalla seduta il trainer può segnarla come saltata se non ti presenti. Le sedute saltate contano nella percentuale di presenza che vedono i trainer a cui chiedi una seduta; eventuali penali le concordi con lui. Se pensi che un’assenza sia sbagliata, scrivici.',
                    'Se un trainer chiude il profilo, le sue prenotazioni vengono annullate.',
                ]}
            />
        ),
    },
    {
        id: 'pacchetti',
        title: 'Pacchetti di sedute',
        content: (
            <LegalList
                items={[
                    'Alcuni trainer offrono pacchetti di più sedute a un prezzo complessivo. Il pacchetto si attiva quando il trainer conferma la prima seduta; le successive le prenoti dal suo profilo.',
                    'Pagamento, eventuale scadenza e rimborsi delle sedute non usate li concordi direttamente con il trainer: MioPersonal non incassa nulla e il contatore delle sedute è solo un promemoria.',
                    'Una seduta annullata in tempo torna disponibile nel pacchetto; una seduta segnata come saltata conta come usata.',
                    'Se il trainer chiude il profilo, il pacchetto non è più visibile sulla piattaforma: per le sedute rimaste accordati con lui.',
                ]}
            />
        ),
    },
    {
        id: 'messaggi',
        title: 'Messaggi e notifiche',
        content: (
            <LegalList
                items={[
                    '«Messaggi» serve a cliente e trainer per organizzare le sedute e l’allenamento. Usalo con rispetto: niente pubblicità, spam o contenuti offensivi.',
                    'Foto, PDF e messaggi vocali allegati restano disponibili per 10 giorni dall’invio, poi li cancelliamo: se ti servono, salvali sul tuo dispositivo.',
                    'Non inserire dati sulla salute (malattie, infortuni, farmaci) nei messaggi, nelle note o nelle recensioni: se devi parlarne, fallo direttamente con il trainer.',
                    'Ti avvisiamo per email e nella campanella del sito; le notifiche push solo se le attivi sul tuo dispositivo. Sono avvisi di servizio: una notifica che non arriva non cambia lo stato della prenotazione, che trovi sempre nella tua area.',
                ]}
            />
        ),
    },
    {
        id: 'trainer',
        title: 'Regole per i personal trainer',
        content: (
            <LegalList
                items={[
                    'Pubblichi informazioni vere su qualifiche, esperienza, servizi e prezzi.',
                    'Ti impegni a possedere le qualifiche che dichiari e a svolgere la tua attività nel rispetto delle norme che la regolano, anche fiscali. Ti consigliamo un’assicurazione di responsabilità civile professionale.',
                    'Mantieni aggiornati orari e regole di prenotazione e rispondi alle richieste entro 24 ore.',
                    'Il profilo è pubblicato la prima volta solo dopo la verifica del nostro team, che può chiedere modifiche o rifiutarlo. Il team controlla le informazioni del profilo e gli eventuali attestati caricati: non è una verifica dell’identità né una garanzia delle qualifiche.',
                    'Dopo l’approvazione, le modifiche a profilo, servizi e foto sono pubblicate subito, sotto la tua responsabilità; il team può controllarle in ogni momento.',
                    'Segni una seduta come saltata solo se il cliente non si è presentato davvero: conta nella percentuale di presenza che vedono gli altri trainer.',
                    'Nell’elenco clienti puoi aggiungere anche persone che non usano MioPersonal, con note e pagamenti segnati a mano. Inserisci solo dati che hai il diritto di usare, informa le persone che aggiungi e non inserire dati sulla salute. I dati dei clienti ricevuti tramite MioPersonal li usi solo per organizzare e svolgere le sedute, non per pubblicità non richiesta.',
                    'Puoi collegare il tuo Google Calendar: le sedute confermate compaiono in un calendario «MioPersonal» sul tuo account e, se attivi «Blocca gli orari occupati», gli orari in cui sei impegnato su Google non si possono prenotare. È facoltativo e puoi scollegarlo quando vuoi. Fanno fede le prenotazioni su MioPersonal: il calendario Google è una copia che può aggiornarsi con qualche minuto di ritardo o non aggiornarsi se Google non risponde, e un impegno conta come occupato solo se su Google è segnato «Occupato».',
                ]}
            />
        ),
    },
    {
        id: 'contenuti',
        title: 'I contenuti che pubblichi',
        content: (
            <>
                <LegalParagraph>
                    Foto, testi, recensioni e altri contenuti che pubblichi
                    restano tuoi. Pubblicandoli ci dai il permesso, gratuito e
                    non esclusivo, di mostrarli su MioPersonal e di adattarli
                    (per esempio ridimensionare le foto) per tutto il tempo in
                    cui restano pubblicati, solo per far funzionare il servizio.
                </LegalParagraph>
                <LegalParagraph>
                    Pubblica solo contenuti di cui hai i diritti: se in una foto
                    compaiono altre persone, devi avere il loro permesso.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'recensioni',
        title: 'Recensioni',
        content: (
            <>
                <LegalParagraph>
                    Può lasciare una recensione solo chi ha svolto con quel
                    trainer una seduta confermata su MioPersonal e non segnata
                    come saltata, con l’email verificata: una recensione per
                    ogni prenotazione. Le recensioni sono pubblicate subito e
                    non si possono modificare; per cambiarne o toglierne una
                    tua, scrivici. Il trainer può rispondere pubblicamente.
                </LegalParagraph>
                <LegalParagraph>
                    Le recensioni devono essere oneste, rispettose e basate
                    sulla tua esperienza. Non verifichiamo il contenuto prima
                    della pubblicazione, ma solo chi ha davvero svolto una
                    seduta può scriverne una. Le recensioni non sono mai pagate
                    né scambiate con vantaggi.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'segnalazioni',
        title: 'Segnalazioni e moderazione',
        content: (
            <LegalList
                items={[
                    'Se trovi un profilo o una recensione offensivi, falsi, con dati personali o illegali, segnalacelo con «Segnala» sul contenuto o dalla pagina Contatti, indicando dove si trova e perché va tolto.',
                    'Esaminiamo ogni segnalazione con attenzione e senza ritardi. Se il contenuto viola la legge o questi termini lo rimuoviamo o lo nascondiamo, e lo spieghiamo per email a chi l’ha pubblicato, con il motivo e come contestare la decisione.',
                    'Puoi contestare una nostra decisione rispondendo a quell’email o scrivendoci: la riesaminiamo e ti diamo una risposta motivata.',
                ]}
            />
        ),
    },
    {
        id: 'ordine',
        title: 'Come ordiniamo i trainer',
        content: (
            <>
                <LegalList
                    items={[
                        'Nella ricerca compaiono solo i trainer approvati dal team, visibili e non in pausa.',
                        'Se hai completato il profilo cliente, vengono prima i trainer più vicini alle tue preferenze, in quest’ordine: città, modalità (di persona o online), discipline in comune, obiettivo e prezzo entro il budget.',
                        'Poi, in una città, chi allena di persona prima di chi lavora solo online; poi chi ha più recensioni; a parità, i profili iscritti da più tempo.',
                        'Puoi scegliere un altro ordine: primo orario libero, prezzo o valutazione media.',
                        '«Trainer in evidenza» nella home: valutazione media più alta, poi numero di recensioni, poi i profili approvati più di recente.',
                    ]}
                />
                <LegalParagraph>
                    Nessun trainer paga per comparire più in alto: oggi non
                    esistono posizionamenti a pagamento.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'vietato',
        title: 'Cosa non è permesso',
        content: (
            <LegalList
                items={[
                    'Usare la piattaforma per scopi diversi dalla ricerca e prenotazione di sedute e dalla gestione della propria attività di trainer.',
                    'Pubblicare contenuti offensivi, discriminatori, ingannevoli o che violano i diritti di altri.',
                    'Creare account falsi o a nome di altri, o lasciare recensioni false.',
                    'Contattare gli utenti per pubblicità o spam.',
                    'Copiare in modo automatico i contenuti del sito (scraping) o raccogliere i dati degli utenti.',
                    'Tentare di accedere ad account o dati di altri, aggirare le misure di sicurezza o sovraccaricare il servizio.',
                ]}
            />
        ),
    },
    {
        id: 'proprieta',
        title: 'Marchio e contenuti di MioPersonal',
        content: (
            <LegalParagraph>
                Il nome MioPersonal, il logo, la grafica e il software del sito
                appartengono a chi gestisce MioPersonal. Puoi usarli solo per
                usare il servizio; non puoi copiarli o riutilizzarli senza il
                nostro permesso scritto.
            </LegalParagraph>
        ),
    },
    {
        id: 'responsabilita',
        title: 'Responsabilità',
        content: (
            <>
                <LegalParagraph>
                    Durante la beta il servizio è offerto così com’è e potrebbe
                    avere interruzioni o errori: lo miglioriamo di continuo, ma
                    non possiamo garantire che sia sempre disponibile.
                    MioPersonal non risponde dello svolgimento delle sedute, che
                    restano sotto la responsabilità del trainer e del cliente,
                    né dei contenuti pubblicati dagli utenti, salvo che, dopo
                    averne avuto notizia, non li abbia rimossi.
                </LegalParagraph>
                <LegalParagraph>
                    Nulla in questi termini limita la nostra responsabilità per
                    dolo o colpa grave, per danni alla persona o nei casi in cui
                    la legge non lo permette, né i diritti che la legge
                    riconosce ai consumatori.
                </LegalParagraph>
                <LegalParagraph>
                    Prima di iniziare un’attività fisica valuta con il tuo
                    medico eventuali controindicazioni.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'sospensione',
        title: 'Sospensione e chiusura dell’account',
        content: (
            <LegalParagraph>
                Puoi chiudere il tuo account quando vuoi dalle Impostazioni; se
                sei trainer puoi anche chiudere solo il profilo e tornare
                cliente. Se violi questi termini possiamo togliere il tuo
                profilo dalla ricerca o chiudere il tuo account: ti spieghiamo
                il motivo via email e puoi rispondere per chiarire. Se non è
                urgente, per i trainer almeno 30 giorni prima di chiudere
                l’account e comunque prima di sospenderlo.
            </LegalParagraph>
        ),
    },
    {
        id: 'contatti',
        title: 'Contatti e segnalazioni',
        content: (
            <LegalParagraph>
                Per domande, reclami e segnalazioni di contenuti illeciti, anche
                da parte delle autorità, il nostro punto di contatto unico (art.
                11 e 12 del Regolamento (UE) 2022/2065) è <Email />, in italiano
                o in inglese. Puoi scriverci anche dalla pagina Contatti.
            </LegalParagraph>
        ),
    },
    {
        id: 'modifiche',
        title: 'Modifiche ai termini',
        content: (
            <LegalParagraph>
                Possiamo aggiornare questi termini, per esempio quando
                aggiungiamo funzioni o cambia la legge. Le modifiche importanti
                ti saranno comunicate via email o sulla piattaforma almeno 15
                giorni prima che si applichino, salvo quelle imposte dalla
                legge. Se non le accetti puoi chiudere l’account prima che si
                applichino.
            </LegalParagraph>
        ),
    },
    {
        id: 'legge',
        title: 'Legge applicabile e controversie',
        content: (
            <LegalParagraph>
                Si applica la legge italiana. Se sei un consumatore restano
                salve le norme più favorevoli del Paese UE in cui vivi e, per le
                controversie, è competente il giudice del luogo in cui risiedi.
                Prima di rivolgerti a un giudice scrivici: proviamo sempre a
                risolvere insieme.
            </LegalParagraph>
        ),
    },
];

export default function Terms() {
    return (
        <LegalPage
            pageName="Termini e condizioni"
            title="Termini e condizioni d’uso"
            intro="Le regole per usare MioPersonal, sia se cerchi un trainer sia se sei un personal trainer."
            updatedOn={legalUpdatedOn}
            sections={sections}
            questions
        />
    );
}
