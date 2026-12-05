import { Head, Link, usePage } from '@inertiajs/react';
import {
    BadgeCheck,
    CalendarDays,
    CalendarSync,
    Link2,
    MapPin,
    MessageCircle,
    Package,
    ShieldCheck,
    Smartphone,
    Star,
    Users,
    Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
    IconBadge,
    PageBreadcrumb,
    brandFilledClassName,
    brandOutlineClassName,
    darkCardClassName,
    pageColumnClassName,
    pageTitleClassName,
    sectionTitleClassName,
} from '@/components/mp/page-bits';
import FaqList from '@/components/seo/faq-list';
import type { FaqItem } from '@/components/seo/faq-list';
import { cn } from '@/lib/utils';
import { howItWorks } from '@/routes';
import {
    register as trainerRegister,
    today as trainerToday,
} from '@/routes/trainer';

type ForTrainersProps = {
    /** "Un profilo verificato per farti trovare…" (App\Support\ForTrainers). */
    summary: string;
    /** The same answers as the FAQPage JSON-LD. */
    faq: FaqItem[];
};

type Point = { title: string; text: string; icon: LucideIcon };

/** What brings new clients: only what the site really does. */
const findPoints: Point[] = [
    {
        title: 'Profilo verificato',
        text: 'Discipline, servizi e prezzi, luoghi in cui alleni, attestati e recensioni. Il team controlla il profilo prima di pubblicarlo.',
        icon: BadgeCheck,
    },
    {
        title: 'Nella ricerca della tua zona',
        text: 'Compari nelle ricerche per città, provincia e disciplina, a domicilio o online. Nessuno paga per comparire più in alto.',
        icon: MapPin,
    },
    {
        title: 'Recensioni vere',
        text: 'Ti recensisce solo chi ha fatto con te una seduta confermata, e puoi rispondere pubblicamente.',
        icon: Star,
    },
    {
        title: 'Un link da condividere',
        text: 'Il tuo profilo per Instagram e WhatsApp, e un link personale per invitare i clienti che hai già.',
        icon: Link2,
    },
];

/** The daily work, from the trainer area. */
const workPoints: Point[] = [
    {
        title: 'Prenotazioni online',
        text: 'Il cliente sceglie servizio e orario libero; tu confermi la richiesta o attivi la conferma automatica.',
        icon: Zap,
    },
    {
        title: 'Calendario e disponibilità',
        text: 'Orari di lavoro, giorni speciali, sedute fisse ogni settimana e sedute aggiunte a mano.',
        icon: CalendarDays,
    },
    {
        title: 'Google Calendar',
        text: 'Le sedute compaiono sul tuo Google Calendar, e puoi bloccare gli orari già occupati lì.',
        icon: CalendarSync,
    },
    {
        title: 'Clienti',
        text: 'Una scheda per ogni cliente, con note private, obiettivo, sedute e pagamenti annotati.',
        icon: Users,
    },
    {
        title: 'Pacchetti di sedute',
        text: 'Segna i pacchetti venduti: ogni seduta li scala, e il cliente prenota dal suo pacchetto.',
        icon: Package,
    },
    {
        title: 'Messaggi e notifiche',
        text: 'Chat con i clienti e notifiche sul telefono per richieste, cambi di orario e annullamenti.',
        icon: MessageCircle,
    },
    {
        title: 'Regole tue',
        text: 'Scegli fino a quando si annulla gratis e se accettare nuovi clienti o solo quelli che hai già.',
        icon: ShieldCheck,
    },
    {
        title: 'Sempre con te',
        text: 'MioPersonal si installa sul telefono dalla schermata Home, come un’app.',
        icon: Smartphone,
    },
];

const steps = [
    {
        title: 'Crea il profilo',
        text: 'Discipline, servizi e prezzi, luoghi e orari in cui alleni.',
    },
    {
        title: 'Verifica del team',
        text: 'Controlliamo il profilo e gli attestati caricati prima di pubblicarlo.',
    },
    {
        title: 'Ricevi le richieste',
        text: 'I clienti ti trovano nella ricerca e prenotano negli orari liberi.',
    },
];

