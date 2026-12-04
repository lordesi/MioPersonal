<?php

use App\Actions\Account\DeleteUser;
use App\Actions\Bookings\GenerateSeries;
use App\Actions\Bookings\SendSessionReminders;
use App\Actions\Bookings\SendTrainerDailySummaries;
use App\Actions\Catalog\ImportMunicipalities;
use App\Actions\Catalog\ImportMunicipalityCoordinates;
use App\Actions\GroupSessions\SendGroupSessionReminders;
use App\Actions\Trainer\DeleteTrainerProfile;
use App\Actions\Trainer\RelinkServices;
use App\Actions\Waitlist\Waitlist;
use App\Enums\AdminRole;
use App\Enums\TrainerProfileStatus;
use App\Enums\UserRole;
use App\Jobs\SyncBusyTimesJob;
use App\Jobs\SyncCalendarJob;
use App\Models\AdminActivity;
use App\Models\Booking;
use App\Models\BookingSeries;
use App\Models\ContactMessage;
use App\Models\CookieConsent;
use App\Models\Message;
use App\Models\ProblemReport;
use App\Models\TrainerCalendarConnection;
use App\Models\TrainerPhoto;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\Features;
use App\Support\ResponseTimes;
use App\Support\SafeImage;
use App\Support\Staging;
use App\Support\Stats;
use App\Support\TrainerSlots;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

// The only way to become an admin: run it on the server for an existing account.
// --role: super_admin, admin (default), support or analyst (App\Enums\AdminRole);
// a super admin can change it later from Admin · Impostazioni.
Artisan::command('admin:grant {email} {--role=admin}', function (string $email) {
    $option = $this->option('role');
    $adminRole = is_string($option) ? AdminRole::tryFrom($option) : null;

    if ($adminRole === null) {
        $this->error('Unknown role: use one of '.implode(', ', array_column(AdminRole::cases(), 'value')).'.');

        return 1;
    }

    $user = User::where('email', $email)->first();

    if ($user === null) {
        $this->error("No user with email {$email}: sign up first, then run this again.");

        return 1;
    }

    // /admin asks for the password again (password.confirm): an account made with
    // Google has none and would be locked out.
    if ($user->password === null) {
        $this->error("{$email} has no password (signed up with Google): set one in Impostazioni account, then run this again.");

        return 1;
    }

    $user->role = UserRole::Admin;
    $user->admin_role = $adminRole;
    $user->save();

    AdminActivity::create([
        'admin_id' => null,
        'action' => AdminActivity::GRANTED_FROM_SERVER,
        'subject_type' => $user->getMorphClass(),
        'subject_id' => $user->id,
        'description' => "{$user->name} aggiunto al team dal server come {$adminRole->label()}",
    ]);

    $this->info("{$user->name} can now open /admin as {$adminRole->value}.");

    return 0;
})->purpose('Give an existing user access to the admin panel');

// admin:grant changes only the role: a trainer who becomes admin keeps the
// profile, still in the search. This deletes it; the account and its role stay.
Artisan::command('trainer:delete-profile {email}', function (string $email, DeleteTrainerProfile $deleteProfile) {
    $user = User::where('email', $email)->first();

    if ($user?->trainerProfile === null) {
        $this->error("No trainer profile for {$email}.");

        return 1;
    }

    if (! $this->confirm("Delete the trainer profile of {$user->name} with its services, hours, photos, bookings and reviews? It can't be undone.")) {
        return 1;
    }

    $deleteProfile->handle($user->trainerProfile);

    $this->info("Trainer profile of {$user->name} deleted; the account stays ({$user->role->value}).");

    return 0;
})->purpose('Delete the trainer profile of an account, keeping the account');

