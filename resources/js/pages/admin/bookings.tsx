import { Head } from '@inertiajs/react';
import { useState } from 'react';
import AdminBadge from '@/components/admin/admin-badge';
import { periodLabel } from '@/components/admin/metric-tiles';
import {
    FilterTabs,
    PageToolbar,
    StatRow,
    table,
} from '@/components/admin/page-parts';
import PeriodFilter from '@/components/admin/period-filter';
import SearchNotice from '@/components/admin/search-notice';
import { formatNumber } from '@/components/admin/stats-charts';
import { bookingStatuses } from '@/lib/admin';
import {
    formatHoursShort,
    formatPrice,
    formatSlot,
    hoursUntil,
} from '@/lib/format';
import { bookings as bookingsPage } from '@/routes/admin';
import type { AdminBooking, AdminBookingStatus, AdminPeriod } from '@/types';

type BookingsProps = {
    bookings: AdminBooking[];
    /** The booking number searched with "#1048" in the box at the top. */
    search: number | null;
    /** The bookings created in it (not when "#1048" is searched). */
    period: AdminPeriod;
    /** The whole period, also past the rows of the list. */
    summary: {
        total: number;
        confirmed: number;
        cancelled: number;
        /** Confirmed and not cancelled. */
        valueCents: number;
        /** The rows in the list: the newest ones. */
        shown: number;
    };
};

type Filter = 'all' | AdminBookingStatus;

/** The order of the filter chips in the design. */
const filterOrder: AdminBookingStatus[] = [
    'pending',
    'confirmed',
    'completed',
    'expired',
    'declined',
    'cancelled',
    'no_show',
];

export default function Bookings({
    bookings,
    search,
    period,
    summary,
}: BookingsProps) {
    const [filter, setFilter] = useState<Filter>('all');

    const countOf = (status: AdminBookingStatus) =>
        bookings.filter((booking) => booking.status === status).length;

    const filters = [
        { value: 'all' as Filter, label: 'Tutte', count: bookings.length },
        ...filterOrder.map((status) => ({
            value: status as Filter,
            label: bookingStatuses[status].label,
            count: countOf(status),
        })),
    ];

    const visible =
        filter === 'all'
            ? bookings
            : bookings.filter((booking) => booking.status === filter);

    return (
        <>
            <Head title="Admin · Prenotazioni" />

            {search !== null ? (
                <SearchNotice text={'#' + search} clearHref={bookingsPage()} />
            ) : (
                <>
                    <PageToolbar
                        description={`Prenotazioni create: ${periodLabel(period).toLowerCase()}`}
                    >
                        <PeriodFilter
                            period={period}
                            url={bookingsPage.url()}
                        />
                    </PageToolbar>
                    <StatRow
                        items={[
                            {
                                label: 'Prenotazioni',
                                value: formatNumber(summary.total),
                            },
                            {
                                label: 'Confermate',
                                value: formatNumber(summary.confirmed),
                            },
                            {
                                label: 'Annullate',
                                value: formatNumber(summary.cancelled),
                            },
                            {
                                label: 'Valore confermato',
                                value: formatPrice(summary.valueCents),
                                hint: 'Confermate e non annullate',
                            },
                        ]}
                    />
                </>
            )}

            <div className="flex flex-col gap-2">
                <div className="border-b">
                    <FilterTabs
                        label="Filtra per stato"
                        options={filters}
                        value={filter}
                        onChange={setFilter}
                    />
                </div>
                {search === null && summary.shown < summary.total && (
                    <p className="text-xs text-muted-foreground">
                        Qui le {summary.shown} più recenti: cerca le altre con
                        #numero nella barra in alto.
                    </p>
                )}
            </div>

            <section
                aria-label="Elenco prenotazioni"
                // relative: absolutely positioned text stays inside the scroll, not on the page.
                className={table.wrap}
            >
                <table className={`${table.table} min-w-200`}>
                    <thead className={table.head}>
                        <tr>
                            <th scope="col" className={table.th}>
                                ID
                            </th>
                            <th scope="col" className={table.th}>
                                Cliente
                            </th>
                            <th scope="col" className={table.th}>
                                Trainer
                            </th>
                            <th scope="col" className={table.th}>
                                Quando
                            </th>
                            <th scope="col" className={table.th}>
                                Servizio
                            </th>
                            <th scope="col" className={table.thNum}>
                                Prezzo
                            </th>
                            <th scope="col" className={table.th}>
                                Stato
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {visible.map((booking) => {
                            const status = bookingStatuses[booking.status];
                            const note = booking.expiresAt
                                ? `Scade tra ${formatHoursShort(hoursUntil(booking.expiresAt))}`
                                : booking.note;

                            return (
                                <tr key={booking.id} className={table.row}>
                                    <td
                                        className={`${table.td} font-semibold tabular-nums`}
                                    >
                                        #{booking.id}
                                    </td>
                                    <td className={table.td}>
                                        {booking.clientName}
                                    </td>
                                    <td className={table.td}>
                                        {booking.trainerName}
                                    </td>
                                    <td className={`${table.td} tabular-nums`}>
                                        {formatSlot(
                                            booking.start,
                                            booking.hours,
                                        )}
                                    </td>
                                    <td
                                        className={`${table.td} text-muted-foreground`}
                                    >
                                        {booking.serviceName}
                                    </td>
                                    <td className={table.tdNum}>
                                        {formatPrice(booking.priceCents)}
                                    </td>
                                    <td className={table.td}>
                                        <span className="flex flex-col items-start gap-0.5">
                                            <AdminBadge
                                                variant={status.variant}
                                            >
                                                {status.label}
                                            </AdminBadge>
                                            {note && (
                                                <span className="text-xs text-muted-foreground">
                                                    {note}
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {visible.length === 0 && (
                    <p className={table.empty}>
                        Nessuna prenotazione con questo stato.
                    </p>
                )}
            </section>
        </>
    );
}

Bookings.layout = { section: 'bookings' };
