import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import AdminBadge from '@/components/admin/admin-badge';
import { Pager } from '@/components/admin/metric-tiles';
import { FilterTabs, table } from '@/components/admin/page-parts';
import { formatNumber } from '@/components/admin/stats-charts';
import { Button } from '@/components/ui/button';
import { trainerStatuses } from '@/lib/admin';
import { useAdminCan } from '@/lib/admin-permissions';
import { formatAgo, formatDateShortYear, formatRating } from '@/lib/format';
import { trainers as trainersPage, verification } from '@/routes/admin';
import { reactivate, suspend } from '@/routes/admin/users';
import type { AdminPage, TrainerReviewStatus } from '@/types';

type Filter =
    | 'tutti'
    | 'verifica'
    | 'approvati'
    | 'visibili'
    | 'rifiutati'
    | 'sospesi';

type TrainerRow = {
    id: number;
    userId: number;
    name: string;
    email: string;
    city: string | null;
    status: TrainerReviewStatus;
    /** In the search: approved, visible, not paused, account active. */
    published: boolean;
    suspended: boolean;
    deletionAt: string | null;
    joinedAt: string | null;
    lastActiveAt: string | null;
    rating: number | null;
    ratingCount: number;
    /** The last 30 days. */
    visitors: number;
    requests: number;
    sessions: number;
    responseMinutes: number | null;
    profileHref: string;
};

type TrainersProps = {
    filters: { stato: Filter; cerca: string | null };
    counts: Record<Filter, number>;
    trainers: AdminPage<TrainerRow>;
};

const filterLabels: Record<Filter, string> = {
    tutti: 'Tutti',
    verifica: 'Da verificare',
    approvati: 'Approvati',
    visibili: 'Visibili nella ricerca',
    rifiutati: 'Rifiutati',
    sospesi: 'Sospesi',
};

/**
 * "Trainer": every profile, where it stands and how it is going in the last
 * 30 days; verify, suspend or reactivate (the server checks the role).
 */