// The history collected by App\Support\Stats starts again from zero. The numbers
// read from users and bookings stay: delete the test accounts for those.
// Once on the server, after the services stopped being replaced on every save:
// the bookings, series and packages that lost their service get it back (App\Actions\Trainer\RelinkServices).
Artisan::command('services:relink {--force : Write the changes; without it only counts them}', function (RelinkServices $relink) {
    $write = (bool) $this->option('force');
    $counts = $relink->handle($write);

    $this->info(($write ? 'Relinked' : 'Would relink').": {$counts['relinked']}");
    $this->line("Ambiguous (more services with that name and duration): {$counts['ambiguous']}");
    $this->line("Missing (no service with that name and duration): {$counts['missing']}");

    if (! $write) {
        $this->comment('Dry run: nothing saved. Run again with --force to write.');
    }
})->purpose('Link bookings, series and packages back to their service');

// "Risponde in genere entro 1 ora" on the profiles (App\Support\ResponseTimes).
Artisan::command('trainers:response-times', function () {
    ResponseTimes::refreshAll();
})->purpose('Compute how fast each trainer answers the booking requests');

Schedule::command('trainers:response-times')->dailyAt('04:00');

Artisan::command('stats:reset', function () {
    if (! $this->confirm('Delete all the visits, page views, searches, profile views and activity days collected so far?')) {
        return 1;
    }

    foreach (Stats::HISTORY_TABLES as $table) {
        DB::table($table)->delete();
    }

    $this->info('Statistics reset: they start again from today.');

    return 0;
})->purpose('Delete the history of the statistics to start counting again');

// Time passes and "oggi alle 9" expires: the first free slot of the search is
// computed again every hour. In production the scheduler needs a cron entry
// that runs `php artisan schedule:run` every minute.
Artisan::command('trainers:refresh-slots', function () {
    $count = 0;

    TrainerProfile::where('status', TrainerProfileStatus::Approved)
        ->with('workingHours')
        ->chunkById(100, function ($profiles) use (&$count) {
            foreach ($profiles as $profile) {
                TrainerSlots::refresh($profile);
                $count++;
            }
        });

    $this->info("First free slot updated for {$count} trainers.");
})->purpose('Recompute the first free slot of the approved trainers');

Schedule::command('trainers:refresh-slots')->hourly();

// A request the trainer didn't answer in time becomes "expired" (the slot is
// already free: TrainerSlots ignores pending bookings past `expires_at`).
Artisan::command('bookings:expire', function () {
    $count = 0;

    Booking::query()
        ->overdue()
        ->with('trainerProfile.workingHours')
        ->chunkById(100, function ($bookings) use (&$count) {
            foreach ($bookings as $booking) {
                $booking->expire();
                TrainerSlots::refresh($booking->trainerProfile);
                $count++;
            }
        });

    // "Sposta" proposals the client didn't answer: the old time holds (the new
    // one is already free: TrainerSlots ignores proposals past their expiry).
    $proposals = Booking::query()
        ->whereNotNull('proposed_starts_at')
        ->where('proposal_expires_at', '<=', now())
        ->update(['proposed_starts_at' => null, 'proposal_expires_at' => null]);

    $this->info("{$count} booking requests expired, {$proposals} proposals lapsed.");
})->purpose('Mark the booking requests the trainer did not answer in time as expired');

// A slow run (many requests at once) must not overlap the next one: the same booking expired twice.
Schedule::command('bookings:expire')->everyMinute()->withoutOverlapping();

// The reminders 2 hours before a confirmed session, and an event
// (not while the events are switched off, config/features.php: their pages are a 404).
Artisan::command('bookings:remind', function (SendSessionReminders $reminders, SendGroupSessionReminders $eventReminders) {
    $this->info("{$reminders->handle()} reminders sent.");

    if (Features::events()) {
        $this->info("{$eventReminders->handle()} event reminders sent.");
    }
})->purpose('Remind clients of their next confirmed sessions and events');

Schedule::command('bookings:remind')->everyFiveMinutes()->withoutOverlapping();

// "Domani hai 3 sedute": one push in the evening to each trainer with sessions tomorrow.
Artisan::command('bookings:summary', function (SendTrainerDailySummaries $summaries) {
    $this->info("{$summaries->handle()} trainers told about tomorrow.");
})->purpose('Tell the trainers how many sessions they have tomorrow');

