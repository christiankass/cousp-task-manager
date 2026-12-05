<?php

namespace Tests\Feature\Security;

use App\Console\Commands\AntivirusStatus;
use App\Services\Security\ClamAvScanner;
use Tests\TestCase;

/**
 * Dialogue réel avec ClamAV. Lancé seulement si un ClamAV est joignable, par exemple :
 *   docker run -d -p 3310:3310 clamav/clamav:1.4
 *   CLAMAV_TEST_HOST=127.0.0.1 php artisan test --filter=ClamAvScannerTest
 */
class ClamAvScannerTest extends TestCase
{
    private function scanner(int $port = 3310): ClamAvScanner
    {
        $host = getenv('CLAMAV_TEST_HOST');
        if (! $host) {
            $this->markTestSkipped('CLAMAV_TEST_HOST non défini : pas de ClamAV pour ce test.');
        }

        return new ClamAvScanner($host, $port, 10);
    }

    private function stream(string $content)
    {
        $stream = fopen('php://memory', 'r+');
        fwrite($stream, $content);
        rewind($stream);

        return $stream;
    }

    public function test_detects_the_eicar_test_file_and_accepts_clean_content(): void
    {
        $scanner = $this->scanner();

        $this->assertTrue($scanner->ping());
        $this->assertStringStartsWith('ClamAV', (string) $scanner->version());

        $result = $scanner->scanStream($this->stream(AntivirusStatus::EICAR));
        $this->assertTrue($result->isInfected());
        $this->assertStringContainsString('Eicar', (string) $result->detail);

        // Gros fichier sain, envoyé en plusieurs morceaux.
        $this->assertTrue($scanner->scanStream($this->stream(str_repeat("Rapport de situation\n", 200000)))->isClean());

        $path = tempnam(sys_get_temp_dir(), 'eicar');
        file_put_contents($path, AntivirusStatus::EICAR);
        $this->assertTrue($scanner->scanFile($path)->isInfected());
        unlink($path);
    }

    public function test_unreachable_antivirus_is_reported_as_unavailable(): void
    {
        $scanner = $this->scanner(1);

        $this->assertFalse($scanner->ping());
        $this->assertSame('unavailable', $scanner->scanStream($this->stream('contenu'))->status);
    }
}
