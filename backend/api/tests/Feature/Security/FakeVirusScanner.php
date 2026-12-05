<?php

namespace Tests\Feature\Security;

use App\Services\Security\ScanResult;
use App\Services\Security\VirusScanner;

/** Antivirus simulé : tout fichier contenant « VIRUS » est infecté ; $down simule une panne. */
class FakeVirusScanner implements VirusScanner
{
    public bool $down = false;

    public int $scans = 0;

    public function scanFile(string $path): ScanResult
    {
        return $this->check((string) file_get_contents($path));
    }

    public function scanStream($stream): ScanResult
    {
        return $this->check((string) stream_get_contents($stream));
    }

    public function ping(): bool
    {
        return ! $this->down;
    }

    public function version(): ?string
    {
        return $this->down ? null : 'ClamAV simulé';
    }

    private function check(string $content): ScanResult
    {
        $this->scans++;
        if ($this->down) {
            return ScanResult::unavailable('Antivirus injoignable');
        }

        return str_contains($content, 'VIRUS') ? ScanResult::infected('Test.Virus') : ScanResult::clean();
    }
}