Schedule::command('bookings:summary')->dailyAt(SendTrainerDailySummaries::AT)->timezone(TrainerSlots::TIMEZONE)->withoutOverlapping();

// "Avvisami se si libera": the first ones in line for a free place or slot are told. Most
// of the time it happens at once (a place given back, a booking cancelled); this catches the rest.
Artisan::command('waitlist:notify', function (Waitlist $waitlist) {
    $waitlist->sweep();
    $this->info('Waiting lists checked.');
})->purpose('Tell the people waiting for a place or a slot that it is free');

Schedule::command('waitlist:notify')->everyFiveMinutes()->withoutOverlapping();

// "Sedute fisse": the sessions of every rule are made some weeks ahead, and a date
// that was taken (or closed) is tried again. A cancelled session is never made again.
Artisan::command('bookings:extend-series', function (GenerateSeries $generate) {
    $created = 0;
    $skipped = 0;

    BookingSeries::query()->active()->with(['trainerProfile.user', 'client'])->each(function (BookingSeries $series) use ($generate, &$created, &$skipped) {
        $result = $generate->handle($series);
        $created += $result['created'];
        $skipped += count($result['skipped']);
    });

    $this->info("{$created} sessions made, {$skipped} dates still taken or closed.");
})->purpose('Make the next weeks of the sessions of the "sedute fisse"');

Schedule::command('bookings:extend-series')->dailyAt('03:30')->withoutOverlapping();

// Staging only: the database starts again from the seeders (demo trainers and gyms,
// the demo accounts). Refuses to run anywhere else.
Artisan::command('staging:reset', function () {
    if (! Staging::active()) {
        $this->error('Only on the staging site (APP_ENV=staging): nothing was touched.');

        return 1;
    }

    $this->call('migrate:fresh', ['--seed' => true, '--force' => true]);

    return 0;
})->purpose('Staging only: empty the database and fill it again with the fake data');

// Safety net of "Collega Google Calendar": what the live sync may have missed
// (Google down for longer than the retries, an event deleted by hand) is put right.
Artisan::command('calendar:resync', function () {
    $count = 0;

    TrainerCalendarConnection::query()->whereNull('last_error')->each(function (TrainerCalendarConnection $connection) use (&$count) {
        SyncCalendarJob::dispatch('connection', $connection->id);
        $count++;
    });

    $this->info("{$count} Google calendars queued to be checked.");
})->purpose('Check again the sessions written on the Google calendars of the trainers');

Schedule::command('calendar:resync')->dailyAt('04:30');

// "Blocca gli orari occupati": when the trainers are busy on Google is read
// again often, so a new commitment soon stops being bookable.
Artisan::command('calendar:busy', function () {
    $count = 0;

    TrainerCalendarConnection::query()->whereNotNull('reads_busy_at')->whereNull('last_error')->each(function (TrainerCalendarConnection $connection) use (&$count) {
        SyncBusyTimesJob::dispatch($connection->id);
        $count++;
    });

    $this->info("{$count} Google calendars queued to read the busy times.");
})->purpose('Read again when the trainers are busy on their Google calendars');

Schedule::command('calendar:busy')->everyTenMinutes();

// "Elimina account" and "Cancella dati" of the team: the account is deleted for
// good User::DELETION_GRACE_DAYS later (until then it can be taken back).
Artisan::command('users:purge-deleted', function (DeleteUser $deleteUser) {
    $count = 0;

    User::where('deletion_scheduled_at', '<=', now()->subDays(User::DELETION_GRACE_DAYS))
        ->each(function (User $user) use ($deleteUser, &$count) {
            $deleteUser->handle($user);
            $count++;
        });

    $this->info("{$count} accounts deleted.");
})->purpose('Delete the accounts whose deletion was asked more than 30 days ago');

Schedule::command('users:purge-deleted')->daily();

