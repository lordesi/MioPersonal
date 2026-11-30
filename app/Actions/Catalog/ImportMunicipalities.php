<?php

namespace App\Actions\Catalog;

use App\Models\City;
use App\Support\CatalogOptions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * The ISTAT list "Elenco dei comuni italiani" (CSV) into `cities`
 * (https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/).
 * Safe to run again with the same file or a newer one:
 *  - every municipality is matched by its ISTAT code: added or updated;
 *  - a city without a code yet (the capitals saved before the ISTAT list)
 *    gets it when name and province match, and keeps id and slug;
 *  - the slug is chosen once and never changes, so the URLs stay: the
 *    name, or name-province when two municipalities have the same name;
 *  - a municipality missing from the file (merged into another) is switched
 *    off, never deleted: trainers and clients may have chosen it.
 *
 * The file of ISTAT is in Windows-1252 with ";", but a copy saved again as
 * UTF-8 or with "," works too.
 */
final class ImportMunicipalities
{
    /**
     * More switched off than this share of the active municipalities is
     * likely a wrong or cut file: it stops, unless forced.
     */
    public const MAX_SWITCHED_OFF_SHARE = 0.05;

    /** The columns read, by the start of their name in the header (lowercase). */
    private const COLUMNS = [
        'code' => 'codice comune formato alfanumerico',
        'name' => 'denominazione in italiano',
        'region' => 'denominazione regione',
        'province_name' => "denominazione dell'unità territoriale sovracomunale",
        'province_code' => 'sigla automobilistica',
        'capital' => 'flag comune capoluogo',
    ];

    /** Provinces whose ISTAT name reads badly in "Personal trainer in provincia di …". */
    private const PROVINCE_NAMES = ['AO' => 'Aosta'];

    private const CHUNK = 500;

