import { Info, KeyRound, PanelLeft } from 'lucide-react';
import type { ComponentProps } from 'react';
import StepAccountFields, {
    TermsCard,
} from '@/components/onboarding/account-step';
import type { AccountStepCopy } from '@/components/onboarding/account-step';
import { Section } from '@/components/onboarding/dark-fields';
import { useInitials } from '@/hooks/use-initials';

/** The words of "Diventa trainer" (design "1 · Account"). */
export const trainerAccountCopy: AccountStepCopy = {
    whoTitle: 'Chi sei',
    terms: {
        before: 'Ho almeno 18 anni, accetto i ',
        terms: 'Termini per i trainer',
        middle: ' e ho letto l’',
        privacy: 'Informativa privacy',
    },
    usernameLater: true,
};

type StepAccountProps = {
    /** A logged-in client keeps the account; null for a guest, who creates one. */
    account: { name: string; email: string } | null;
    /** The account fields of a guest. */
    fields: Omit<ComponentProps<typeof StepAccountFields>, 'copy'>;
};

/** What changes when a client becomes a trainer. */
const changes = [
    {
        icon: KeyRound,
        title: 'Stesse credenziali',
        text: 'Accedi con la stessa email e la stessa password.',
    },
    {
        icon: PanelLeft,
        title: 'La tua area trainer',
        text: 'Richieste, calendario, clienti e prezzi in un unico posto.',
    },
    {
        icon: Info,
        title: 'Niente più area cliente',
        text: 'Le pagine da cliente non saranno più disponibili.',
    },
];

/**
 * Step 1: a guest creates the account (the same fields of the gym
 * sign-up); a logged-in client keeps theirs and only accepts the terms.
 */
export default function StepAccount({ account, fields }: StepAccountProps) {
    if (!account) {
        return <StepAccountFields {...fields} copy={trainerAccountCopy} />;
    }

    return (
        <div className="flex flex-col gap-8">
            <Section
                title="Il tuo account"
                description="Il tuo account diventa un account trainer, senza crearne uno nuovo."
            >
                <CurrentAccount {...account} />
                <ul className="flex flex-col gap-2">
                    {changes.map((item) => (
                        <li
                            key={item.title}
                            className="flex items-center gap-3.5 rounded-2xl bg-card py-3.5 pr-4 pl-3.5"
                        >
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/12 text-brand">
                                <item.icon
                                    aria-hidden="true"
                                    className="size-4.5"
                                />
                            </span>
                            <span className="flex min-w-0 flex-col gap-0.5">
                                <span className="text-[15px] leading-5 font-semibold">
                                    {item.title}
                                </span>
                                <span className="text-[13px] leading-4.5 text-muted-foreground">
                                    {item.text}
                                </span>
                            </span>
                        </li>
                    ))}
                </ul>
            </Section>
            <TermsCard
                label={trainerAccountCopy.terms}
                accepted={fields.acceptedTerms}
                onChange={fields.onTermsChange}
                error={fields.errors.terms}
            />
        </div>
    );
}

/**
 * A client's account: the same one becomes a trainer's. The initials, the
 * name and the email, and a turquoise "Diventa trainer" (no arrows).
 */
function CurrentAccount({ name, email }: { name: string; email: string }) {
    const getInitials = useInitials();

    return (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-2xl bg-card p-4">
            <span
                aria-hidden="true"
                className="flex size-13 shrink-0 items-center justify-center rounded-full bg-[#1c1e21] text-[18px] font-bold text-foreground"
            >
                {getInitials(name)}
            </span>
            <span className="flex min-w-0 flex-[1_1_180px] flex-col gap-0.5">
                <span className="truncate text-[17px] leading-5.5 font-semibold">
                    {name}
                </span>
                <span className="truncate text-[13px] leading-4.5 text-muted-foreground">
                    {email}
                </span>
            </span>
            <span className="inline-flex h-8 shrink-0 items-center rounded-full bg-brand/12 px-3 text-[13px] font-semibold text-brand">
                Diventa trainer
            </span>
        </div>
    );
}
