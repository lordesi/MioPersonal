import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Form } from '@inertiajs/react';
import { ChevronRight, ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ProblemReportController from '@/actions/App/Http/Controllers/ProblemReportController';
import FormField from '@/components/auth/form-field';
import DarkDialog, {
    darkSecondaryButtonClassName,
} from '@/components/mp/dark-dialog';
import { brandFilledClassName } from '@/components/mp/page-bits';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { problemContext } from '@/lib/problem-report';
import { cn } from '@/lib/utils';

/** The same as App\Models\ProblemReport::MESSAGE_MAX. */
const MESSAGE_MAX_LENGTH = 2000;

const labelClassName = 'text-[15px] leading-5 font-semibold tracking-[-0.23px]';

/** The row of the screenshot, empty or with the file: as "Gestisci le preferenze". */
const fileRowClassName =
    'flex h-13.5 w-full items-center gap-3 rounded-2xl px-4 text-[17px] tracking-[-0.43px] shadow-[inset_0_0_0_1px_var(--field)]';

type ProblemReportDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
};

/**
 * "Segnala un problema": what happened and, if the person wants, a
 * screenshot. The page, the screen and the device are added by the site.
 */
export default function ProblemReportDialog({
    open,
    onOpenChange,
}: ProblemReportDialogProps) {
    // Read when it opens: the page the person was on.
    const [context, setContext] = useState(problemContext);
    const [fileName, setFileName] = useState<string | null>(null);
    const [length, setLength] = useState(0);
    const fileInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (open) {
            setContext(problemContext());
        }
    }, [open]);

    const clearFile = () => {
        if (fileInput.current) {
            fileInput.current.value = '';
        }

        setFileName(null);
    };

    return (
        <DarkDialog
            open={open}
            onOpenChange={(next) => {
                onOpenChange(next);

                if (!next) {
                    setFileName(null);
                    setLength(0);
                }
            }}
            title={
                <>
                    Segnala un <strong className="font-bold">problema</strong>
                </>
            }
            description="Raccontaci cosa non ha funzionato. Insieme al testo ci arrivano la pagina in cui sei, il tipo di telefono o computer e il browser."
        >
            <Form
                {...ProblemReportController.store.form()}
                options={{ preserveScroll: true, preserveState: true }}
                onSuccess={() => onOpenChange(false)}
                className="flex flex-col gap-6"
            >
                {({ errors, processing }) => (
                    <>
                        <input type="hidden" name="page" value={context.page} />
                        <input
                            type="hidden"
                            name="viewport"
                            value={context.viewport}
                        />
                        <input
                            type="hidden"
                            name="installed"
                            value={context.installed ? '1' : '0'}
                        />

                        <FormField
                            label="Cosa è successo?"
                            error={errors.message}
                            labelClassName={labelClassName}
                            counter={
                                length > MESSAGE_MAX_LENGTH * 0.8
                                    ? { length, max: MESSAGE_MAX_LENGTH }
                                    : undefined
                            }
                        >
                            {({ id, describedBy }) => (
                                <Textarea
                                    id={id}
                                    name="message"
                                    required
                                    rows={5}
                                    maxLength={MESSAGE_MAX_LENGTH}
                                    aria-describedby={describedBy}
                                    aria-invalid={!!errors.message}
                                    onChange={(event) =>
                                        setLength(event.target.value.length)
                                    }
                                    placeholder="Per esempio: ho premuto «Prenota» e non è successo niente."
                                    className="min-h-32 resize-y rounded-[14px] border-input bg-card px-4 py-3.5 text-[17px] leading-5.5 focus-visible:border-brand focus-visible:ring-0 md:text-[17px]"
                                />
                            )}
                        </FormField>

                        <div className="flex flex-col gap-3">
                            <span className={labelClassName}>
                                Screenshot{' '}
                                <span className="font-normal text-muted-foreground">
                                    (facoltativo)
                                </span>
                            </span>
                            <input
                                ref={fileInput}
                                id="problem-screenshot"
                                type="file"
                                name="screenshot"
                                accept="image/jpeg,image/png"
                                className="peer sr-only"
                                onChange={(event) =>
                                    setFileName(
                                        event.target.files?.[0]?.name ?? null,
                                    )
                                }
                            />
                            {fileName ? (
                                <div
                                    className={cn(
                                        fileRowClassName,
                                        'pr-1.5 shadow-[inset_0_0_0_1.5px_var(--brand)]',
                                    )}
                                >
                                    <ImagePlus
                                        aria-hidden="true"
                                        className="size-5 shrink-0 text-brand"
                                    />
                                    <span className="min-w-0 flex-1 truncate">
                                        {fileName}
                                    </span>
                                    <button
                                        type="button"
                                        aria-label="Togli lo screenshot"
                                        onClick={clearFile}
                                        className="group flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                    >
                                        <span className="flex size-8 items-center justify-center rounded-full bg-[#2a2a2a] group-hover:bg-[#3a3a3a]">
                                            <X
                                                aria-hidden="true"
                                                className="size-4"
                                                strokeWidth={2.5}
                                            />
                                        </span>
                                    </button>
                                </div>
                            ) : (
                                <label
                                    htmlFor="problem-screenshot"
                                    className={cn(
                                        fileRowClassName,
                                        'cursor-pointer peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 hover:bg-foreground/5',
                                    )}
                                >
                                    <ImagePlus
                                        aria-hidden="true"
                                        className="size-5 shrink-0 text-brand"
                                    />
                                    <span className="flex-1">
                                        Aggiungi uno screenshot
                                    </span>
                                    <ChevronRight
                                        aria-hidden="true"
                                        className="size-4 shrink-0 text-muted-foreground"
                                    />
                                </label>
                            )}
                            {errors.screenshot && (
                                <p className="text-sm text-destructive">
                                    {errors.screenshot}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col gap-3 pt-2 md:gap-2.5 md:pt-0">
                            <button
                                type="submit"
                                disabled={processing}
                                className={cn(brandFilledClassName, 'gap-2')}
                            >
                                {processing && <Spinner />}
                                Invia
                            </button>
                            <DialogPrimitive.Close
                                type="button"
                                className={darkSecondaryButtonClassName}
                            >
                                Annulla
                            </DialogPrimitive.Close>
                        </div>
                    </>
                )}
            </Form>
        </DarkDialog>
    );
}
