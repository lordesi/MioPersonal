import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

type SettingSwitchProps = {
    label: string;
    /** The help text, or the value that gets shared (e.g. the phone). */
    description?: ReactNode;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    icon?: LucideIcon;
    disabled?: boolean;
};

/**
 * A row of "Impostazioni" with an on/off switch, like the rows of the list
 * (AreaRow): the icon in its grey tile, the title, the grey note, a thin line
 * under it. The whole row is the label, so a click anywhere moves the switch.
 */
export default function SettingSwitch({
    label,
    description,
    checked,
    onCheckedChange,
    icon: Icon,
    disabled,
}: SettingSwitchProps) {
    const id = useId();

    return (
        <label
            htmlFor={id}
            className={cn(
                'flex min-h-16 cursor-pointer items-center gap-3.5 border-b border-separator py-2.5',
                disabled && 'cursor-default opacity-60',
            )}
        >
            {Icon && <SettingIcon icon={Icon} />}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[17px] leading-5.5 font-semibold">
                    {label}
                </span>
                {description && (
                    <span
                        id={`${id}-description`}
                        className="text-[15px] leading-5 text-muted-foreground tabular-nums"
                    >
                        {description}
                    </span>
                )}
            </span>
            <Switch
                id={id}
                aria-describedby={description ? `${id}-description` : undefined}
                checked={checked}
                onCheckedChange={onCheckedChange}
                disabled={disabled}
            />
        </label>
    );
}

/** The icon in the grey tile of the rows (as in AreaRow). */
export function SettingIcon({ icon: Icon }: { icon: LucideIcon }) {
    return (
        <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground"
        >
            <Icon className="size-5" />
        </span>
    );
}

/**
 * A row that shows a value with its action on the right: "Email
 * mario@…  Cambia", "Google  Collegato  Scollega". `children`: what opens
 * under it (a form).
 */
export function SettingInfoRow({
    icon,
    leading,
    label,
    value,
    note,
    action,
    children,
}: {
    icon?: LucideIcon;
    /** In place of the icon: e.g. the "G" of Google. */
    leading?: ReactNode;
    label: ReactNode;
    value?: ReactNode;
    note?: ReactNode;
    action?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-col gap-3.5 border-b border-separator py-2.5">
            <div className="flex min-h-11 flex-wrap items-center gap-3.5">
                {leading ?? (icon && <SettingIcon icon={icon} />)}
                <span className="flex min-w-0 flex-[1_1_180px] flex-col gap-0.5">
                    <span className="text-[17px] leading-5.5 font-semibold">
                        {label}
                    </span>
                    {value && (
                        <span className="text-[15px] leading-5 break-all text-muted-foreground">
                            {value}
                        </span>
                    )}
                    {note && (
                        <span className="text-[13px] leading-4.5 text-muted-foreground">
                            {note}
                        </span>
                    )}
                </span>
                {action}
            </div>
            {children}
        </div>
    );
}
