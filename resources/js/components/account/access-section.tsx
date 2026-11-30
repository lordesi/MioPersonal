import { Form, router } from '@inertiajs/react';
import { Check, LockKeyhole, Mail, MailQuestion } from 'lucide-react';
import { useState } from 'react';
import AccountSettingsController from '@/actions/App/Http/Controllers/AccountSettingsController';
import GoogleAuthController from '@/actions/App/Http/Controllers/Auth/GoogleAuthController';
import { SettingInfoRow } from '@/components/account/setting-switch';
import SettingsSection from '@/components/account/settings-section';
import FormField from '@/components/auth/form-field';
import PasswordField from '@/components/auth/password-field';
import {
    missingPasswordRequirements,
    PASSWORD_PATTERN,
    PASSWORD_PATTERN_MESSAGE,
    PASSWORD_REQUIREMENTS_COUNT,
} from '@/components/auth/password-requirements';
import {
    AreaBadge,
    AreaRowGroup,
    areaButtonClassName,
} from '@/components/mp/area-bits';
import { Input } from '@/components/ui/input';
import { formatDayMonthYear } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AccountSettings } from '@/types';

type AccessSectionProps = Pick<
    AccountSettings,
    'email' | 'pendingEmail' | 'hasPassword' | 'passwordChangedAt' | 'providers'
> & {
    /** Only a part, on a page of its own: the email, or password and Google. */
    part?: 'email' | 'password';
};

/** The fields of the forms of this page. */
const fieldClassName = 'h-12 rounded-xl text-[17px] md:text-[15px]';

/** Email ("Cambia email"), password and sign-in with Google. */
export default function AccessSection({
    email,
    pendingEmail,
    hasPassword,
    passwordChangedAt,
    providers,
    part,
}: AccessSectionProps) {
    const google = providers.find((provider) => provider.name === 'Google');

    return (
        <SettingsSection
            id="accesso"
            title="Accesso e sicurezza"
            icon={LockKeyhole}
        >
            {part !== 'password' && (
                <EmailRows
                    email={email}
                    pendingEmail={pendingEmail}
                    hasPassword={hasPassword}
                />
            )}
            {part !== 'email' && (
                <PasswordForm
                    hasPassword={hasPassword}
                    changedAt={passwordChangedAt}
                />
            )}
            {part !== 'email' &&
                google &&
                (google.available || google.connected) && (
                    <AreaRowGroup title="Accesso con altri account">
                        <GoogleRow
                            connected={google.connected}
                            available={google.available}
                            hasPassword={hasPassword}
                        />
                    </AreaRowGroup>
                )}
        </SettingsSection>
    );
}

/**
 * The email in use and "Cambia email": the new address gets a link and
 * replaces the current one only when it is opened (AccountSettingsController).
 */
