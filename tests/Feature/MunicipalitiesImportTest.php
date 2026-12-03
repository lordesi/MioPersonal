<?php

namespace Tests\Feature;

use App\Actions\Catalog\ImportMunicipalities;
use App\Actions\Catalog\ImportMunicipalityCoordinates;
use App\Models\City;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

/** `php artisan municipalities:import {file}`: the ISTAT list into `cities`. */
class MunicipalitiesImportTest extends TestCase
{
    use RefreshDatabase;

    /** The header of the ISTAT file: some names go on two lines. */
    private const HEADER = "Codice Regione;\"Codice dell'Unità territoriale sovracomunale \n(valida a fini statistici)\";Codice Provincia (Storico)(1);Progressivo del Comune (2);Codice Comune formato alfanumerico;Denominazione (Italiana e straniera);Denominazione in italiano;Denominazione altra lingua;Codice Ripartizione Geografica;Ripartizione geografica;Denominazione Regione;\"Denominazione dell'Unità territoriale sovracomunale \n(valida a fini statistici)\";Tipologia di Unità territoriale sovracomunale ;Flag Comune capoluogo di provincia/città metropolitana/libero consorzio;Sigla automobilistica";

    /**
     * A small ISTAT-like file, in Windows-1252 with ";" as ISTAT gives it.
     *
     * @param  list<array{string, string, string, string, string, string}>  $rows  code, name, region, province, plate, capital
     */
    private function istatFile(array $rows, string $encoding = 'Windows-1252', string $separator = ';'): string
    {
        $lines = [$separator === ';' ? self::HEADER : str_replace(';', ',', self::HEADER)];

        foreach ($rows as [$code, $name, $region, $province, $plate, $capital]) {
            $lines[] = implode($separator, ['03', '016', '016', substr($code, 3), $code, $name, $name, '', '1', 'Nord-ovest', $region, $province, '1', $capital, $plate]);
        }

        $path = tempnam(sys_get_temp_dir(), 'istat');
        file_put_contents($path, mb_convert_encoding(implode("\r\n", $lines)."\r\n", $encoding, 'UTF-8'));

        return $path;
    }

    /** @return list<array{string, string, string, string, string, string}> */
    private function rows(): array
    {
        return [
            ['016024', 'Bergamo', 'Lombardia', 'Bergamo', 'BG', '1'],
            ['016065', 'Castro', 'Lombardia', 'Bergamo', 'BG', '0'],
            ['075020', 'Castro', 'Puglia', 'Lecce', 'LE', '0'],
            ['040012', 'Forlì', 'Emilia-Romagna', 'Forlì-Cesena', 'FC', '1'],
            ['021008', 'Bolzano', 'Trentino-Alto Adige/Südtirol', 'Bolzano/Bozen', 'BZ', '1'],
            ['066049', "L'Aquila", 'Abruzzo', "L'Aquila", 'AQ', '1'],
        ];
    }

    public function test_it_reads_the_istat_file_and_links_the_cities_already_there()
    {
        // A capital saved before the ISTAT list: no code yet.
        $bergamo = City::factory()->create(['name' => 'Bergamo', 'slug' => 'bergamo', 'province_code' => 'BG', 'region' => 'Lombardia', 'lat' => 45.69, 'lng' => 9.67]);

        $this->artisan('municipalities:import', ['file' => $this->istatFile($this->rows())])
            ->expectsOutputToContain('Added 5, updated 1 (of which 1 linked to their ISTAT code), switched off 0.')
            ->assertSuccessful();

        // Same id, slug and coordinates: the trainers who chose it keep it.
        $bergamo->refresh();
        $this->assertSame('016024', $bergamo->istat_code);
        $this->assertSame('bergamo', $bergamo->slug);
        $this->assertSame(45.69, $bergamo->lat);
        $this->assertTrue($bergamo->is_province_capital);

        // Accents read from Windows-1252, Italian names only, zeros kept.
        $forli = City::where('istat_code', '040012')->firstOrFail();
        $this->assertSame('Forlì', $forli->name);
        $this->assertSame('forli', $forli->slug);
        $this->assertSame('Forlì-Cesena', $forli->province_name);
        $bolzano = City::where('istat_code', '021008')->firstOrFail();
        $this->assertSame('Trentino-Alto Adige', $bolzano->region);
        $this->assertSame('Bolzano', $bolzano->province_name);
        $this->assertSame('l-aquila', City::where('istat_code', '066049')->value('slug'));
        $this->assertSame('l aquila', City::where('istat_code', '066049')->value('search_name'));

        // Two municipalities with the same name: the province in both slugs.
        $this->assertSame(['castro-bg', 'castro-le'], City::where('name', 'Castro')->orderBy('slug')->pluck('slug')->all());
    }

