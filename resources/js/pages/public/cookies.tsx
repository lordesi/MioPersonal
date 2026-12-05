import { Link, usePage } from '@inertiajs/react';
import type { LegalSection } from '@/components/legal/legal-page';
import LegalPage, {
    LegalList,
    LegalNote,
    LegalParagraph,
} from '@/components/legal/legal-page';
import { brandOutlineClassName } from '@/components/mp/page-bits';
import type { CookieEntry } from '@/lib/cookie-catalog';
import { cookieCategories, cookiesOf } from '@/lib/cookie-catalog';
import { openCookieSettings } from '@/lib/cookie-consent';
import { legalContactEmail, legalUpdatedOn } from '@/lib/legal-info';
import { cn } from '@/lib/utils';
import { privacy } from '@/routes/legal';

// To be checked by a lawyer before the public launch.
// The tables come from lib/cookie-catalog.ts, the same list as "Impostazioni cookie".

/** A table on desktop, a card per cookie on phones. */
function CookieTable({ cookies }: { cookies: CookieEntry[] }) {
    return (
        <>
            <table className="hidden w-full text-left md:table">
                <thead>
                    <tr className="grid grid-cols-[1.4fr_2.4fr_1.1fr_1.1fr] gap-4 border-b border-separator pb-2.5">
                        {['Nome', 'A cosa serve', 'Durata', 'Tipo'].map(
                            (heading) => (
                                <th
                                    key={heading}
                                    scope="col"
                                    className="text-xs leading-4 font-semibold tracking-[0.6px] text-muted-foreground uppercase"
                                >
                                    {heading}
                                </th>
                            ),
                        )}
                    </tr>
                </thead>
                <tbody>
                    {cookies.map((cookie) => (
                        <tr
                            key={cookie.name}
                            className="grid grid-cols-[1.4fr_2.4fr_1.1fr_1.1fr] gap-4 border-b border-separator py-3.5 text-[15px] leading-5.25 last:border-b-0"
                        >
                            <td className="flex flex-col gap-1">
                                <span className="font-mono text-[13px] leading-5.25 break-all text-brand">
                                    {cookie.name}
                                </span>
                                <span className="text-[13px] leading-4.5 text-muted-foreground">
                                    {cookie.provider}
                                </span>
                            </td>
                            <td>{cookie.purpose}</td>
                            <td className="text-muted-foreground">
                                {cookie.duration}
                            </td>
                            <td className="text-muted-foreground">
                                {cookie.kind}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <ul className="flex flex-col gap-2 md:hidden">
                {cookies.map((cookie) => (
                    <li
                        key={cookie.name}
                        className="flex flex-col gap-2 rounded-[20px] bg-card p-4"
                    >
                        <span className="font-mono text-[13px] leading-4.5 break-all text-brand">
                            {cookie.name}
                        </span>
                        <span>{cookie.purpose}</span>
                        <dl className="grid grid-cols-2 gap-3 text-[13px] leading-4.5">
                            <div className="flex flex-col gap-0.5">
                                <dt className="text-muted-foreground">
                                    Durata
                                </dt>
                                <dd>{cookie.duration}</dd>
                            </div>
                            <div className="flex flex-col gap-0.5">
                                <dt className="text-muted-foreground">Tipo</dt>
                                <dd>{cookie.kind}</dd>
                            </div>
                            <div className="col-span-2 flex flex-col gap-0.5">
                                <dt className="text-muted-foreground">
                                    Fornitore
                                </dt>
                                <dd>{cookie.provider}</dd>
                            </div>
                        </dl>
                    </li>
                ))}
            </ul>
        </>
    );
}

/** "La tua scelta attuale" and the button that opens "Impostazioni cookie". */
function CurrentChoice() {
    const { cookieConsent } = usePage().props;

    return (
        <>
            <LegalParagraph>
                La tua scelta attuale:{' '}
                <strong>
                    {cookieConsent === null
                        ? 'non hai ancora scelto, quindi usiamo solo i cookie tecnici'
                        : cookieConsent.analytics
                          ? 'cookie tecnici e statistiche'
                          : 'solo cookie tecnici'}
                </strong>
                .
            </LegalParagraph>
            <button
                type="button"
                className={cn(
                    brandOutlineClassName,
                    'h-11 self-start px-5 text-[15px]',
                )}
                onClick={openCookieSettings}
            >
                Gestisci le preferenze
            </button>
        </>
    );
}

const [necessary, analytics] = cookieCategories;

const sections: LegalSection[] = [
    {
        id: 'cosa',
        title: 'Cosa sono i cookie',
        content: (
            <>
                <LegalParagraph>
                    I cookie sono piccoli file che il sito salva nel tuo browser
                    per ricordare informazioni tra una pagina e l’altra, per
                    esempio che hai già fatto l’accesso. Funzionano in modo
                    simile la memoria del browser (local storage e session
                    storage), la cache dell’app e gli script che leggono
                    informazioni dal tuo dispositivo: in questa pagina li trovi
                    tutti, e per comodità li chiamiamo insieme «cookie».
                </LegalParagraph>
                <LegalParagraph>
                    Questa policy spiega quali usa MioPersonal (miopersonal.it e
                    l’app installata), a cosa servono e come scegliere. Chi
                    tratta i dati e quali sono i tuoi diritti lo spieghiamo
                    nell’<Link href={privacy.url()}>Informativa privacy</Link>.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'necessari',
        title: 'Cookie tecnici, sempre attivi',
        content: (
            <>
                <LegalParagraph>{necessary.description}</LegalParagraph>
                <CookieTable cookies={cookiesOf('necessary')} />
            </>
        ),
    },
    {
        id: 'statistiche',
        title: 'Statistiche, solo con il tuo consenso',
        content: (
            <>
                <LegalParagraph>{analytics.description}</LegalParagraph>
                <CookieTable cookies={cookiesOf('analytics')} />
                <LegalNote>
                    Se non accetti, o finché non scegli, non impostiamo il
                    cookie mp_visitor e non carichiamo lo script di Cloudflare.
                    Senza cookie e in forma anonima contiamo comunque le
                    ricerche fatte e, per chi ha fatto l’accesso, le visite ai
                    profili, collegate a un codice cifrato e non al nome (vedi
                    l’Informativa privacy).
                </LegalNote>
            </>
        ),
    },
    {
        id: 'terze',
        title: 'Terze parti e marketing',
        content: (
            <>
                <LegalParagraph>
                    Oggi non usiamo cookie di profilazione, di marketing o di
                    social network, né pubblicità. L’unico strumento di terze
                    parti è Cloudflare Web Analytics, descritto sopra, che non
                    usa cookie e parte solo se accetti le statistiche. I
                    caratteri tipografici sono serviti direttamente dai nostri
                    server.
                </LegalParagraph>
                <LegalParagraph>
                    Se scegli «Continua con Google», o se da trainer colleghi
                    Google Calendar o un social, passi per un momento dal sito
                    di quel servizio, che usa i propri cookie secondo la sua
                    privacy policy. Il collegamento non aggiunge cookie sul
                    nostro sito.
                </LegalParagraph>
            </>
        ),
    },
    {
        id: 'consenso',
        title: 'Come funziona il consenso',
        content: (
            <LegalList
                items={[
                    'Alla prima visita un banner ti chiede cosa preferisci: «Accetta tutti», «Rifiuta tutti» o «Personalizza», per scegliere categoria per categoria. Rifiutare è facile quanto accettare.',
                    'Finché non scegli usiamo solo i cookie tecnici. Chiudere il banner senza scegliere non è possibile, ma puoi continuare a usare il sito mentre è aperto.',
                    'Ricordiamo la tua scelta per 6 mesi nel cookie mp_cookie_consent, poi te la chiediamo di nuovo. Te la chiediamo prima se questa policy cambia, per esempio se aggiungiamo un nuovo strumento.',
                    'Per poter dimostrare il consenso registriamo la scelta, la data, la versione della policy e un codice del browser (e il tuo account, se hai fatto l’accesso), senza il tuo indirizzo IP. Teniamo queste registrazioni 12 mesi.',
                    'Se ritiri il consenso alle statistiche cancelliamo il cookie mp_visitor e ricarichiamo la pagina per fermare lo script di Cloudflare.',
                ]}
            />
        ),
    },
    {
        id: 'gestire',
        title: 'Come cambiare la tua scelta',
        content: (
            <>
                <LegalParagraph>
                    Puoi cambiare la tua scelta in ogni momento da «Impostazioni
                    cookie», in fondo a ogni pagina, dalle Impostazioni del tuo
                    account («Privacy e dati») o da qui.
                </LegalParagraph>
                <CurrentChoice />
                <LegalParagraph>
                    Puoi anche vedere ed eliminare i cookie dalle impostazioni
                    del tuo browser (Chrome, Safari, Firefox, Edge). Se blocchi
                    i cookie tecnici, l’accesso all’account e le prenotazioni
                    potrebbero non funzionare.
                </LegalParagraph>
                <LegalParagraph>
                    Per domande su questa policy scrivici a{' '}
                    <a href={`mailto:${legalContactEmail}`}>
                        {legalContactEmail}
                    </a>
                    .
                </LegalParagraph>
            </>
        ),
    },
];

export default function Cookies() {
    return (
        <LegalPage
            pageName="Cookie policy"
            title="Cookie policy"
            intro="Quali cookie e strumenti usa MioPersonal, a cosa servono e come scegli tu quali attivare."
            updatedOn={legalUpdatedOn}
            sections={sections}
        />
    );
}
