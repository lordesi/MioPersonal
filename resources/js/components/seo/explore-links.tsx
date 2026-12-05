import { Link } from '@inertiajs/react';
import { useId } from 'react';
import { sectionTitleClassName } from '@/components/mp/page-bits';
import { hoverPrefetch } from '@/lib/prefetch';
import { cn } from '@/lib/utils';

export type ExploreGroup = {
    title: string;
    links: { label: string; href: string }[];
};

/**
 * "Cerca altri personal trainer" at the bottom of the profiles: the indexed
 * searches the trainer is part of (city, disciplines, online, at home), from
 * App\Support\TrainerAreas. Plain links, so people and search engines find
 * the place pages from the profiles.
 */
export default function ExploreLinks({
    title = 'Cerca altri personal trainer',
    groups,
    className,
}: {
    title?: string;
    groups: ExploreGroup[];
    className?: string;
}) {
    const id = useId();

    if (groups.length === 0) {
        return null;
    }

    return (
        <section
            aria-labelledby={id}
            className={cn(
                'flex flex-col gap-4 border-t border-separator pt-8 md:gap-6 md:pt-12',
                className,
            )}
        >
            <h2 id={id} className={sectionTitleClassName}>
                {title}
            </h2>
            {groups.map((group) => (
                <nav
                    key={group.title}
                    aria-label={group.title}
                    className="flex flex-col gap-2.5"
                >
                    <h3 className="text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
                        {group.title}
                    </h3>
                    <ul className="flex flex-wrap gap-2">
                        {group.links.map((link) => (
                            <li key={link.href}>
                                <Link
                                    prefetch={hoverPrefetch}
                                    href={link.href}
                                    className="inline-flex min-h-9 items-center rounded-full border border-separator px-3.5 text-[13px] text-foreground outline-none hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
                                >
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            ))}
        </section>
    );
}