    /**
     * @return array{added: int, updated: int, linked: int, switched_off: int}
     */
    public function __invoke(string $path, bool $force = false): array
    {
        $rows = $this->read($path);

        return DB::transaction(function () use ($rows, $force) {
            $linked = $this->linkExisting($rows);

            /** @var array<string, string> $codes ISTAT code => slug, the municipalities already saved */
            $codes = City::query()->whereNotNull('istat_code')->pluck('slug', 'istat_code')->all();
            $switchedOff = $this->switchOff(array_keys($rows), $force);
            $taken = array_flip(City::query()->pluck('slug')->all());
            $sameName = array_count_values(array_map(fn (array $row) => City::slugFor($row['name']), $rows));
            $now = now();
            $upserts = [];

            foreach ($rows as $code => $row) {
                $slug = $codes[$code] ?? $this->newSlug($row, $sameName, $taken);
                $taken[$slug] = true;

                $upserts[] = [
                    'istat_code' => $code,
                    'name' => $row['name'],
                    'slug' => $slug,
                    'province_code' => $row['province_code'],
                    'province_name' => $row['province_name'],
                    'region' => $row['region'],
                    'search_name' => City::searchName($row['name']),
                    'is_province_capital' => $row['capital'],
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            foreach (array_chunk($upserts, self::CHUNK) as $chunk) {
                // The slug is not in the updated columns: it never changes.
                City::upsert($chunk, ['istat_code'], ['name', 'province_code', 'province_name', 'region', 'search_name', 'is_province_capital', 'is_active', 'updated_at']);
            }

            CatalogOptions::flush();

            $added = count(array_diff_key($rows, $codes));

            return [
                'added' => $added,
                'updated' => count($rows) - $added,
                'linked' => $linked,
                'switched_off' => $switchedOff,
            ];
        });
    }

    /**
     * The municipalities of the file, by ISTAT code.
     *
     * @return array<string, array{name: string, province_code: string, province_name: string, region: string, capital: bool}>
     */
    private function read(string $path): array
    {
        $content = is_file($path) ? file_get_contents($path) : false;

        if ($content === false || $content === '') {
            throw new RuntimeException("Can't read {$path}.");
        }

        // A BOM in front of a UTF-8 file; otherwise the Windows encoding of ISTAT.
        $content = (string) preg_replace('/^\xEF\xBB\xBF/', '', $content);
        if (! mb_check_encoding($content, 'UTF-8')) {
            $content = mb_convert_encoding($content, 'UTF-8', 'Windows-1252');
        }

        // The header has more ";" than "," (the names of its columns have commas too, but fewer).
        $start = substr($content, 0, 2000);
        $separator = substr_count($start, ';') >= substr_count($start, ',') ? ';' : ',';

        $stream = fopen('php://temp', 'r+');
        if ($stream === false) {
            throw new RuntimeException("Can't read {$path}.");
        }
        fwrite($stream, $content);
        rewind($stream);

        $header = fgetcsv($stream, separator: $separator, escape: '') ?: [];
        $columns = $this->columns($header);
        $rows = [];

        while (($line = fgetcsv($stream, separator: $separator, escape: '')) !== false) {
            $code = trim($line[$columns['code']] ?? '');

            // Empty lines and notes at the end of the file.
            if (preg_match('/^\d{1,6}$/', $code) !== 1) {
                continue;
            }

            $code = str_pad($code, 6, '0', STR_PAD_LEFT);
            $provinceCode = strtoupper(trim($line[$columns['province_code']] ?? ''));
            $name = trim($line[$columns['name']] ?? '');

            if ($name === '' || preg_match('/^[A-Z]{2}$/', $provinceCode) !== 1) {
                throw new RuntimeException("{$path}: the municipality {$code} has no name or no province.");
            }

            $rows[$code] = [
                'name' => $name,
                'province_code' => $provinceCode,
                // "Bolzano/Bozen" → "Bolzano": the Italian name only.
                'province_name' => self::PROVINCE_NAMES[$provinceCode] ?? self::italian($line[$columns['province_name']] ?? ''),
                'region' => self::italian($line[$columns['region']] ?? ''),
                'capital' => trim($line[$columns['capital']] ?? '') === '1',
            ];
        }

        fclose($stream);

        if ($rows === []) {
            throw new RuntimeException("{$path}: no municipality found. Is it the ISTAT list \"Elenco dei comuni italiani\"?");
        }

        return $rows;
    }

    /**
     * Where each column is. The names of ISTAT go on more lines: spaces and
     * line breaks count as one space.
     *
     * @param  array<int, string|null>  $header
     * @return array<string, int>
     */
    private function columns(array $header): array
    {
        $names = array_map(fn (?string $name) => mb_strtolower(Str::squish((string) $name)), $header);
        $columns = [];

        foreach (self::COLUMNS as $key => $start) {
            foreach ($names as $index => $name) {
                if (str_starts_with($name, $start)) {
                    $columns[$key] = $index;

                    break;
                }
            }
        }

        $missing = array_diff_key(self::COLUMNS, $columns);
        if ($missing !== []) {
            throw new RuntimeException('Columns missing from the file: "'.implode('", "', $missing).'". Is it the ISTAT list "Elenco dei comuni italiani"?');
        }

        return $columns;
    }

    /** "Valle d'Aosta/Vallée d'Aoste" → "Valle d'Aosta". */
    private static function italian(string $name): string
    {
        return trim(explode('/', $name)[0]);
    }

    /**
     * The cities saved without an ISTAT code (the capitals of cities.csv, the
     * ones the team added) get the code of the municipality with the same name
     * in the same province.
     *
     * @param  array<string, array{name: string, province_code: string}>  $rows
     */
    private function linkExisting(array $rows): int
    {
        $withoutCode = City::query()->whereNull('istat_code')->get(['id', 'name', 'province_code']);

        if ($withoutCode->isEmpty()) {
            return 0;
        }

        $byName = [];
        foreach ($rows as $code => $row) {
            $byName[$row['province_code'].'|'.City::searchName($row['name'])] = $code;
        }

        $used = array_flip(City::query()->whereNotNull('istat_code')->pluck('istat_code')->all());
        $linked = 0;

        foreach ($withoutCode as $city) {
            $code = $byName[$city->province_code.'|'.City::searchName($city->name)] ?? null;

            if ($code !== null && ! isset($used[$code])) {
                City::query()->whereKey($city->id)->update(['istat_code' => $code]);
                $used[$code] = true;
                $linked++;
            }
        }

        return $linked;
    }

    /**
     * Switches off the municipalities missing from the file.
     *
     * @param  list<string>  $codes  the ISTAT codes of the file
     */
    private function switchOff(array $codes, bool $force): int
    {
        $missing = City::query()->active()->whereNotNull('istat_code')->whereNotIn('istat_code', $codes)->pluck('id');
        $active = City::query()->active()->whereNotNull('istat_code')->count();

        if (! $force && $active > 0 && $missing->count() > $active * self::MAX_SWITCHED_OFF_SHARE) {
            throw new RuntimeException("The file would switch off {$missing->count()} of {$active} municipalities: is it the whole list? Run again with --force if it is right.");
        }

        foreach ($missing->chunk(self::CHUNK) as $ids) {
            City::query()->whereKey($ids->all())->update(['is_active' => false, 'updated_at' => now()]);
        }

        return $missing->count();
    }

    /**
     * The name, or name-province if another municipality has the same name
     * (in the file, or a slug already taken).
     *
     * @param  array{name: string, province_code: string}  $row
     * @param  array<string, int>  $sameName  slug of the name => municipalities of the file with it
     * @param  array<string, mixed>  $taken
     */
    private function newSlug(array $row, array $sameName, array $taken): string
    {
        $slug = City::slugFor($row['name']);

        if (($sameName[$slug] ?? 0) > 1 || isset($taken[$slug])) {
            $slug .= '-'.strtolower($row['province_code']);
        }

        for ($suffix = 2; isset($taken[$slug]); $suffix++) {
            $slug = preg_replace('/-\d+$/', '', $slug).'-'.$suffix;
        }

        return $slug;
    }
}