function PointGrid({
    id,
    title,
    points,
}: {
    id: string;
    title: string;
    points: Point[];
}) {
    return (
        <section aria-labelledby={id} className="flex flex-col gap-3 md:gap-5">
            <h2 id={id} className={sectionTitleClassName}>
                {title}
            </h2>
            <ul className="grid gap-2 md:grid-cols-[repeat(auto-fit,minmax(260px,1fr))] md:gap-4">
                {points.map((point) => (
                    <li
                        key={point.title}
                        className={cn(
                            darkCardClassName,
                            'flex h-full flex-col gap-2.5 border border-separator p-4 md:gap-3 md:p-6',
                        )}
                    >
                        <IconBadge icon={point.icon} />
                        <h3 className="text-[15px] font-semibold md:text-xl md:leading-6.25 md:tracking-[-0.45px]">
                            {point.title}
                        </h3>
                        <p className="text-[13px] leading-4.5 text-muted-foreground md:text-[15px] md:leading-5.25">
                            {point.text}
                        </p>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/**
 * "Per i personal trainer": what MioPersonal does for a trainer, then the
 * sign-up. A trainer already signed up finds the way to their area.
 */
export default function ForTrainers({ summary, faq }: ForTrainersProps) {
    const { auth } = usePage().props;
    const isTrainer = auth?.user?.role === 'trainer';

    const cta = isTrainer ? (
        <Link href={trainerToday()} className={brandFilledClassName}>
            Vai alla tua area trainer
        </Link>
    ) : (
        <Link href={trainerRegister()} className={brandFilledClassName}>
            Crea il tuo profilo
        </Link>
    );

    return (
        <div
            className={cn(
                pageColumnClassName,
                'gap-10 pb-12 md:gap-16 md:pb-24',
            )}
        >
            <Head title="App e gestionale per personal trainer" />

            <header className="flex flex-col gap-3 pt-2 md:gap-4 md:pt-6">
                <PageBreadcrumb current="Per i personal trainer" />
                <h1 className={pageTitleClassName}>
                    App e gestionale per personal trainer
                </h1>
                <p className="text-[17px] leading-6 text-muted-foreground md:max-w-170 md:text-xl md:leading-7.5">
                    {summary}
                </p>
                <div className="mt-2 flex flex-col gap-2 md:flex-row md:flex-wrap md:gap-3">
                    {cta}
                    <Link
                        href={howItWorks()}
                        className={cn(brandOutlineClassName, 'max-md:h-11')}
                    >
                        Come funziona MioPersonal
                    </Link>
                </div>
            </header>

            <PointGrid
                id="find-title"
                title="Fatti trovare da nuovi clienti"
                points={findPoints}
            />

            <PointGrid
                id="work-title"
                title="Gestisci la tua attività"
                points={workPoints}
            />

            <section
                aria-labelledby="steps-title"
                className="flex flex-col gap-3 md:gap-5"
            >
                <h2 id="steps-title" className={sectionTitleClassName}>
                    Come iniziare
                </h2>
                <ol className="grid gap-2 md:grid-cols-3 md:gap-4">
                    {steps.map((step, index) => (
                        <li
                            key={step.title}
                            className={cn(
                                darkCardClassName,
                                'flex gap-3.5 border border-separator p-4 md:flex-col md:gap-3 md:p-6',
                            )}
                        >
                            <span
                                aria-hidden="true"
                                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-[15px] font-bold text-black md:size-11 md:text-[17px]"
                            >
                                {index + 1}
                            </span>
                            <span className="flex flex-col gap-1">
                                <h3 className="text-[15px] font-semibold md:text-xl md:leading-6.25">
                                    {step.title}
                                </h3>
                                <p className="text-[13px] leading-4.5 text-muted-foreground md:text-[15px] md:leading-5.25">
                                    {step.text}
                                </p>
                            </span>
                        </li>
                    ))}
                </ol>
                {!isTrainer && <div className="mt-2">{cta}</div>}
            </section>

            <FaqList items={faq} />
        </div>
    );
}
