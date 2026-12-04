import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Pager } from '@/components/admin/metric-tiles';
import { table } from '@/components/admin/page-parts';
import { Button } from '@/components/ui/button';
import { formatAgo, formatDayMonthTime } from '@/lib/format';
import { audit } from '@/routes/admin';
import type { AdminActivityRow, AdminPage } from '@/types';

type AuditProps = {
    filters: {
        admin: number | null;
        azione: string | null;
        dal: string | null;
        al: string | null;
    };
    /** Who can be picked: the team, and who acted and left it. */
    admins: { id: number; name: string }[];
    /** The kinds of action in the log, e.g. "user", "trainer", "team". */
    kinds: string[];
    activity: AdminPage<AdminActivityRow & { ipAddress: string | null }>;
};

/** "user" → "Utenti". The kinds of App\Models\AdminActivity::log() calls. */
const kindLabels: Record<string, string> = {
    user: 'Utenti',
    trainer: 'Trainer',
    gym: 'Palestre',
    review: 'Recensioni',
    report: 'Segnalazioni',
    event: 'Eventi',
    discipline: 'Discipline',
    city: 'Città',
    team: 'Team',
    message: 'Messaggi',
    problem: 'Problemi',
};

const field =
    'h-9 rounded-lg border border-input bg-background px-2.5 text-base md:text-sm';

/**
 * "Registro attività": every action of the team, who, when and from where,
 * with filters. Lines are never changed nor deleted.
 */
export default function Audit({
    filters,
    admins,
    kinds,
    activity,
}: AuditProps) {
    const [admin, setAdmin] = useState(filters.admin?.toString() ?? '');
    const [kind, setKind] = useState(filters.azione ?? '');
    const [from, setFrom] = useState(filters.dal ?? '');
    const [to, setTo] = useState(filters.al ?? '');

    const submit = (event: FormEvent) => {
        event.preventDefault();
        router.get(
            audit.url(),
            Object.fromEntries(
                Object.entries({
                    admin,
                    azione: kind,
                    dal: from,
                    al: to,
                }).filter(([, value]) => value !== ''),
            ),
            { preserveScroll: true },
        );
    };

    return (
        <>
            <Head title="Admin · Registro attività" />

            <form
                onSubmit={submit}
                className="flex flex-wrap items-end gap-3 border-b pb-4"
            >
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Chi
                    <select
                        value={admin}
                        onChange={(event) => setAdmin(event.target.value)}
                        className={field}
                    >
                        <option value="">Tutto il team</option>
                        {admins.map((member) => (
                            <option key={member.id} value={member.id}>
                                {member.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Cosa
                    <select
                        value={kind}
                        onChange={(event) => setKind(event.target.value)}
                        className={field}
                    >
                        <option value="">Tutte le azioni</option>
                        {kinds.map((value) => (
                            <option key={value} value={value}>
                                {kindLabels[value] ?? value}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Dal
                    <input
                        type="date"
                        value={from}
                        max={to || undefined}
                        onChange={(event) => setFrom(event.target.value)}
                        className={field}
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Al
                    <input
                        type="date"
                        value={to}
                        min={from || undefined}
                        onChange={(event) => setTo(event.target.value)}
                        className={field}
                    />
                </label>
                <Button type="submit" size="sm">
                    Filtra
                </Button>
            </form>

            {activity.rows.length === 0 ? (
                <p className={`${table.wrap} ${table.empty}`}>
                    Nessuna azione con questi filtri.
                </p>
            ) : (
                <section aria-label="Azioni del team" className={table.wrap}>
                    <table className={`${table.table} min-w-200`}>
                        <thead className={table.head}>
                            <tr>
                                <th scope="col" className={table.th}>
                                    Quando
                                </th>
                                <th scope="col" className={table.th}>
                                    Chi
                                </th>
                                <th scope="col" className={table.th}>
                                    Cosa
                                </th>
                                <th scope="col" className={table.th}>
                                    Azione
                                </th>
                                <th scope="col" className={table.th}>
                                    Da IP
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {activity.rows.map((row) => (
                                <tr key={row.id} className={table.row}>
                                    <td
                                        className={`${table.td} whitespace-nowrap tabular-nums`}
                                    >
                                        <span className="flex flex-col">
                                            {formatDayMonthTime(row.createdAt)}
                                            <span className="text-xs text-muted-foreground">
                                                {formatAgo(row.createdAt)}
                                            </span>
                                        </span>
                                    </td>
                                    <td
                                        className={`${table.td} font-medium whitespace-nowrap`}
                                    >
                                        {row.adminName}
                                    </td>
                                    <td className={table.td}>
                                        {row.description}
                                    </td>
                                    <td className={table.td}>
                                        <code className="text-xs text-muted-foreground">
                                            {row.action}
                                        </code>
                                    </td>
                                    <td
                                        className={`${table.td} text-xs text-muted-foreground tabular-nums`}
                                    >
                                        {row.ipAddress ?? '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            )}

            <Pager page={activity} />
        </>
    );
}

Audit.layout = { section: 'audit' };