export default function Trainers({ filters, counts, trainers }: TrainersProps) {
    const can = useAdminCan();
    const [search, setSearch] = useState(filters.cerca ?? '');
    const [busy, setBusy] = useState<number | null>(null);

    const visit = (query: Partial<{ stato: Filter; cerca: string }>) =>
        router.get(
            trainersPage.url(),
            {
                stato: filters.stato,
                ...(search ? { cerca: search } : {}),
                ...query,
            },
            { preserveScroll: true },
        );

    const submit = (event: FormEvent) => {
        event.preventDefault();
        visit({ cerca: search });
    };

    const toggleSuspension = (row: TrainerRow) => {
        setBusy(row.id);
        router.visit(
            row.suspended ? reactivate(row.userId) : suspend(row.userId),
            {
                preserveScroll: true,
                onFinish: () => setBusy(null),
            },
        );
    };

    return (
        <>
            <Head title="Admin · Trainer" />

            <div className="flex flex-wrap items-end justify-between gap-3 border-b">
                <FilterTabs
                    label="Filtra per stato"
                    options={(Object.keys(filterLabels) as Filter[]).map(
                        (value) => ({
                            value,
                            label: filterLabels[value],
                            count: counts[value],
                        }),
                    )}
                    value={filters.stato}
                    onChange={(stato) => visit({ stato })}
                />
                <form onSubmit={submit} className="flex gap-2 pb-2">
                    <label className="sr-only" htmlFor="trainer-search">
                        Cerca trainer
                    </label>
                    <input
                        id="trainer-search"
                        type="search"
                        value={search}
                        maxLength={100}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Cerca per nome o email"
                        className="h-9 w-60 rounded-lg border bg-card px-3 text-base md:text-sm"
                    />
                    <Button type="submit" size="sm" variant="outline">
                        Cerca
                    </Button>
                </form>
            </div>

            <section aria-label="Elenco trainer" className={table.wrap}>
                <table className={`${table.table} min-w-240`}>
                    <thead className={table.head}>
                        <tr>
                            <th scope="col" className={table.th}>
                                Trainer
                            </th>
                            <th scope="col" className={table.th}>
                                Stato
                            </th>
                            <th scope="col" className={table.thNum}>
                                Persone sul profilo
                                <span className="block font-normal tracking-normal normal-case">
                                    30 giorni
                                </span>
                            </th>
                            <th scope="col" className={table.thNum}>
                                Richieste
                                <span className="block font-normal tracking-normal normal-case">
                                    30 giorni
                                </span>
                            </th>
                            <th scope="col" className={table.thNum}>
                                Sedute svolte
                                <span className="block font-normal tracking-normal normal-case">
                                    30 giorni
                                </span>
                            </th>
                            <th scope="col" className={table.thNum}>
                                Voto
                            </th>
                            <th scope="col" className={table.th}>
                                Ultimo accesso
                            </th>
                            <th scope="col" className={table.th}>
                                <span className="sr-only">Azioni</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {trainers.rows.map((row) => {
                            const status = trainerStatuses[row.status];

                            return (
                                <tr key={row.id} className={table.row}>
                                    <td className={table.td}>
                                        <span className="flex flex-col">
                                            <a
                                                href={row.profileHref}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="font-semibold underline-offset-2 hover:underline"
                                            >
                                                {row.name}
                                            </a>
                                            <span className="text-xs text-muted-foreground">
                                                {row.email}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {row.city ?? 'Solo online'}
                                                {row.joinedAt &&
                                                    ` · dal ${formatDateShortYear(row.joinedAt)}`}
                                            </span>
                                        </span>
                                    </td>
                                    <td className={table.td}>
                                        <span className="flex flex-col items-start gap-1">
                                            <AdminBadge
                                                variant={status.variant}
                                            >
                                                {status.label}
                                            </AdminBadge>
                                            {row.suspended && (
                                                <AdminBadge variant="muted">
                                                    Sospeso
                                                </AdminBadge>
                                            )}
                                            {row.deletionAt && (
                                                <AdminBadge variant="muted">
                                                    In eliminazione
                                                </AdminBadge>
                                            )}
                                            <span className="text-xs text-muted-foreground">
                                                {row.published
                                                    ? 'Visibile nella ricerca'
                                                    : 'Non visibile'}
                                            </span>
                                        </span>
                                    </td>
                                    <td className={table.tdNum}>
                                        {formatNumber(row.visitors)}
                                    </td>
                                    <td className={table.tdNum}>
                                        {formatNumber(row.requests)}
                                    </td>
                                    <td className={table.tdNum}>
                                        {formatNumber(row.sessions)}
                                    </td>
                                    <td className={table.tdNum}>
                                        {row.rating === null
                                            ? '—'
                                            : `${formatRating(row.rating)} (${row.ratingCount})`}
                                    </td>
                                    <td
                                        className={`${table.td} text-muted-foreground`}
                                    >
                                        {row.lastActiveAt
                                            ? formatAgo(row.lastActiveAt)
                                            : 'Mai'}
                                    </td>
                                    <td className={table.td}>
                                        <span className="flex justify-end gap-1.5">
                                            {can('profiles.verify') &&
                                                (row.status === 'review' ||
                                                    row.status ===
                                                        'changes') && (
                                                    <Link
                                                        href={verification()}
                                                        className="h-8 px-2.5 text-[13px] leading-8 whitespace-nowrap underline"
                                                    >
                                                        Verifica
                                                    </Link>
                                                )}
                                            {can('users.manage') &&
                                                row.deletionAt === null && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        disabled={
                                                            busy === row.id
                                                        }
                                                        onClick={() =>
                                                            toggleSuspension(
                                                                row,
                                                            )
                                                        }
                                                    >
                                                        {row.suspended
                                                            ? 'Riattiva'
                                                            : 'Sospendi'}
                                                    </Button>
                                                )}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {trainers.rows.length === 0 && (
                    <p className={table.empty}>
                        Nessun trainer con questi filtri.
                    </p>
                )}
            </section>

            <Pager page={trainers} />
        </>
    );
}

Trainers.layout = { section: 'trainers' };
