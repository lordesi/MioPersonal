import { MapPin } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import ComboField from '@/components/mp/combo-field';
import type { ComboOption } from '@/components/mp/combo-field';
import {
    cityLabel,
    MIN_SEARCH_LENGTH,
    useCityLabels,
    useMunicipalitySearch,
} from '@/lib/municipalities';
import type { CityChoice } from '@/lib/municipalities';

/** "forlì" = "Forli": what the user writes against a name. */
const fold = (text: string) =>
    text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/[’']/g, ' ')
        .toLowerCase()
        .trim();

type CityFieldProps = {
    /** Slug of the chosen municipality; '' = none. */
    value: string;
    /** A municipality chosen ('' and null when the text no longer names one). */
    onChange: (slug: string, city: CityChoice | null) => void;
    label?: string;
    icon?: LucideIcon;
    placeholder?: string;
    /** Slugs not to suggest (e.g. the cities already chosen). */
    exclude?: readonly string[];
    /** Above the suggestions, e.g. "Usa la mia posizione". */
    header?: ReactNode;
    /**
     * After choosing, the field is empty again (the chosen ones are shown
     * elsewhere, e.g. as chips).
     */
    clearOnSelect?: boolean;
} & Pick<
    ComponentProps<typeof ComboField>,
    'size' | 'tone' | 'className' | 'autoComplete'
>;

/**
 * A municipality among the ~7,900 of Italy, suggested while typing
 * (/api/municipalities, after a short pause): arrows, Enter and Escape as
 * in ComboField. Always "Nome (SIGLA)", as municipalities can share a name.
 * The name written in full counts as chosen when only one has it.
 */
export default function CityField({
    value,
    onChange,
    label = 'Città',
    icon = MapPin,
    placeholder = 'Es. Bergamo',
    exclude = [],
    header,
    clearOnSelect = false,
    size,
    tone,
    className,
    autoComplete = 'address-level2',
}: CityFieldProps) {
    const labelOf = useCityLabels(value === '' ? [] : [value]);
    const [text, setText] = useState(() =>
        value === '' || clearOnSelect ? '' : (cityLabel(value) ?? ''),
    );
    const search = useMunicipalitySearch(text);
    const options = search.options.filter(
        (option) => !exclude.includes(option.value),
    );

    // A city chosen from outside (e.g. "Usa la mia posizione"), or its name
    // arrived from the server: written in the field.
    const shown = useRef(value);
    const currentLabel = value === '' ? '' : labelOf(value);
    useEffect(() => {
        if (clearOnSelect || value === '' || currentLabel === '') {
            return;
        }

        if (shown.current !== value || text === '') {
            shown.current = value;
            setText(currentLabel);
        }
        // Only when the chosen city or its name changes, not on every key.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, currentLabel, clearOnSelect]);

    const choose = (city: CityChoice) => {
        shown.current = city.value;
        setText(clearOnSelect ? '' : city.label);
        onChange(city.value, city);
    };

    // The name written in full, when only one municipality has it, counts as chosen.
    useEffect(() => {
        if (!search.searched || value !== '') {
            return;
        }

        const typed = fold(text);
        const same = options.filter(
            (option) =>
                fold(option.name) === typed || fold(option.label) === typed,
        );

        if (same.length === 1) {
            // What was typed stays as it is: the user may still be writing.
            shown.current = same[0].value;
            if (clearOnSelect) {
                setText('');
            }
            onChange(same[0].value, same[0]);
        }
        // Only when an answer arrives.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search.searched, search.options]);

    const typing = text.trim().length >= MIN_SEARCH_LENGTH && value === '';
    const status = !typing
        ? undefined
        : search.failed
          ? 'Non riusciamo a cercare i comuni: riprova tra poco.'
          : search.loading
            ? 'Cerco…'
            : options.length === 0
              ? 'Nessun comune con questo nome.'
              : `${options.length} ${options.length === 1 ? 'comune trovato' : 'comuni trovati'}: scegli con le frecce.`;

    return (
        <ComboField
            label={label}
            icon={icon}
            placeholder={placeholder}
            options={options}
            filter={false}
            text={text}
            onTextChange={(next) => {
                setText(next);

                if (value !== '' && !clearOnSelect) {
                    onChange('', null);
                }
            }}
            onSelect={(option: ComboOption) => {
                const city = options.find(
                    (candidate) => candidate.value === option.value,
                );

                if (city) {
                    choose(city);
                }
            }}
            header={header}
            status={status}
            autoComplete={autoComplete}
            size={size}
            tone={tone}
            className={className}
        />
    );
}
