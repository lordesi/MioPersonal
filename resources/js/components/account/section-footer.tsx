import { areaButtonClassName } from '@/components/mp/area-bits';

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
    return (
        <div className="flex justify-end pt-2">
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