function EmailRows({
    email,
    pendingEmail,
    hasPassword,
}: {
    email: string;
    pendingEmail: string | null;
    hasPassword: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);

    const cancel = () =>
        router.delete(AccountSettingsController.cancelEmailChange.url(), {
            preserveScroll: true,
            onStart: () => setCancelling(true),
            onFinish: () => setCancelling(false),
        });

    return (
        <div className="flex flex-col">
            <SettingInfoRow
                icon={Mail}
                label="Email attuale"
                value={email}
                action={
                    <AreaBadge tone="success">
                        <Check
                            aria-hidden="true"
                            strokeWidth={3}
                            className="size-3"
                        />
                        Verificata
                    </AreaBadge>
                }
            />

            {pendingEmail && !open && (
                <SettingInfoRow
                    icon={MailQuestion}
                    label="In attesa di conferma"
                    value={pendingEmail}
                    note="Apri il link che ti abbiamo mandato. Fino ad allora resta quella attuale."
                    action={
                        <button
                            type="button"
                            disabled={cancelling}
                            onClick={cancel}
                            className={areaButtonClassName('outline', 'sm')}
                        >
                            Annulla
                        </button>
                    }
                />
            )}

            {open ? (
                <Form
                    {...AccountSettingsController.requestEmailChange.form()}
                    options={{ preserveScroll: true }}
                    resetOnSuccess
                    onSuccess={() => setOpen(false)}
                    className="flex flex-col gap-4.5 pt-5"
                >
                    {({ errors, processing }) => (
                        <>
                            <FormField label="Nuova email" error={errors.email}>
                                {({ id, describedBy }) => (
                                    <Input
                                        id={id}
                                        name="email"
                                        type="email"
                                        required
                                        autoFocus
                                        autoComplete="email"
                                        aria-describedby={describedBy}
                                        aria-invalid={!!errors.email}
                                        className={fieldClassName}
                                    />
                                )}
                            </FormField>
                            {hasPassword && (
                                <FormField
                                    label="Password attuale"
                                    error={errors.current_password}
                                >
                                    {({ id, describedBy }) => (
                                        <PasswordField
                                            id={id}
                                            name="current_password"
                                            required
                                            autoComplete="current-password"
                                            aria-describedby={describedBy}
                                            aria-invalid={
                                                !!errors.current_password
                                            }
                                            className={fieldClassName}
                                        />
                                    )}
                                </FormField>
                            )}
                            <p className="text-[15px] leading-5 text-muted-foreground">
                                Ti mandiamo un link alla nuova email: cambia
                                quando lo apri.
                            </p>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className={areaButtonClassName(
                                        'ghost',
                                        'md',
                                    )}
                                >
                                    Annulla
                                </button>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className={areaButtonClassName(
                                        'primary',
                                        'md',
                                    )}
                                >
                                    Invia il link
                                </button>
                            </div>
                        </>
                    )}
                </Form>
            ) : (
                <div className="flex justify-end pt-5">
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className={areaButtonClassName('outline', 'md')}
                    >
                        {pendingEmail ? 'Usa un’altra email' : 'Cambia email'}
                    </button>
                </div>
            )}
        </div>
    );
}

/**
 * The current password is always asked. Who signed up with Google has none:
 * they set the first one without it.
 */
