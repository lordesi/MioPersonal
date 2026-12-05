/**
 * Who runs MioPersonal, as the legal pages (privacy, terms, cookie) show it:
 * one place, so the three pages never disagree. What is still missing (address,
 * DPO…) is left out for now and listed in docs/legale-da-confermare.md.
 */
export const legalContactEmail = 'info@miopersonal.it';

/** The two people who run the project, joint controllers (art. 26 GDPR). */
export const legalOwners = [
    { name: 'Alessandro Pio Siligato', town: 'Bussero (MI)' },
    { name: 'Lorenzo De Simone', town: 'Agrate Brianza (MB)' },
];

export const legalOwnerNames = legalOwners
    .map((owner) => owner.name)
    .join(' e ');

/** "Ultimo aggiornamento" of the three pages, changed together. */
export const legalUpdatedOn = '5 dicembre 2026';