    public function test_the_coordinates_fill_the_municipalities_without_and_keep_the_capitals()
    {
        app(ImportMunicipalities::class)($this->istatFile($this->rows()));
        $bergamo = City::where('slug', 'bergamo')->sole();
        $bergamo->update(['lat' => 45.69, 'lng' => 9.67]);

        $file = tempnam(sys_get_temp_dir(), 'coordinates');
        file_put_contents($file, 'istat_code,lat,lng
016065,45.80000,9.98000
016024,1.00000,1.00000
999999,45.00000,9.00000
');

        $this->assertSame(1, app(ImportMunicipalityCoordinates::class)($file));

        $castro = City::where('istat_code', '016065')->sole();
        $this->assertEqualsWithDelta(45.8, $castro->lat, 0.00001);
        $this->assertEqualsWithDelta(9.98, $castro->lng, 0.00001);
        // The capital keeps the coordinates of cities.csv.
        $this->assertEqualsWithDelta(45.69, $bergamo->refresh()->lat, 0.00001);
        // Again: nothing left to fill.
        $this->assertSame(0, app(ImportMunicipalityCoordinates::class)($file));
    }

    public function test_the_coordinates_file_of_the_repository_covers_every_municipality()
    {
        $file = fopen(database_path('data/municipality-coordinates.csv'), 'r');
        $this->assertNotFalse($file);
        fgetcsv($file, escape: '');
        $codes = [];

        while (($line = fgetcsv($file, escape: '')) !== false) {
            $codes[] = $line[0];
            // Inside Italy.
            $this->assertTrue((float) $line[1] > 35 && (float) $line[1] < 47.2 && (float) $line[2] > 6.5 && (float) $line[2] < 18.6, "{$line[0]} is out of Italy");
        }

        app(ImportMunicipalities::class)(database_path('data/istat-comuni.csv'));
        $this->assertSame([], array_values(array_diff(City::query()->whereNotNull('istat_code')->pluck('istat_code')->all(), $codes)));
    }

    public function test_running_it_again_changes_nothing_and_keeps_the_slugs()
    {
        $file = $this->istatFile($this->rows());
        app(ImportMunicipalities::class)($file);
        $before = City::orderBy('id')->get(['id', 'slug', 'istat_code'])->toArray();

        // ISTAT renames a municipality: the name changes, the slug (in the URLs) doesn't.
        $rows = $this->rows();
        $rows[3][1] = 'Forlì Nuova';
        $result = app(ImportMunicipalities::class)($this->istatFile($rows));

        $this->assertSame(['added' => 0, 'updated' => 6, 'linked' => 0, 'switched_off' => 0], $result);
        $this->assertSame($before, City::orderBy('id')->get(['id', 'slug', 'istat_code'])->toArray());
        $this->assertSame('Forlì Nuova', City::where('slug', 'forli')->value('name'));
    }

    public function test_a_merged_municipality_is_switched_off_not_deleted()
    {
        app(ImportMunicipalities::class)($this->istatFile($this->rows()));
        $rows = $this->rows();
        // Castro (LE) merged into another municipality: gone from the new list.
        unset($rows[2]);

        // One of six is more than 5%: it looks like a wrong file, it asks to force it.
        try {
            app(ImportMunicipalities::class)($this->istatFile(array_values($rows)));
            $this->fail('A file that switches off many municipalities needs --force.');
        } catch (RuntimeException $problem) {
            $this->assertStringContainsString('--force', $problem->getMessage());
        }
        $this->assertTrue(City::where('slug', 'castro-le')->value('is_active'));

        $this->artisan('municipalities:import', ['file' => $this->istatFile(array_values($rows)), '--force' => true])->assertSuccessful();

        $castro = City::where('slug', 'castro-le')->firstOrFail();
        $this->assertFalse($castro->is_active);
        $this->get(route('trainers.search', 'castro-le'))->assertNotFound();

        // Back in a later list: active again.
        app(ImportMunicipalities::class)($this->istatFile($this->rows()));
        $this->assertTrue($castro->refresh()->is_active);
    }

    public function test_a_copy_saved_as_utf8_with_commas_works_too()
    {
        app(ImportMunicipalities::class)($this->istatFile($this->rows(), 'UTF-8', ','));

        $this->assertSame('Forlì', City::where('istat_code', '040012')->value('name'));
        $this->assertSame(6, City::count());
    }

    public function test_a_wrong_file_stops_before_changing_anything()
    {
        $path = tempnam(sys_get_temp_dir(), 'istat');
        file_put_contents($path, "nome;provincia\nBergamo;BG\n");

        $this->artisan('municipalities:import', ['file' => $path])
            ->expectsOutputToContain('Columns missing from the file')
            ->assertFailed();
        $this->artisan('municipalities:import', ['file' => $path.'-missing'])->assertFailed();

        $this->assertSame(0, City::count());
    }

    public function test_the_whole_istat_list_links_every_provincial_capital()
    {
        $this->seed(CatalogSeeder::class);
        $capitals = City::orderBy('id')->pluck('slug', 'id')->all();

        $result = app(ImportMunicipalities::class)(database_path('data/istat-comuni.csv'));

        $this->assertGreaterThan(7800, City::active()->count());
        $this->assertSame(109, $result['updated']);
        $this->assertSame(109, City::where('is_province_capital', true)->count());
        // The capitals keep id and slug: nobody's choice changes.
        $this->assertSame($capitals, City::whereIn('id', array_keys($capitals))->orderBy('id')->pluck('slug', 'id')->all());
        $this->assertSame(City::count(), City::distinct()->count('slug'));
    }
}
