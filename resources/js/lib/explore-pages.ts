/**
 * The pages to explore (home and searches): on phones they keep a tab bar at
 * the bottom (the guest's, the client's or the trainer's) and the top shows
 * neither "Accedi" nor the photo of the account, which are in the bar. Not
 * the pages of a trainer, gym or event: they have their own bar at the bottom.
 */
export const EXPLORE_PAGES = [
    'public/home',
    'public/search',
    'public/gym-search',
    'public/course-search',
    'public/events',
    'public/news',
];

export const isExplorePage = (component: string): boolean =>
    EXPLORE_PAGES.includes(component);
