{{-- "Conferma la nuova email", from "Cambia email" in Impostazioni (ConfirmNewEmail). Variables: $name, $url, $validity ("60 minuti") --}}
@extends('mail.layouts.base')

@section('title', 'Conferma la nuova email')
@section('preheader', 'Conferma il nuovo indirizzo con un clic.')
@section('label', 'Nuova email')
@section('footer', 'Hai ricevuto questa email perché il tuo indirizzo è stato indicato come nuova email di un account MioPersonal.')

@section('content')
<h1 class="mp-h1 mp-ink" style="margin:0 0 12px;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.6px;color:#0a0a0a;">{{ filled($name) ? "Ciao {$name}," : 'Ciao,' }}</h1>
<p class="mp-text" style="margin:0;font-size:16px;line-height:25px;color:#3f3f46;">conferma che vuoi usare questo indirizzo per il tuo account MioPersonal. Finché non confermi, resta valido l’indirizzo attuale.</p>

@include('mail.partials.button', ['url' => $url, 'label' => 'Conferma la nuova email'])
@include('mail.partials.note', ['text' => "Il link è valido per {$validity}. Se non l'hai chiesto tu, ignora questa email: non cambia nulla."])
@include('mail.partials.fallback-link', ['url' => $url, 'label' => 'Conferma la nuova email'])
@endsection
