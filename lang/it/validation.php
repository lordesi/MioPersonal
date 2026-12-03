<?php

/*
| Only the messages used by the app's forms. Anything missing falls back
| to lang/en (APP_FALLBACK_LOCALE), so every rule the app uses is listed here.
*/

return [
    'accepted' => 'Devi accettare :attribute.',
    'array' => 'Controlla il campo :attribute.',
    'between' => [
        'numeric' => 'Il campo :attribute deve essere tra :min e :max.',
        'string' => 'Il campo :attribute deve avere da :min a :max caratteri.',
        'array' => 'Il campo :attribute deve avere da :min a :max elementi.',
    ],
    'boolean' => 'Controlla il campo :attribute.',
    'confirmed' => 'I due campi :attribute non coincidono.',
    'current_password' => 'La password non è corretta.',
    'date' => 'Inserisci una data valida per :attribute.',
    'date_format' => 'Inserisci una data valida per :attribute.',
    'after' => 'Scegli una data successiva per :attribute.',
    'after_or_equal' => 'Scegli una data valida per :attribute.',
    'before' => 'Scegli una data precedente per :attribute.',
    'before_or_equal' => 'Scegli una data valida per :attribute.',
    'different' => 'Il campo :attribute deve essere diverso da :other.',
    'digits' => 'Il campo :attribute deve avere :digits cifre.',
    'email' => 'Inserisci un’email valida, es. nome@esempio.it.',
    'enum' => 'Scegli un valore valido per :attribute.',
    'exists' => 'Scegli un valore valido per :attribute.',
    'file' => 'Il campo :attribute deve essere un file.',
    'image' => 'Il file deve essere un’immagine (JPG o PNG).',
    'in' => 'Scegli una delle opzioni per :attribute.',
    'integer' => 'Il campo :attribute deve essere un numero intero.',
    'max' => [
        'array' => 'Puoi sceglierne al massimo :max.',
        'file' => 'Il file è troppo pesante: massimo :max KB.',
        'numeric' => 'Il campo :attribute può essere al massimo :max.',
        'string' => 'Il campo :attribute può avere al massimo :max caratteri.',
    ],
    'mimes' => 'Formato non supportato: usa :values.',
    'mimetypes' => 'Formato non supportato: usa :values.',
    'min' => [
        'array' => 'Scegline almeno :min.',
        'file' => 'Il file deve pesare almeno :min KB.',
        'numeric' => 'Il campo :attribute deve essere almeno :min.',
        'string' => 'Il campo :attribute deve avere almeno :min caratteri.',
    ],
    'numeric' => 'Il campo :attribute deve essere un numero.',
    'password' => [
        'letters' => 'La password deve contenere almeno una lettera.',
        'mixed' => 'La password deve contenere almeno una maiuscola e una minuscola.',
        'numbers' => 'La password deve contenere almeno un numero.',
        'symbols' => 'La password deve contenere almeno un simbolo.',
        'uncompromised' => 'Questa password è comparsa in una fuga di dati: scegline un\'altra.',
    ],
    'prohibited' => 'Il campo :attribute non è permesso.',
    'regex' => 'Controlla il formato di :attribute.',
    'required' => 'Compila il campo :attribute.',
    'required_if' => 'Compila il campo :attribute.',
    'required_unless' => 'Compila il campo :attribute.',
    'required_with' => 'Compila il campo :attribute.',
    'required_without' => 'Compila il campo :attribute.',
    'size' => [
        'string' => 'Il campo :attribute deve avere :size caratteri.',
    ],
    'string' => 'Il campo :attribute deve essere un testo.',
    'unique' => 'Questo valore è già usato da un altro account.',
    'uploaded' => 'Non siamo riusciti a caricare il file: riprova.',
    'url' => 'Inserisci un link valido.',

    'custom' => [
        'email' => [
            'unique' => 'Esiste già un account con questa email.',
        ],
        'phone' => [
            'regex' => 'Inserisci un cellulare di 10 cifre, es. 347 521 8846.',
        ],
    ],

    'attributes' => [
        'body' => 'messaggio',
        'current_password' => 'password attuale',
        'details' => 'dettagli',
        'email' => 'email',
        'first_name' => 'nome',
        'last_name' => 'cognome',
        'message' => 'messaggio',
        'name' => 'nome',
        'note' => 'nota',
        'password' => 'password',
        'phone' => 'telefono',
        'role' => 'ruolo',
        'screenshot' => 'screenshot',
        'terms' => 'i Termini e l\'Informativa privacy',
        'topic' => 'argomento',
        'username' => 'username',
    ],
];
