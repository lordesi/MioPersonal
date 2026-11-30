<?php

namespace App\Http\Requests;

use App\Actions\Fortify\CreateNewUser;
use App\Actions\Gym\GymLinks;
use App\Enums\PlaceType;
use App\Enums\TrainerExperience;
use App\Enums\TrainerProfileStatus;
use App\Enums\UserRole;
use App\Models\City;
use App\Models\Discipline;
use App\Models\Goal;
use App\Models\GymProfile;
use App\Models\Service;
use App\Models\TrainerProfile;
use App\Rules\ImagePixels;
use App\Rules\Username;
use App\Rules\WorkingRange;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Steps 2–7 of "Diventa trainer": public profile, disciplines and places,
 * services, hours and rules, certifications. A guest also sends the account
 * (step 1), a client only the trainer terms: everything is checked at once,
 * so the page can show every error.
 */
class TrainerProfileRequest extends FormRequest
{
    /** The options of step 5, as in step-hours.tsx. */
    public const RULE_OPTIONS = [
        'notice_hours' => [2, 6, 12, 24, 48],
        'booking_window_days' => [14, 30, 60, 90],
        'break_minutes' => [0, 15, 30],
        'free_cancellation_hours' => [12, 24, 48],
    ];

    /** "Massimo sedute al giorno"; null = "Nessun limite". */
    public const MAX_SESSIONS_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 10];

    /** Step 3: studios and cities besides the main one. */
    public const MAX_STUDIOS = 3;

    public const MAX_OTHER_CITIES = 2;

    /** Step 3: the goals the trainer works on. */
    public const MAX_GOALS = 3;

    /** Step 6: certifications are optional, at most 3. */
    public const MAX_CERTIFICATIONS = 3;

    /** Step 4: every price (durations, online, first session, packages) up to 10.000 €, in cents. */
    public const MAX_PRICE_CENTS = 1000000;

    /** Step 4: the kinds of session ("Seduta singola", "Calisthenics"…). */
    public const MAX_SESSION_TYPES = 5;

    public const SESSION_NAME_MAX = 60;

    public const MAX_PACKAGES = 3;

    public const NOTE_MAX = 200;

    /** "Cosa è incluso" of a kind of session: at most this many lines. */
    public const INCLUDED_MAX = 6;

    /** One line of "Cosa è incluso". */
    public const INCLUDED_LINE_MAX = 60;

    /**
     * "Instagram": "@giulia.fit", "instagram.com/giulia.fit/" or the full link
     * all become "giulia.fit".
     */
    protected function prepareForValidation(): void
    {
        // The account of a guest: "@Giulia_Fit" is "giulia_fit".
        if ($this->has('username')) {
            $this->merge(['username' => Username::normalize($this->input('username'))]);
        }

        if (! $this->has('instagram')) {
            return;
        }

        $value = trim((string) $this->input('instagram'));
        $value = (string) preg_replace('~^(https?://)?(www\.)?instagr(am\.com|\.am)/~i', '', $value);
        $value = trim(explode('?', $value)[0], "/@ \t");

        $this->merge(['instagram' => $value === '' ? null : $value]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            ...$this->accountRules(),

            // Step 2
            'headline' => ['required', 'string', 'max:60'],
            'bio' => ['required', 'string', 'min:60', 'max:500'],
            'experience' => ['required', Rule::enum(TrainerExperience::class)],
            'instagram' => ['nullable', 'string', 'regex:/^[A-Za-z0-9._]{1,30}$/'],
            // Required, except for a profile that already has one (fixing after "Chiedi modifiche").
            'photo' => [Rule::requiredIf(fn () => $this->user()?->trainerProfile?->portrait === null), 'nullable', 'image', new ImagePixels, 'mimes:jpg,jpeg,png', 'max:5120', 'dimensions:min_width=400,min_height=400'],

            // Step 3
            'disciplines' => ['required', 'array', 'min:1', 'max:'.TrainerProfile::MAX_DISCIPLINES],
            'disciplines.*' => ['string', 'distinct', Rule::exists(Discipline::class, 'slug')->where('is_active', true)],
            'goals' => ['required', 'array', 'min:1', 'max:'.self::MAX_GOALS],
            'goals.*' => ['string', 'distinct', Rule::exists(Goal::class, 'slug')->where('is_active', true)],
            'places' => ['required', 'array', 'min:1'],
            'places.*' => [Rule::enum(PlaceType::class), 'distinct'],
            // "In palestra": gyms of MioPersonal, by id. Each one gets a request (GymLinks).
            'gyms' => ['array', 'max:'.GymLinks::MAX_GYMS_PER_TRAINER],
            'gyms.*' => ['integer', 'distinct', Rule::exists(GymProfile::class, 'id')->where('status', TrainerProfileStatus::Approved->value)],
            'studios' => ['array', 'max:'.self::MAX_STUDIOS],
            'studios.*.name' => ['required', 'string', 'max:100'],
            'studios.*.address' => ['required', 'string', 'max:200'],
            'city' => ['nullable', 'string', Rule::exists(City::class, 'slug')->where('is_active', true)],
            'other_cities' => ['array', 'max:'.self::MAX_OTHER_CITIES],
            'other_cities.*' => ['string', 'distinct', Rule::exists(City::class, 'slug')->where('is_active', true)],

            // Step 4
            ...self::servicesRules(),

            // Step 5
            ...self::availabilityRules(),

            // Step 6: id = a certification already sent, to keep its file.
            // A certification is all or nothing: title, issuer and year (the file is optional).
            'certifications' => ['array', 'max:'.self::MAX_CERTIFICATIONS],
            'certifications.*.id' => ['nullable', 'integer'],
            'certifications.*.title' => ['required', 'string', 'max:150'],
            'certifications.*.issuer' => ['required', 'string', 'max:150'],
            'certifications.*.year' => ['required', 'integer', 'between:1950,'.now()->year],
            'certifications.*.file' => ['nullable', 'file', new ImagePixels, 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            // The ✕ next to a certificate already sent: its file goes.
            'certifications.*.remove_file' => ['nullable', 'boolean'],
        ];
    }

    /**
     * Step 5, also checked by "Disponibilità" (TrainerAvailabilityRequest):
     * hours by day (0 = Monday … 6 = Sunday) and booking rules. The durations
     * come from the prices of step 4.
     *
     * @return array<string, array<mixed>>
     */
    public static function availabilityRules(): array
    {
        return [
            'hours' => ['array:0,1,2,3,4,5,6'],
            'hours.*' => ['array'],
            // A range {start, end} in minutes, 06:00–24:00 on the half hour.
            'hours.*.*' => [new WorkingRange],
            ...array_map(fn (array $options) => ['required', 'integer', Rule::in($options)], self::RULE_OPTIONS),
            'max_sessions_per_day' => ['nullable', 'integer', Rule::in(self::MAX_SESSIONS_OPTIONS)],
            'auto_confirm' => ['required', 'boolean'],
        ];
    }

    /**
     * Step 4 "Servizi e prezzi", also checked by the "Servizi" page
     * (TrainerServicesRequest).
     *
     * @return array<string, array<mixed>>
     */
    public static function servicesRules(): array
    {
        return [
            // One or more kinds of session, each with its own name and a
            // price for each duration the client can choose, and online its own
            // prices for the same durations (optional); a first session
            // (optional, can be free, always "Prima seduta"), packages.
            'sessions' => ['required', 'array', 'min:1', 'max:'.self::MAX_SESSION_TYPES],
            'sessions.*.name' => ['required', 'string', 'max:'.self::SESSION_NAME_MAX, 'distinct:ignore_case'],
            'sessions.*.prices' => ['required', 'array', 'min:1', 'max:'.count(TrainerProfile::SESSION_MINUTES)],
            'sessions.*.prices.*.minutes' => ['required', 'integer', Rule::in(TrainerProfile::SESSION_MINUTES)],
            'sessions.*.prices.*.price_cents' => ['required', 'integer', 'min:100', 'max:'.self::MAX_PRICE_CENTS],
            'sessions.*.note' => ['nullable', 'string', 'max:'.self::NOTE_MAX],
            'sessions.*.included' => ['nullable', 'array', 'max:'.self::INCLUDED_MAX],
            'sessions.*.included.*' => ['required', 'string', 'max:'.self::INCLUDED_LINE_MAX],
            'sessions.*.online_prices' => ['nullable', 'array'],
            'sessions.*.online_prices.*.minutes' => ['required', 'integer', Rule::in(TrainerProfile::SESSION_MINUTES)],
            'sessions.*.online_prices.*.price_cents' => ['required', 'integer', 'min:100', 'max:'.self::MAX_PRICE_CENTS],
            'sessions.*.online_note' => ['nullable', 'string', 'max:'.self::NOTE_MAX],
            // "Invita un amico": the total for 2…N people, for each duration of `prices`.
            'sessions.*.group_prices' => ['nullable', 'array', 'max:'.((Service::MAX_PEOPLE - 1) * count(TrainerProfile::SESSION_MINUTES))],
            'sessions.*.group_prices.*.people' => ['required', 'integer', 'between:2,'.Service::MAX_PEOPLE],
            'sessions.*.group_prices.*.minutes' => ['required', 'integer', Rule::in(TrainerProfile::SESSION_MINUTES)],
            'sessions.*.group_prices.*.price_cents' => ['required', 'integer', 'min:100', 'max:'.self::MAX_PRICE_CENTS],
            'first_session' => ['nullable', 'array'],
            'first_session.minutes' => ['required_with:first_session', 'integer', Rule::in(TrainerProfile::SESSION_MINUTES)],
            'first_session.price_cents' => ['required_with:first_session', 'integer', 'min:0', 'max:'.self::MAX_PRICE_CENTS],
            'first_session.note' => ['nullable', 'string', 'max:'.self::NOTE_MAX],
            'packages' => ['array', 'max:'.self::MAX_PACKAGES],
            'packages.*.sessions' => ['required', 'integer', 'between:2,50'],
            'packages.*.minutes' => ['required', 'integer', Rule::in(TrainerProfile::SESSION_MINUTES)],
            'packages.*.price_cents' => ['required', 'integer', 'min:100', 'max:'.self::MAX_PRICE_CENTS],
            'packages.*.note' => ['nullable', 'string', 'max:'.self::NOTE_MAX],
        ];
    }

    /**
     * The messages of servicesRules().
     *
     * @return array<string, string>
     */
    public static function servicesMessages(): array
    {
        return [
            'sessions.required' => 'Aggiungi almeno un servizio con una durata e il suo prezzo.',
            'sessions.min' => 'Aggiungi almeno un servizio con una durata e il suo prezzo.',
            'sessions.array' => 'Aggiungi almeno un servizio con una durata e il suo prezzo.',
            'sessions.max' => 'Puoi aggiungere al massimo '.self::MAX_SESSION_TYPES.' tipi di seduta.',
            'sessions.*.name.required' => 'Scrivi il nome di ogni servizio.',
            'sessions.*.name.max' => 'Il nome di un servizio può avere al massimo '.self::SESSION_NAME_MAX.' caratteri.',
            'sessions.*.name.distinct' => 'Due servizi non possono avere lo stesso nome.',
            'sessions.*.name.*' => 'Scrivi il nome di ogni servizio.',
            'sessions.*.prices.required' => 'Scegli almeno una durata per ogni servizio e scrivi il suo prezzo.',
            'sessions.*.prices.min' => 'Scegli almeno una durata per ogni servizio e scrivi il suo prezzo.',
            'sessions.*.prices.array' => 'Scegli le durate tra quelle proposte.',
            'sessions.*.prices.max' => 'Scegli le durate tra quelle proposte.',
            'sessions.*.prices.*.minutes.*' => 'Scegli le durate tra quelle proposte.',
            'sessions.*.prices.*.price_cents.*' => 'Il prezzo di ogni durata deve essere tra 1 e 10.000 €.',
            'sessions.*.online_prices.array' => 'Scrivi un prezzo online per ogni durata del servizio.',
            'sessions.*.online_prices.*.minutes.*' => 'Scegli le durate tra quelle proposte.',
            'sessions.*.online_prices.*.price_cents.*' => 'Il prezzo online di ogni durata deve essere tra 1 e 10.000 €.',
            'sessions.*.group_prices.array' => 'Scrivi un prezzo per ogni numero di persone e ogni durata.',
            'sessions.*.group_prices.max' => 'Al massimo '.Service::MAX_PEOPLE.' persone per seduta.',
            'sessions.*.group_prices.*.people.*' => 'Una seduta può essere da 2 a '.Service::MAX_PEOPLE.' persone.',
            'sessions.*.group_prices.*.minutes.*' => 'Scegli le durate tra quelle proposte.',
            'sessions.*.group_prices.*.price_cents.*' => 'Il prezzo per più persone deve essere tra 1 e 10.000 €.',
            'first_session.minutes.*' => 'Scegli la durata della prima seduta.',
            'first_session.price_cents.*' => 'Il prezzo della prima seduta deve essere tra 0 (gratis) e 10.000 €.',
            'packages.max' => 'Puoi aggiungere al massimo 3 pacchetti.',
            'packages.*.sessions.*' => 'Un pacchetto deve avere da 2 a 50 sedute.',
            'packages.*.minutes.*' => 'Scegli la durata delle sedute del pacchetto.',
            'packages.*.price_cents.*' => 'Il prezzo di un pacchetto deve essere tra 1 e 10.000 €.',
            'sessions.*.note.max' => 'Le note possono avere al massimo 200 caratteri.',
            'sessions.*.included.max' => 'In «Cosa è incluso» puoi scrivere al massimo '.self::INCLUDED_MAX.' voci.',
            'sessions.*.included.*.max' => 'Ogni voce di «Cosa è incluso» può avere al massimo '.self::INCLUDED_LINE_MAX.' caratteri.',
            'sessions.*.included.*.*' => 'Scrivi ogni voce di «Cosa è incluso».',
            'sessions.*.online_note.max' => 'Le note possono avere al massimo 200 caratteri.',
            'first_session.note.max' => 'Le note possono avere al massimo 200 caratteri.',
            'packages.*.note.max' => 'Le note possono avere al massimo 200 caratteri.',
        ];
    }

    /**
     * The checks of the kinds of session that the rules can't do: not
     * "Prima seduta", each duration once, online prices for the same durations.
     *
     * @param  array<array-key, mixed>  $sessions
     */
    public static function checkSessions(Validator $validator, array $sessions): void
    {
        foreach ($sessions as $index => $session) {
            // Not a list of fields: servicesRules() already said it.
            if (! is_array($session)) {
                continue;
            }

            // "Prima seduta" is the first session, not a kind of session.
            if (is_string($session['name'] ?? null) && mb_strtolower(trim($session['name'])) === mb_strtolower(Service::FIRST_SESSION_NAME)) {
                $validator->errors()->add("sessions.{$index}.name", '«'.Service::FIRST_SESSION_NAME.'» è già il nome della prima seduta: scegline un altro.');
            }

            $prices = self::durations($session['prices'] ?? []);

            // Each duration once in a kind of session (two kinds may share it).
            if (count($prices) !== count(array_unique($prices))) {
                $validator->errors()->add("sessions.{$index}.prices", 'Ogni durata può comparire una sola volta per servizio.');
            }

            // Online prices: one for each duration of the same kind, no more, no less.
            if (filled($session['online_prices'] ?? null) && self::durations($session['online_prices']) !== $prices) {
                $validator->errors()->add("sessions.{$index}.online_prices", 'Scrivi un prezzo online per ogni durata del servizio.');
            }

            if (filled($session['group_prices'] ?? null) && ! self::isGroupGrid($session['group_prices'], $prices)) {
                $validator->errors()->add("sessions.{$index}.group_prices", 'Scrivi un prezzo per ogni numero di persone e ogni durata.');
            }
        }
    }

    /**
     * "Invita un amico": a price for each number of people from 2 up to the
     * highest, and for each duration of the kind of session, each once.
     *
     * @param  list<int>  $durations  the durations of the kind of session, sorted
     */
    private static function isGroupGrid(mixed $groupPrices, array $durations): bool
    {
        $cells = [];

        foreach (array_values((array) $groupPrices) as $price) {
            if (! is_array($price)) {
                return false;
            }

            $cells[] = ((int) ($price['people'] ?? 0)).':'.((int) ($price['minutes'] ?? 0));
        }

        $people = array_map(fn (string $cell) => (int) explode(':', $cell)[0], $cells);
        $max = $people === [] ? 1 : max($people);
        $expected = [];

        for ($count = 2; $count <= $max; $count++) {
            foreach ($durations as $minutes) {
                $expected[] = "{$count}:{$minutes}";
            }
        }

        sort($cells);
        sort($expected);

        return $cells === $expected;
    }

    /**
     * The messages of availabilityRules().
     *
     * @return array<string, string>
     */
    public static function availabilityMessages(): array
    {
        return [
            'hours.*' => WorkingRange::MESSAGE,
            'hours.*.*' => WorkingRange::MESSAGE,
            'notice_hours.*' => 'Scegli il preavviso minimo tra le opzioni.',
            'booking_window_days.*' => 'Scegli fino a quando si può prenotare.',
            'break_minutes.*' => 'Scegli la pausa tra due sedute.',
            'max_sessions_per_day.*' => 'Scegli il massimo di sedute al giorno.',
            'free_cancellation_hours.*' => 'Scegli fino a quando si può cancellare.',
        ];
    }

    /**
     * A guest creates the account too; a client accepts the trainer terms;
     * a trainer who fixes the profile sends only the profile.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    private function accountRules(): array
    {
        $user = $this->user();

        return match ($user?->role) {
            null => app(CreateNewUser::class)->rules(),
            UserRole::Client => ['terms' => ['accepted']],
            default => [],
        };
    }

    /**
     * @return list<\Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                // Each check only with its fields: "Continua" checks one step (TrainerRegistrationStepRequest).
                $rules = $this->rules();
                $places = (array) $this->input('places', []);

                if (isset($rules['places'])) {
                    if (in_array(PlaceType::Studio->value, $places, true) && $this->input('studios', []) === []) {
                        $validator->errors()->add('studios', 'Aggiungi almeno uno studio con nome e indirizzo.');
                    }

                    if (in_array(PlaceType::Gym->value, $places, true) && $this->input('gyms', []) === []) {
                        $validator->errors()->add('gyms', 'Scegli almeno una palestra in cui alleni.');
                    }

                    // Online-only trainers don't need a city.
                    if (array_diff($places, [PlaceType::Online->value]) !== [] && ! $this->filled('city')) {
                        $validator->errors()->add('city', 'Scegli la tua città principale.');
                    }
                }

                // With the hours (the registration, not "Modifica profilo"): at least one
                // open hour, or nobody could book. "Disponibilità" can close them all later.
                if (isset($rules['hours']) && collect((array) $this->input('hours', []))->flatten()->isEmpty()) {
                    $validator->errors()->add('hours', 'Apri almeno un’ora nella settimana.');
                }

                if (isset($rules['sessions'])) {
                    self::checkSessions($validator, (array) $this->input('sessions', []));
                }
            },
        ];
    }

    /**
     * The durations of a list of prices, shortest first: [{minutes: 90}, {minutes: 60}] → [60, 90].
     *
     * @return list<int>
     */
    private static function durations(mixed $prices): array
    {
        $minutes = array_map(
            fn (mixed $price) => is_array($price) ? (int) ($price['minutes'] ?? 0) : 0,
            array_values((array) $prices),
        );
        sort($minutes);

        return $minutes;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'headline.required' => 'Scrivi il titolo del profilo.',
            'headline.max' => 'Il titolo può avere al massimo 60 caratteri.',
            'bio.required' => 'Scrivi chi sei e come lavori.',
            'bio.min' => 'La presentazione deve avere almeno 60 caratteri.',
            'bio.max' => 'La presentazione può avere al massimo 500 caratteri.',
            'experience.*' => 'Scegli gli anni di esperienza.',
            'instagram.*' => 'Scrivi il nome del profilo Instagram, es. giulia.fit.',
            'photo.required' => 'Carica una foto del profilo.',
            'photo.image' => 'La foto deve essere un’immagine JPG o PNG.',
            'photo.mimes' => 'La foto deve essere un’immagine JPG o PNG.',
            'photo.max' => 'La foto può pesare al massimo 5 MB.',
            'photo.dimensions' => 'La foto deve essere almeno 400 × 400 px.',
            'photo.uploaded' => 'Non siamo riusciti a caricare la foto: riprova.',
            'disciplines.required' => 'Scegli almeno una disciplina.',
            'disciplines.min' => 'Scegli almeno una disciplina.',
            'disciplines.max' => 'Puoi scegliere al massimo 5 discipline.',
            'disciplines.*.*' => 'Una delle discipline scelte non è più disponibile.',
            'goals.required' => 'Scegli almeno un obiettivo.',
            'goals.min' => 'Scegli almeno un obiettivo.',
            'goals.max' => 'Puoi scegliere al massimo 3 obiettivi.',
            'goals.*.*' => 'Scegli gli obiettivi tra quelli proposti.',
            'places.required' => 'Scegli almeno un luogo in cui alleni.',
            'places.min' => 'Scegli almeno un luogo in cui alleni.',
            'places.*.*' => 'Scegli i luoghi tra quelli proposti.',
            'gyms.max' => 'Puoi scegliere al massimo '.GymLinks::MAX_GYMS_PER_TRAINER.' palestre.',
            'gyms.*.*' => 'Una delle palestre scelte non è più disponibile.',
            'studios.max' => 'Puoi indicare al massimo 3 studi privati.',
            'studios.*.name.required' => 'Scrivi il nome di ogni studio.',
            'studios.*.address.required' => 'Scrivi l’indirizzo di ogni studio.',
            'studios.*.*.max' => 'Il nome o l’indirizzo di uno studio è troppo lungo.',
            'city.exists' => 'La città scelta non è disponibile.',
            'other_cities.max' => 'Puoi aggiungere al massimo 2 altre città.',
            'other_cities.*.*' => 'Una delle altre città non è disponibile.',
            ...self::servicesMessages(),
            ...self::availabilityMessages(),
            'certifications.max' => 'Puoi aggiungere al massimo 3 certificazioni.',
            'certifications.*.title.required' => 'Ogni certificazione deve avere un titolo.',
            'certifications.*.title.max' => 'Il titolo di una certificazione è troppo lungo.',
            'certifications.*.issuer.required' => 'Ogni certificazione deve avere l’ente o la scuola.',
            'certifications.*.issuer.max' => 'Il nome di un ente è troppo lungo.',
            'certifications.*.year.*' => 'Scrivi l’anno con 4 cifre, es. 2020.',
            'certifications.*.file.mimes' => 'Gli attestati devono essere PDF, JPG o PNG.',
            'certifications.*.file.max' => 'Ogni attestato può pesare al massimo 10 MB.',
            'certifications.*.file.uploaded' => 'Non siamo riusciti a caricare un attestato: riprova.',
        ];
    }
}
