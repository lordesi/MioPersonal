<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // IndexNow (App\Support\IndexNow): any random string of 8-128 letters, digits or dashes,
    // e.g. `php -r "echo bin2hex(random_bytes(16));"`. Without it no ping leaves.
    'indexnow' => [
        'key' => env('INDEXNOW_KEY'),
    ],

    // The uptime monitor (docs/deploy.md "Monitoraggio"): `monitor:heartbeat` sends the state of
    // the site to heartbeat_url every minute, and the same token shows the checks of /health.
    // units: the systemd services of the server to report, comma separated. Empty URL = nothing sent.
    'monitor' => [
        'heartbeat_url' => env('MONITOR_HEARTBEAT_URL'),
        'token' => env('MONITOR_TOKEN'),
        'units' => env('MONITOR_UNITS', ''),
    ],

    // Visits to the site: the beacon of lib/cookie-consent.ts (analytics_token, public; only with consent) and the
    // numbers of "Admin · Statistiche" (App\Support\CloudflareAnalytics). See .env.example.
    'cloudflare' => [
        'analytics_token' => env('CLOUDFLARE_ANALYTICS_TOKEN'),
        'site_tag' => env('CLOUDFLARE_SITE_TAG'),
        'account_id' => env('CLOUDFLARE_ACCOUNT_ID'),
        'api_token' => env('CLOUDFLARE_API_TOKEN'),
    ],

    // "Continua con Google" (Laravel Socialite): see "Accesso con Google" in the README.
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI', '/auth/google/callback'),
    ],

    // "Collega Google Calendar" (App\Http\Controllers\TrainerCalendarController::connect): the
    // same Google client as the login, with the Calendar API on and this redirect added to it.
    // GOOGLE_CALENDAR_CLIENT_*: a client of a second Google project, only for Calendar, so its
    // verification (sensitive scopes, the 100-user cap of unverified apps) never touches the login.
    'google-calendar' => [
        'client_id' => env('GOOGLE_CALENDAR_CLIENT_ID') ?: env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CALENDAR_CLIENT_ID') ? env('GOOGLE_CALENDAR_CLIENT_SECRET') : env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_CALENDAR_REDIRECT_URI', '/area-trainer/calendario-google/callback'),
    ],

    // "Collega" the socials of the trainer profile (App\Http\Controllers\TrainerSocialController):
    // each one is off until its client_id is set. See "Collegamento social" in the README.
    'instagram' => [
        'client_id' => env('INSTAGRAM_CLIENT_ID'),
        'client_secret' => env('INSTAGRAM_CLIENT_SECRET'),
        'redirect' => env('INSTAGRAM_REDIRECT_URI', '/social/instagram/callback'),
    ],

    'tiktok' => [
        'client_id' => env('TIKTOK_CLIENT_KEY'),
        'client_secret' => env('TIKTOK_CLIENT_SECRET'),
        'redirect' => env('TIKTOK_REDIRECT_URI', '/social/tiktok/callback'),
    ],

    'facebook' => [
        'client_id' => env('FACEBOOK_CLIENT_ID'),
        'client_secret' => env('FACEBOOK_CLIENT_SECRET'),
        'redirect' => env('FACEBOOK_REDIRECT_URI', '/social/facebook/callback'),
    ],

    // The Google Cloud project of the login can be used, with the YouTube Data API on.
    'youtube' => [
        'client_id' => env('YOUTUBE_CLIENT_ID'),
        'client_secret' => env('YOUTUBE_CLIENT_SECRET'),
        'redirect' => env('YOUTUBE_REDIRECT_URI', '/social/youtube/callback'),
    ],

];
