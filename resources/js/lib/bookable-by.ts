/**
 * "Chi può prenotarti online" of the trainer (TrainerProfile::bookableBy):
 * everyone, only the trainer's own clients (who already booked or is in
 * "Clienti"), or nobody. The trainer can always add sessions by hand.
 */
export type BookableBy = 'all' | 'clients' | 'none';

export const bookableByOptions: { value: BookableBy; label: string }[] = [
    { value: 'all', label: 'Tutti' },
    { value: 'clients', label: 'I miei clienti' },
    { value: 'none', label: 'Nessuno' },
];

export const bookableByNotes: Record<BookableBy, string> = {
    all: 'Ti prenotano anche i nuovi clienti',
    clients: 'Ti prenotano solo i tuoi clienti',
    none: 'Nessuno prenota online: le sedute le aggiungi tu',
};

type Switches = { acceptsBookings: boolean; acceptsNewClients: boolean };

export function bookableBy({
    acceptsBookings,
    acceptsNewClients,
}: Switches): BookableBy {
    if (!acceptsBookings) {
        return 'none';
    }

    return acceptsNewClients ? 'all' : 'clients';
}

/**
 * The two fields saved by TrainerProfileSettingsController::updateVisibility.
 * "Nessuno" keeps the choice about new clients for when it is switched back.
 */
export function bookableBySwitches(
    choice: BookableBy,
    current: Switches,
): Switches {
    return {
        acceptsBookings: choice !== 'none',
        acceptsNewClients:
            choice === 'none' ? current.acceptsNewClients : choice === 'all',
    };
}
