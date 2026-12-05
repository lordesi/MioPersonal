<?php

namespace App\Http\Controllers;

use App\Support\ForTrainers;
use App\Support\Seo;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Per i personal trainer": the page that tells a trainer what MioPersonal
 * does for their work (new clients, bookings, calendar, clients), for the
 * searches like "gestionale per personal trainer". The sign-up is
 * /registrazione-trainer, linked from here.
 */
class ForTrainersController extends Controller
{
    public function __invoke(): Response
    {
        $faq = ForTrainers::faq();

        return Inertia::render('public/for-trainers', [
            'summary' => ForTrainers::SUMMARY,
            'faq' => $faq,
            'seo' => Seo::page(
                title: 'App e gestionale per personal trainer',
                description: 'Agenda, prenotazioni online, clienti e pacchetti in un’unica app, con un profilo verificato che ti fa trovare da nuovi clienti. Gratis durante la beta.',
                canonical: route('for-trainers'),
                jsonLd: [
                    Seo::faq($faq),
                    Seo::breadcrumbs(['Home' => route('home'), 'Per i personal trainer' => route('for-trainers')]),
                ],
            ),
        ]);
    }
}
