import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Section, table } from '@/components/admin/page-parts';
import { useAdminCan } from '@/lib/admin-permissions';
import { formatAgo } from '@/lib/format';
import { audit } from '@/routes/admin';
import { role as teamRole } from '@/routes/admin/team';
import type { AdminPermission, AdminRoleName } from '@/types';

type SettingsProps = {
    /** Only a super admin changes the roles. */
    canManageTeam: boolean;
    team: {
        id: number;
        name: string;
        email: string;
        role: AdminRoleName | null;
        /** The member looking at the page: their own role is fixed. */
        isMe: boolean;
        /** ISO UTC string; null if never active. */
        lastActiveAt: string | null;
    }[];
    roles: {
        value: AdminRoleName;
        label: string;
        description: string;
        permissions: AdminPermission[];
    }[];
};

/** The rows of "Cosa può fare ogni ruolo". */
const permissionLabels: Record<AdminPermission, string> = {
    'overview.view': 'Panoramica',
    'analytics.view': 'Analisi e statistiche',
    'financials.view': 'Finanze',
    'users.view': 'Vedere utenti, trainer e prenotazioni',
    'users.manage': 'Sospendere ed eliminare account',
    'profiles.verify': 'Verificare trainer e palestre',
    'support.handle': 'Messaggi e problemi segnalati',
    'content.moderate': 'Segnalazioni, recensioni ed eventi',
    'catalog.manage': 'Discipline e città',
    'audit.view': 'Registro attività',
    'team.manage': 'Ruoli del team',
};

/**
 * "Impostazioni e team": the team with its roles, what each role can do,
 * and "Ruolo" for a super admin. New members join only from the server
 * (`php artisan admin:grant email --role=…`).
 */
export default function Settings({
    canManageTeam,
    team,
    roles,
}: SettingsProps) {
    const can = useAdminCan();
    // "Serve almeno un super admin nel team." (AdminTeamController).
    const roleError = usePage<{ errors: Record<string, string> }>().props.errors
        .admin_role;
    const [busy, setBusy] = useState<number | null>(null);
    const labelOf = (value: AdminRoleName | null) =>
        roles.find((role) => role.value === value)?.label ?? 'Nessun ruolo';

    const changeRole = (id: number, value: AdminRoleName) =>
        router.visit(teamRole(id), {
            data: { admin_role: value },
            preserveScroll: true,
            onStart: () => setBusy(id),
            onFinish: () => setBusy(null),
        });

    return (
        <>
            <Head title="Admin · Impostazioni e team" />

            <Section
                title="Il team"
                description={
                    <>
                        Per aggiungere qualcuno, dal server:{' '}
                        <code className="rounded bg-secondary px-1 py-0.5 text-xs">
                            php artisan admin:grant email --role=support
                        </code>
                        .{' '}
                        {canManageTeam
                            ? 'Qui cambi il ruolo degli altri; il tuo no.'
                            : 'Solo un super admin cambia i ruoli.'}
                    </>
                }
            >
                {roleError && (
                    <p role="alert" className="text-sm font-semibold">
                        {roleError}
                    </p>
                )}
                <div className={table.wrap}>
                    <table className={`${table.table} min-w-160`}>
                        <thead className={table.head}>
                            <tr>
                                <th scope="col" className={table.th}>
                                    Persona
                                </th>
                                <th scope="col" className={table.th}>
                                    Ultimo accesso
                                </th>
                                <th scope="col" className={table.th}>
                                    Ruolo
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {team.map((admin) => (
                                <tr key={admin.id} className={table.row}>
                                    <td className={table.td}>
                                        <span className="block font-medium">
                                            {admin.name}
                                            {admin.isMe && (
                                                <span className="font-normal text-muted-foreground">
                                                    {' '}
                                                    (tu)
                                                </span>
                                            )}
                                        </span>
                                        <span className="block text-xs text-muted-foreground">
                                            {admin.email}
                                        </span>
                                    </td>
                                    <td
                                        className={`${table.td} whitespace-nowrap text-muted-foreground`}
                                    >
                                        {admin.lastActiveAt
                                            ? formatAgo(admin.lastActiveAt)
                                            : 'Mai entrato'}
                                    </td>
                                    <td className={table.td}>
                                        {canManageTeam && !admin.isMe ? (
                                            <select
                                                aria-label={`Ruolo di ${admin.name}`}
                                                value={admin.role ?? ''}
                                                disabled={busy === admin.id}
                                                onChange={(event) =>
                                                    changeRole(
                                                        admin.id,
                                                        event.target
                                                            .value as AdminRoleName,
                                                    )
                                                }
                                                className="h-8 w-44 rounded-lg border border-input bg-background px-2 text-base md:text-sm"
                                            >
                                                {admin.role === null && (
                                                    <option value="" disabled>
                                                        Nessun ruolo
                                                    </option>
                                                )}
                                                {roles.map((role) => (
                                                    <option
                                                        key={role.value}
                                                        value={role.value}
                                                    >
                                                        {role.label}
                                                    </option>
                                                ))}
                                            </select>
                                        ) : (
                                            <span className="inline-flex h-6 items-center rounded-md border px-2 text-xs font-semibold">
                                                {labelOf(admin.role)}
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <Section
                title="Cosa può fare ogni ruolo"
                description="Controllato dal server a ogni richiesta: menu e pulsanti nascosti sono solo una cortesia."
            >
                <div className={table.wrap}>
                    <table className={`${table.table} min-w-180`}>
                        <thead className={table.head}>
                            <tr>
                                <th scope="col" className={table.th}>
                                    Permesso
                                </th>
                                {roles.map((role) => (
                                    <th
                                        key={role.value}
                                        scope="col"
                                        className={`${table.th} text-center`}
                                    >
                                        {role.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {(
                                Object.keys(
                                    permissionLabels,
                                ) as AdminPermission[]
                            ).map((permission) => (
                                <tr key={permission} className={table.row}>
                                    <th
                                        scope="row"
                                        className={`${table.td} font-normal`}
                                    >
                                        {permissionLabels[permission]}
                                    </th>
                                    {roles.map((role) => {
                                        const allowed =
                                            role.permissions.includes(
                                                permission,
                                            );

                                        return (
                                            <td
                                                key={role.value}
                                                className={`${table.td} text-center`}
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={
                                                        allowed
                                                            ? 'font-semibold'
                                                            : 'text-muted-foreground/50'
                                                    }
                                                >
                                                    {allowed ? '✓' : '—'}
                                                </span>
                                                <span className="sr-only">
                                                    {allowed ? 'Sì' : 'No'}
                                                </span>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <dl className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 xl:grid-cols-4">
                    {roles.map((role) => (
                        <div
                            key={role.value}
                            className="flex flex-col gap-0.5 bg-card px-3.5 py-3"
                        >
                            <dt className="text-[13px] font-semibold">
                                {role.label}
                            </dt>
                            <dd className="text-xs text-muted-foreground">
                                {role.description}
                            </dd>
                        </div>
                    ))}
                </dl>
            </Section>

            {can('audit.view') && (
                <p className="text-sm text-muted-foreground">
                    Chi ha fatto cosa, compresi i cambi di ruolo:{' '}
                    <Link
                        href={audit()}
                        className="font-semibold text-foreground underline"
                    >
                        Registro attività
                    </Link>
                    .
                </p>
            )}
        </>
    );
}

Settings.layout = { section: 'settings' };
