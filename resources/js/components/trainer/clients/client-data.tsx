import { router } from '@inertiajs/react';
import { Check, Copy, Mail, MessageCircle, Phone, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import TrainerClientRecordsController from '@/actions/App/Http/Controllers/TrainerClientRecordsController';
import ClientAbout from '@/components/trainer/area/client-about';
import {
    brandFilledButtonClassName,
    fieldLabelClassName,
    greyPillButtonClassName,
    greyRowClassName,
    linkButtonClassName,
    noteClassName,
    sectionTitleClassName,
    smallButtonClassName,
    textFieldClassName,
} from '@/components/trainer/ui/styles';
import { useClipboard } from '@/hooks/use-clipboard';
import { cn } from '@/lib/utils';
import { whatsAppUrl } from '@/lib/whatsapp';
import type { TrainerClient } from '@/types';

type Errors = Partial<Record<string, string>>;

const OPTIONS = { preserveScroll: true, preserveState: true } as const;

/**
 * "Dati" in the card of a client, drawn like "Disponibilità": the contacts
 * (to edit, with the personal link, for who has no account yet), the goal
 * the trainer works towards, what the client wrote about themselves and,
 * for who never signed up, "Rimuovi dalla lista".
 */
export default function ClientData({ client }: { client: TrainerClient }) {
    return (
        <div className="flex flex-col gap-9">
            <Contacts client={client} />
            <Goal client={client} />
            {client.about && (
                <Section title="Sul cliente">
                    <ClientAbout about={client.about} withoutTitle />
                </Section>
            )}
            {!client.registered && <RemoveClient client={client} />}
        </div>
    );
}

function Section({
    title,
    note,
    action,
    children,
}: {
    title: string;
    note?: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    const titleId = useId();

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h3 id={titleId} className={sectionTitleClassName}>
                        {title}
                    </h3>
                    {note && <p className={noteClassName}>{note}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

function Field({
    id,
    label,
    error,
    className,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={cn('flex min-w-0 flex-col gap-2', className)}>
            <label htmlFor={id} className={fieldLabelClassName}>
                {label}
            </label>
            {children}
            {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
    );
}

/** Phone and email, each with its button; editable for who has no account. */
function Contacts({ client }: { client: TrainerClient }) {
    const [editing, setEditing] = useState(false);
    const { phone, email } = client.contacts;
    const name = client.name;

    return (
        <Section
            title="Contatti"
            note={
                client.registered
                    ? undefined
                    : 'Non è ancora iscritto: solo tu vedi e modifichi questi dati.'
            }
            action={
                !client.registered &&
                !editing && (
                    <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className={cn(linkButtonClassName, 'shrink-0')}
                    >
                        Modifica
                    </button>
                )
            }
        >
            {editing ? (
                <ContactsForm
                    client={client}
                    onClose={() => setEditing(false)}
                />
            ) : (
                <>
                    {!phone && !email && (
                        <p className={noteClassName}>
                            Nessun contatto.
                            {client.registered
                                ? ''
                                : ' Aggiungilo con «Modifica» o mandagli il link personale.'}
                        </p>
                    )}
                    {(phone || email) && (
                        <ul className="flex flex-col gap-2">
                            {phone && (
                                <ContactRow
                                    icon={Phone}
                                    label="Telefono"
                                    value={phone}
                                    actions={[
                                        {
                                            label: 'Chiama',
                                            aria: `Chiama ${name}`,
                                            href: `tel:${phone.replace(/\s/g, '')}`,
                                        },
                                        {
                                            label: 'WhatsApp',
                                            aria: `Scrivi a ${name} su WhatsApp`,
                                            href: whatsAppUrl(phone),
                                            external: true,
                                        },
                                    ]}
                                />
                            )}
                            {email && (
                                <ContactRow
                                    icon={Mail}
                                    label="Email"
                                    value={email}
                                    actions={[
                                        {
                                            label: 'Scrivi',
                                            aria: `Scrivi una email a ${name}`,
                                            href: `mailto:${email}`,
                                        },
                                    ]}
                                />
                            )}
                        </ul>
                    )}
                </>
            )}
            {client.inviteLink && <PersonalLink client={client} />}
        </Section>
    );
}

function ContactRow({
    icon: Icon,
    label,
    value,
    actions,
}: {
    icon: LucideIcon;
    label: string;
    value: string;
    actions: {
        label: string;
        aria: string;
        href: string;
        external?: boolean;
    }[];
}) {
    return (
        <li
            className={cn(
                greyRowClassName,
                'flex items-center gap-3 py-3 pr-3 pl-4',
            )}
        >
            <Icon
                aria-hidden="true"
                className="size-4.5 shrink-0 text-muted-foreground"
            />
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[13px] text-muted-foreground">
                    {label}
                </span>
                <span className="truncate text-[15px] font-semibold tabular-nums">
                    {value}
                </span>
            </span>
            {actions.map((action) => (
                <a
                    key={action.label}
                    href={action.href}
                    aria-label={action.aria}
                    target={action.external ? '_blank' : undefined}
                    rel={action.external ? 'noopener noreferrer' : undefined}
                    className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                >
                    {action.label}
                </a>
            ))}
        </li>
    );
}

/** Name, email and phone of who has no account yet. */
function ContactsForm({
    client,
    onClose,
}: {
    client: TrainerClient;
    onClose: () => void;
}) {
    const id = useId();
    const [name, setName] = useState(client.name);
    const [email, setEmail] = useState(client.contacts.email);
    const [phone, setPhone] = useState(client.contacts.phone ?? '');
    const [errors, setErrors] = useState<Errors>({});
    const [processing, setProcessing] = useState(false);

    const save = () =>
        router.patch(
            TrainerClientRecordsController.update.url(client.recordId),
            { name, email, phone },
            {
                ...OPTIONS,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => {
                    setErrors({});
                    onClose();
                },
                onError: setErrors,
            },
        );

    return (
        <div className="flex flex-col gap-3.5">
            <Field id={`${id}-name`} label="Nome" error={errors.name}>
                <input
                    id={`${id}-name`}
                    value={name}
                    maxLength={100}
                    onChange={(event) => setName(event.target.value)}
                    aria-invalid={!!errors.name}
                    className={cn(textFieldClassName, 'h-12.5')}
                />
            </Field>
            <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-2.5">
                <Field id={`${id}-email`} label="Email" error={errors.email}>
                    <input
                        id={`${id}-email`}
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        aria-invalid={!!errors.email}
                        className={cn(textFieldClassName, 'h-12.5')}
                    />
                </Field>
                <Field id={`${id}-phone`} label="Telefono" error={errors.phone}>
                    <input
                        id={`${id}-phone`}
                        type="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        aria-invalid={!!errors.phone}
                        className={cn(textFieldClassName, 'h-12.5')}
                    />
                </Field>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    className={greyPillButtonClassName}
                >
                    Annulla
                </button>
                <button
                    type="button"
                    disabled={processing || name.trim() === ''}
                    onClick={save}
                    className={brandFilledButtonClassName}
                >
                    Salva
                </button>
            </div>
        </div>
    );
}

/** The link that brings this person in, linked to the notes already written. */
function PersonalLink({ client }: { client: TrainerClient }) {
    const [copied, copy] = useClipboard();
    const link = client.inviteLink ?? '';
    const firstName = client.name.split(' ')[0];
    const message = `Ciao ${firstName}! Da ora puoi prenotare le nostre sedute qui, vedi subito gli orari liberi: ${link}`;

    return (
        <div
            className={cn(
                greyRowClassName,
                'flex flex-col gap-3 py-3.5 pr-3 pl-4',
            )}
        >
            <span className="flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold">
                    Il suo link personale
                </span>
                <span className={noteClassName}>
                    Quando si iscrive da qui ritrova la sua scheda e le tue
                    note.
                </span>
            </span>
            <span className="flex flex-wrap gap-2">
                <a
                    href={whatsAppUrl(client.contacts.phone ?? '', message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                >
                    <MessageCircle aria-hidden="true" className="size-4" />
                    Invia su WhatsApp
                </a>
                <button
                    type="button"
                    onClick={async () => {
                        if (await copy(link)) {
                            toast.success('Link copiato');
                        }
                    }}
                    className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                >
                    {copied === link ? (
                        <Check aria-hidden="true" className="size-4" />
                    ) : (
                        <Copy aria-hidden="true" className="size-4" />
                    )}
                    {copied === link ? 'Copiato' : 'Copia link'}
                </button>
            </span>
        </div>
    );
}

/** The goal the trainer works towards; what the client wrote, under it. */
function Goal({ client }: { client: TrainerClient }) {
    const id = useId();
    const [goal, setGoal] = useState(client.goal ?? '');
    const [error, setError] = useState<string | undefined>();
    const [processing, setProcessing] = useState(false);
    const dirty = goal !== (client.goal ?? '');
    const theirs = client.about?.goal;

    const save = () =>
        router.patch(
            TrainerClientRecordsController.update.url(client.recordId),
            { goal },
            {
                ...OPTIONS,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => setError(undefined),
                onError: (errors) => setError(errors.goal),
            },
        );

    return (
        <Section
            title="Obiettivo"
            note={
                theirs
                    ? `${client.name.split(' ')[0]} ha scritto: «${theirs}». Il tuo lo vedi solo tu.`
                    : 'Solo tu lo vedi.'
            }
        >
            <label htmlFor={id} className="sr-only">
                Obiettivo
            </label>
            <input
                id={id}
                value={goal}
                maxLength={200}
                placeholder="Es. Prepararsi alla mezza maratona di aprile"
                onChange={(event) => setGoal(event.target.value)}
                aria-invalid={!!error}
                className={cn(textFieldClassName, 'h-12.5')}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            {dirty && (
                <div className="flex flex-wrap justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setGoal(client.goal ?? '')}
                        className={greyPillButtonClassName}
                    >
                        Annulla
                    </button>
                    <button
                        type="button"
                        disabled={processing}
                        onClick={save}
                        className={brandFilledButtonClassName}
                    >
                        Salva obiettivo
                    </button>
                </div>
            )}
        </Section>
    );
}

/** Only who never signed up: an account in the list has sessions and stays. */
function RemoveClient({ client }: { client: TrainerClient }) {
    const [confirming, setConfirming] = useState(false);

    if (!confirming) {
        return (
            <button
                type="button"
                onClick={() => setConfirming(true)}
                className={cn(
                    greyPillButtonClassName,
                    'text-muted-foreground hover:text-destructive',
                )}
            >
                <Trash2 aria-hidden="true" className="size-4" />
                Rimuovi dalla lista
            </button>
        );
    }

    return (
        <div
            role="alertdialog"
            aria-label="Rimuovere il cliente?"
            className={cn(
                greyRowClassName,
                'flex flex-col gap-3 py-3.5 pr-3 pl-4',
            )}
        >
            <span className="text-[15px] font-semibold">
                Rimuovere {client.name}? Note e incassi vanno persi.
            </span>
            <span className="flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                >
                    Annulla
                </button>
                <button
                    type="button"
                    onClick={() =>
                        router.delete(
                            TrainerClientRecordsController.destroy.url(
                                client.recordId,
                            ),
                            { preserveScroll: true },
                        )
                    }
                    className={cn(
                        smallButtonClassName,
                        'bg-[#1c1e21] text-destructive',
                    )}
                >
                    Rimuovi
                </button>
            </span>
        </div>
    );
}