// The bell of the site shows the latest 30: what is older than 90 days is deleted.
Artisan::command('notifications:prune', function () {
    $count = DB::table('notifications')->where('created_at', '<', now()->subDays(90))->delete();

    $this->info("{$count} old notifications deleted.");
})->purpose('Delete the notifications of the bell older than 90 days');

Schedule::command('notifications:prune')->dailyAt('05:00');

// The privacy policy keeps the cookie choices CookieConsent::RETENTION_MONTHS.
Artisan::command('cookie-consents:prune', function () {
    $count = CookieConsent::query()
        ->where('created_at', '<', now()->subMonths(CookieConsent::RETENTION_MONTHS))
        ->delete();

    $this->info("{$count} old cookie choices deleted.");
})->purpose('Delete the cookie choices older than '.CookieConsent::RETENTION_MONTHS.' months');

Schedule::command('cookie-consents:prune')->dailyAt('05:05');

// Who opened the profiles (App\Support\Stats): only as long as the statistics can show it.
Artisan::command('stats:prune-visitors', function () {
    $before = now(TrainerSlots::TIMEZONE)->subMonths(Stats::VISITORS_RETENTION_MONTHS)->toDateString();
    $count = 0;

    foreach (['trainer_profile_visitors', 'gym_profile_visitors'] as $table) {
        $count += DB::table($table)->where('day', '<', $before)->delete();
    }

    $this->info("{$count} old profile visitors deleted.");
})->purpose('Delete the profile visitors older than '.Stats::VISITORS_RETENTION_MONTHS.' months');

Schedule::command('stats:prune-visitors')->dailyAt('05:25');

// The nightly backup (scripts/backup.sh): database, photos and certificates, encrypted, to
// Backblaze B2. Only on the server; it does nothing until rclone is set up (docs/deploy.md).
// 02:30 UTC: before the automatic reboot of the security updates (03:15) and the
// sessions of the "sedute fisse" (03:30). In the background: the minute tasks don't wait.
Schedule::exec('bash '.escapeshellarg(base_path('scripts/backup.sh')))
    ->dailyAt('02:30')
    ->environments(['production'])
    ->withoutOverlapping(180)
    ->runInBackground()
    ->appendOutputTo(storage_path('logs/backup.log'));

// "I'm alive" to the uptime monitor every minute (App\Console\Commands\MonitorHeartbeat):
// without it for a few minutes, the monitor raises the alarm. In the background: it waits on the network.
Schedule::command('monitor:heartbeat')
    ->everyMinute()
    ->environments(['production'])
    ->withoutOverlapping(5)
    ->runInBackground();

// The messages of the Contatti page ("Admin · Messaggi"): the privacy policy keeps them ContactMessage::RETENTION_MONTHS.
Artisan::command('contact-messages:prune', function () {
    $count = ContactMessage::query()
        ->where('created_at', '<', now()->subMonths(ContactMessage::RETENTION_MONTHS))
        ->delete();

    $this->info("{$count} old contact messages deleted.");
})->purpose('Delete the messages of the Contatti page older than '.ContactMessage::RETENTION_MONTHS.' months');

Schedule::command('contact-messages:prune')->dailyAt('05:20');

// "Segnala un problema": the privacy policy keeps them ProblemReport::RETENTION_DAYS, solved or not.
Artisan::command('problem-reports:prune', function () {
    $count = ProblemReport::purge(ProblemReport::query()->where('created_at', '<', now()->subDays(ProblemReport::RETENTION_DAYS)));

    $this->info("{$count} old problem reports deleted.");
})->purpose('Delete the reports of "Segnala un problema" older than '.ProblemReport::RETENTION_DAYS.' days, with their screenshots');

Schedule::command('problem-reports:prune')->dailyAt('05:10');

