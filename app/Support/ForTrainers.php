<?php

namespace App\Support;

/**
 * The words of "Per i personal trainer" (/per-i-personal-trainer): what
 * MioPersonal does for a trainer. Only what the site really does, in the same
 * words as HowItWorks where they meet. The questions are shown on the page and
 * repeated in its FAQPage JSON-LD.
 */
final class ForTrainers
{
    public const SUMMARY = 'Un profilo verificato per farti trovare da nuovi clienti nella tua città o online, e un’agenda che gestisce prenotazioni, clienti e pacchetti. Gratis durante la beta.';

    /**
     * @return list<array{question: string, answer: string}>
     */
    public static function faq(): array
    {
        return [
            [
                'question' => 'Quanto costa MioPersonal per un personal trainer?',
                'answer' => 'Durante la beta l’iscrizione e l’uso sono gratuiti. MioPersonal non incassa pagamenti: il cliente paga la seduta direttamente a te, nei modi che concordate.',
            ],
            [
                'question' => 'Come viene verificato il mio profilo?',
                'answer' => 'Prima della pubblicazione il team di MioPersonal controlla le informazioni del profilo e gli eventuali attestati e certificazioni caricati, e può chiederti delle modifiche. Nella ricerca compaiono solo i trainer approvati.',
            ],
            [
                'question' => 'Come mi trovano i nuovi clienti?',
                'answer' => 'Il tuo profilo compare nella ricerca della tua città, della provincia e della regione, per le discipline che insegni e, se li offri, per l’allenamento a domicilio e online. Nessun trainer paga per comparire più in alto nella ricerca.',
            ],
            [
                'question' => 'Posso usarlo con i clienti che ho già?',
                'answer' => 'Sì: aggiungi i tuoi clienti (anche incollando una lista), segna sedute e pacchetti venduti e invitali con un link personale a prenotare da MioPersonal.',
            ],
            [
                'question' => 'Posso allenare solo online o a domicilio?',
                'answer' => 'Sì: nel profilo scegli dove alleni, in studio, in palestra, a domicilio, all’aperto o online. Chi allena solo online compare nella ricerca di ogni città.',
            ],
            [
                'question' => 'Posso decidere chi mi prenota e quando?',
                'answer' => 'Sì: scegli orari e giorni liberi, fino a quando si può annullare gratis (12, 24 o 48 ore prima), se confermare tu ogni richiesta o usare la conferma automatica, e se accettare nuovi clienti o solo quelli che hai già.',
            ],
            [
                'question' => 'Come faccio a iscrivermi?',
                'answer' => 'Crea il profilo da «Crea il tuo profilo»: discipline, servizi e prezzi, luoghi e orari in cui alleni. Dopo la verifica del team il profilo è online e i clienti possono chiederti una seduta.',
            ],
        ];
    }
}
