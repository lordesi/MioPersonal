{{-- "Benvenuto su MioPersonal", once the email is confirmed (App\Notifications\Welcome). Variables: $name, $intro, $button, $url --}}
@extends('mail.layouts.base')

@section('title', 'Benvenuto su MioPersonal')
@section('preheader', 'Il tuo account MioPersonal è attivo.')
@section('label', 'Benvenuto')
@section('footer', 'Hai ricevuto questa email perché hai creato un account su MioPersonal.')

@section('content')
<h1 class="mp-h1 mp-ink" style="margin:0 0 12px;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.6px;color:#0a0a0a;">{{ filled($name) ? "Ciao {$name}, benvenuto!" : 'Ciao, benvenuto!' }}</h1>
<p class="mp-text" style="margin:0;font-size:16px;line-height:25px;color:#3f3f46;">{{ $intro }}</p>

@include('mail.partials.button', ['url' => $url, 'label' => $button])
@include('mail.partials.note', ['text' => 'Attiva le notifiche sul telefono: ti avvisiamo lì di prenotazioni, cambi di orario e messaggi.'])
@endsection