// "Messaggi": the photos, the PDFs and the voice messages last Message::ATTACHMENT_DAYS. The file
// is deleted and the path emptied; the text, the kind and the name stay, so
// the chat shows "Foto non più disponibile".
Artisan::command('messages:expire-attachments', function () {
    $count = 0;

    Message::query()
        ->whereNotNull('attachment_path')
        ->where('created_at', '<', now()->subDays(Message::ATTACHMENT_DAYS))
        ->chunkById(200, function ($messages) use (&$count) {
            foreach ($messages as $message) {
                /** @var Message $message */
                Storage::disk(Message::DISK)->delete((string) $message->attachment_path);
                $message->forceFill(['attachment_path' => null])->save();
                $count++;
            }
        });

    $this->info("{$count} attachments expired.");
})->purpose('Delete the photos and PDFs of "Messaggi" older than '.Message::ATTACHMENT_DAYS.' days');

Schedule::command('messages:expire-attachments')->dailyAt('05:15')->withoutOverlapping();

// The lighter copies of the public photos (SafeImage::VARIANTS): made for the
// photos uploaded before them (or whose job failed), a few at a time, and
// deleted when their original is gone (photo replaced or deleted, account closed).
Artisan::command('photos:variants {--limit=200 : Photos done in one run}', function () {
    $made = 0;

    foreach (SafeImage::withoutVariants((int) $this->option('limit')) as $path) {
        try {
            $made += SafeImage::makeVariants($path);
        } catch (Throwable $exception) {
            $this->warn("Skipped {$path}: {$exception->getMessage()}");
        }
    }

    $pruned = SafeImage::pruneVariants();
    $this->info("{$made} copies made, {$pruned} copies without their photo deleted.");

    return 0;
})->purpose('Make the light copies of the photos and delete the orphan ones');
Schedule::command('photos:variants')->hourly()->withoutOverlapping();

// Once, for the photos uploaded before SafeImage: each one is drawn again in
// place, without metadata (GPS position…), upright and at most 2000 px.
Artisan::command('photos:strip-metadata', function () {
    $clean = function (string $disk, string $path): bool {
        $storage = Storage::disk($disk);

        if (! $storage->exists($path)) {
            $this->warn("Missing: {$path}");

            return false;
        }

        try {
            [$contents] = SafeImage::clean((string) $storage->get($path));
        } catch (Throwable $exception) {
            $this->warn("Skipped {$path}: {$exception->getMessage()}");

            return false;
        }

        return $storage->put($path, $contents) !== false;
    };

    $done = 0;

    TrainerPhoto::query()->select(['id', 'path'])->chunkById(100, function ($photos) use ($clean, &$done) {
        foreach ($photos as $photo) {
            $done += (int) $clean(TrainerPhoto::DISK, $photo->path);
        }
    });

    User::query()->whereNotNull('avatar_path')->select(['id', 'avatar_path'])->chunkById(100, function ($users) use ($clean, &$done) {
        foreach ($users as $user) {
            if ($user->avatar_path !== null) {
                $done += (int) $clean(User::AVATAR_DISK, $user->avatar_path);
            }
        }
    });

    $this->info("{$done} photos cleaned.");

    return 0;
})->purpose('Remove metadata (GPS…) from the photos uploaded so far');

// Every Italian municipality from the ISTAT list "Elenco dei comuni italiani" (CSV), downloaded by
// hand from istat.it: see App\Actions\Catalog\ImportMunicipalities. Safe to run again.
Artisan::command('municipalities:import {file : The ISTAT CSV} {--force : Also when many municipalities would be switched off}', function (string $file) {
    try {
        $result = app(ImportMunicipalities::class)($file, (bool) $this->option('force'));
    } catch (RuntimeException $problem) {
        $this->error($problem->getMessage());

        return 1;
    }

    $this->info("Added {$result['added']}, updated {$result['updated']} (of which {$result['linked']} linked to their ISTAT code), switched off {$result['switched_off']}.");

    // The centers of the new ones (database/data/municipality-coordinates.csv).
    $located = app(ImportMunicipalityCoordinates::class)();
    $this->info("Coordinates added to {$located} municipalities.");

    return 0;
})->purpose('Import or update the Italian municipalities from the ISTAT CSV');
