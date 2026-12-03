import { useId } from 'react';
import type { ReactNode } from 'react';
import { areaSectionTitleClassName } from '@/components/onboarding/dark-fields';

type FormSectionProps = {
    title: string;
    /** The grey line under the title. */
    note: string;
    /** On the right of the title, e.g. "Facoltativo". */
    aside?: string;
    children: ReactNode;
};

/**
 * A section of "Modifica profilo" of the client, as in the trainer's one
 * ("Disponibilità", "Servizi e prezzi"): always open, the big title, a grey
 * line, then its fields. No box and no line around it.
 */
export default function FormSection({
    title,
    note,
    aside,
    children,
}: FormSectionProps) {
    const id = useId();

    return (
        <section aria-labelledby={id} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3">
                    <h2 id={id} className={areaSectionTitleClassName}>
                        {title}
                    </h2>
                    {aside && (
                        <span className="shrink-0 text-[13px] text-muted-foreground">
                            {aside}
                        </span>
                    )}
                </div>
                <p className="text-sm text-muted-foreground">{note}</p>
            </div>
            {children}
        </section>
    );
}
