import { areaButtonClassName } from '@/components/mp/area-bits';
import { useAreaLook } from '@/components/onboarding/dark-fields';
import { cn } from '@/lib/utils';

type SectionFooterProps = {
    /** Something changed: the button lights up. */
    dirty: boolean;
    processing?: boolean;
    /** The form is not inside a <form> (e.g. saved with router): called on click. */
    onSave?: () => void;
};

/**
 * Bottom row of a page of "Impostazioni": "Salva modifiche" on the right,
 * grey until something changes. Inside a <form> it submits it.
 */
export default function SectionFooter({
    dirty,
    processing = false,
    onSave,
}: SectionFooterProps) {
    // "Servizi e prezzi" look: the button on the left, as their "Salva modifiche".
    const area = useAreaLook();

    return (
        <div
            className={cn('flex pt-2', area ? 'justify-start' : 'justify-end')}
        >
            <button
                type={onSave ? 'button' : 'submit'}
                disabled={!dirty || processing}
                onClick={onSave}
                className={areaButtonClassName('primary', 'md')}
            >
                Salva modifiche
            </button>
        </div>
    );
}