function PasswordForm({
    hasPassword,
    changedAt,
}: {
    hasPassword: boolean;
    changedAt: string | null;
}) {
    const [open, setOpen] = useState(false);
    const [saved, setSaved] = useState(false);
    const [current, setCurrent] = useState('');
    const [password, setPassword] = useState('');

    const missing = missingPasswordRequirements(password);
    const met = PASSWORD_REQUIREMENTS_COUNT - missing.length;
    const valid = missing.length === 0 && (!hasPassword || current !== '');
    const strength =
        password === ''
            ? 'Almeno 8 caratteri, con una maiuscola, una minuscola e un numero.'
            : missing.length > 0
              ? `Manca: ${missing.map((label) => label.toLowerCase()).join(', ')}.`
              : 'Ottima.';

    const close = () => {
        setOpen(false);
        setCurrent('');
        setPassword('');
    };

    const note = saved ? (
        <span role="status">Aggiornata adesso</span>
    ) : (
        changedAt && (
            <span className="tabular-nums">
                Cambiata il {formatDayMonthYear(changedAt)}
            </span>
        )
    );

    return (
        <SettingInfoRow
            icon={LockKeyhole}
            label="Password"
            value={
                hasPassword ? (
                    <span className="tracking-[0.1em]">••••••••••</span>
                ) : (
                    'Non ancora impostata'
                )
            }
            note={note}
            action={
                !open && (
                    <button
                        type="button"
                        className={areaButtonClassName('outline', 'sm')}
                        onClick={() => {
                            setOpen(true);
                            setSaved(false);
                        }}
                    >
                        {hasPassword ? 'Cambia' : 'Imposta'}
                    </button>
                )
            }
        >
            {open && (
                <Form
                    {...AccountSettingsController.updatePassword.form()}
                    options={{ preserveScroll: true }}
                    resetOnSuccess
                    onSuccess={() => {
                        close();
                        setSaved(true);
                    }}
                    className="flex flex-col gap-4.5 pt-2 pb-3"
                >
                    {({ errors, processing }) => (
                        <>
                            {hasPassword && (
                                <FormField
                                    label="Password attuale"
                                    error={errors.current_password}
                                >
                                    {({ id, describedBy }) => (
                                        <PasswordField
                                            id={id}
                                            name="current_password"
                                            required
                                            autoFocus
                                            autoComplete="current-password"
                                            aria-describedby={describedBy}
                                            aria-invalid={
                                                !!errors.current_password
                                            }
                                            onChange={(event) =>
                                                setCurrent(event.target.value)
                                            }
                                            className={fieldClassName}
                                        />
                                    )}
                                </FormField>
                            )}
                            <FormField
                                label="Nuova password"
                                error={errors.password}
                            >
                                {({ id, describedBy }) => (
                                    <PasswordField
                                        id={id}
                                        name="password"
                                        required
                                        autoFocus={!hasPassword}
                                        pattern={PASSWORD_PATTERN}
                                        data-pattern-message={
                                            PASSWORD_PATTERN_MESSAGE
                                        }
                                        autoComplete="new-password"
                                        aria-describedby={describedBy}
                                        aria-invalid={!!errors.password}
                                        onChange={(event) =>
                                            setPassword(event.target.value)
                                        }
                                        className={fieldClassName}
                                    />
                                )}
                            </FormField>
                            <div className="flex flex-col gap-2">
                                {/* One segment for each criterion met. */}
                                <div
                                    aria-hidden="true"
                                    className="grid grid-cols-4 gap-1"
                                >
                                    {Array.from(
                                        { length: PASSWORD_REQUIREMENTS_COUNT },
                                        (_, index) => (
                                            <span
                                                key={index}
                                                className={cn(
                                                    'h-1 rounded-full',
                                                    index < met
                                                        ? 'bg-brand'
                                                        : 'bg-border',
                                                )}
                                            />
                                        ),
                                    )}
                                </div>
                                <span
                                    role="status"
                                    className="text-[13px] leading-4.5 text-muted-foreground"
                                >
                                    {strength}
                                </span>
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={close}
                                    className={areaButtonClassName(
                                        'ghost',
                                        'md',
                                    )}
                                >
                                    Annulla
                                </button>
                                <button
                                    type="submit"
                                    disabled={!valid || processing}
                                    className={areaButtonClassName(
                                        'primary',
                                        'md',
                                    )}
                                >
                                    Salva password
                                </button>
                            </div>
                        </>
                    )}
                </Form>
            )}
        </SettingInfoRow>
    );
}

/**
 * "Collega" goes to Google and comes back here; "Scollega" needs a password,
 * otherwise there would be no way left to log in.
 */
function GoogleRow({
    connected,
    available,
    hasPassword,
}: {
    connected: boolean;
    available: boolean;
    hasPassword: boolean;
}) {
    const [processing, setProcessing] = useState(false);

    const unlink = () =>
        router.delete(GoogleAuthController.unlink.url(), {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => setProcessing(false),
        });

    return (
        <SettingInfoRow
            leading={
                <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-base font-bold"
                >
                    G
                </span>
            }
            label="Google"
            value={connected ? 'Collegato' : 'Non collegato'}
            note={
                connected && !hasPassword
                    ? 'Imposta una password per poterlo scollegare.'
                    : undefined
            }
            action={
                connected ? (
                    <button
                        type="button"
                        disabled={!hasPassword || processing}
                        onClick={unlink}
                        className={areaButtonClassName('outline', 'sm')}
                    >
                        Scollega
                    </button>
                ) : (
                    available && (
                        // A normal link, not Inertia: the page goes to Google.
                        <a
                            href={GoogleAuthController.link.url()}
                            className={areaButtonClassName('primary', 'sm')}
                        >
                            Collega
                        </a>
                    )
                )
            }
        />
    );
}
