/**
 * Every cookie, browser storage and script that saves or reads something on
 * the device, as the cookie banner, "Impostazioni cookie" and the cookie
 * policy show them. Names and durations come from config/session.php,
 * Laravel's remember-me cookie, sidebar.tsx, CookieConsent, Stats::VISITOR_COOKIE,
 * saved-draft.ts, the pwa/ components, stale-build.ts and public/sw.js:
 * update this list when one of them changes (and raise
 * CookieConsent::POLICY_VERSION if a category or an optional tool is added).
 */

export type CookieCategory = 'necessary' | 'analytics';

export type CookieEntry = {
    name: string;
    /** Who sets it or receives the data. */
    provider: string;
    purpose: string;
    duration: string;
    /** "Cookie", "Memoria del browser", "Script senza cookie"… */
    kind: string;
    category: CookieCategory;
};

export const cookieCategories: {
    id: CookieCategory;
    title: string;
    description: string;
    /** The technical ones can't be refused. */
    required: boolean;
}[] = [
    {
        id: 'necessary',
        title: 'Strettamente necessari',
        description:
            'Servono a far funzionare il sito: accesso all’account, sicurezza dei moduli, la tua scelta sui cookie. Non richiedono consenso e non si possono disattivare.',
        required: true,
    },
    {
        id: 'analytics',
        title: 'Statistiche',
        description:
            'Ci dicono, in forma aggregata, quante visite riceve il sito e quante persone diverse aprono il profilo di un trainer. Non servono a profilarti né a mostrarti pubblicità. Li attiviamo solo se accetti.',
        required: false,
    },
];

export const cookieCatalog: CookieEntry[] = [
    {
        name: 'miopersonal-session',
        provider: 'MioPersonal',
        purpose: 'Mantiene la sessione e l’accesso al tuo account',
        duration: '2 ore dall’ultima attività',
        kind: 'Cookie',
        category: 'necessary',
    },
    {
        name: 'XSRF-TOKEN',
        provider: 'MioPersonal',
        purpose: 'Protegge i moduli da invii fraudolenti',
        duration: '2 ore dall’ultima attività',
        kind: 'Cookie',
        category: 'necessary',
    },
    {
        name: 'remember_web_…',
        provider: 'MioPersonal',
        purpose:
            'Ti mantiene collegato se scegli «Ricordami» o accedi con Google',
        duration: 'Fino a 400 giorni',
        kind: 'Cookie',
        category: 'necessary',
    },
    {
        name: 'sidebar_state',
        provider: 'MioPersonal',
        purpose: 'Ricorda se la barra laterale è aperta o chiusa',
        duration: '7 giorni',
        kind: 'Cookie',
        category: 'necessary',
    },
    {
        name: 'mp_cookie_consent',
        provider: 'MioPersonal',
        purpose: 'Ricorda le tue scelte sui cookie',
        duration: '6 mesi',
        kind: 'Cookie',
        category: 'necessary',
    },
    {
        name: 'miopersonal:trainer-draft:…',
        provider: 'MioPersonal',
        purpose:
            'Salva nel tuo browser la bozza della registrazione trainer, mai sui nostri server',
        duration: 'Finché invii il profilo o ricominci',
        kind: 'Memoria del browser',
        category: 'necessary',
    },
    {
        name: 'pwa-prompt:until, pwa-card:…',
        provider: 'MioPersonal',
        purpose:
            'Ricordano se hai già visto i suggerimenti per installare l’app e attivare le notifiche, per non riproporli subito',
        duration: 'Finché non svuoti i dati del browser',
        kind: 'Memoria del browser',
        category: 'necessary',
    },
    {
        name: 'stale-build-reload',
        provider: 'MioPersonal',
        purpose:
            'Dopo un aggiornamento del sito, evita che la pagina si ricarichi più volte di seguito',
        duration: 'Fino alla chiusura della scheda',
        kind: 'Memoria della scheda',
        category: 'necessary',
    },
    {
        name: 'offline-v…',
        provider: 'MioPersonal',
        purpose:
            'La pagina «Sei offline» dell’app, salvata nel browser per mostrarla senza connessione',
        duration: 'Finché non svuoti i dati del browser',
        kind: 'Cache dell’app',
        category: 'necessary',
    },
    {
        name: 'mp_visitor',
        provider: 'MioPersonal',
        purpose:
            'Conta una sola volta chi apre il profilo di un trainer, anche se lo riapre. Sui nostri server ne salviamo solo un codice cifrato, per giorno: non ti profila e non lo condividiamo con nessuno',
        duration: '1 anno',
        kind: 'Cookie',
        category: 'analytics',
    },
    {
        name: 'Cloudflare Web Analytics',
        provider: 'Cloudflare, Inc.',
        purpose:
            'Conta le visite e le pagine viste. Non salva nulla nel browser e non ti riconosce da una visita all’altra: riceve i dati tecnici della visita (pagina, sito di provenienza, tipo di browser e dispositivo, tempi di caricamento) e a noi mostra solo i totali',
        duration: 'Nessun dato salvato nel browser',
        kind: 'Script senza cookie',
        category: 'analytics',
    },
];

export const cookiesOf = (category: CookieCategory) =>
    cookieCatalog.filter((cookie) => cookie.category === category);
