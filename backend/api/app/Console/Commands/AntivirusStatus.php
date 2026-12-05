<?php

namespace App\Console\Commands;

use App\Services\Security\VirusScanner;
use Illuminate\Console\Command;

/** Vérifie que l'antivirus répond et détecte bien un virus de test (fichier EICAR, inoffensif). */
class AntivirusStatus extends Command
{
    protected $signature = 'antivirus:status';

    protected $description = 'Vérifie que l\'antivirus (ClamAV) fonctionne';

    /** Fichier de test standard EICAR : reconnu comme virus par tous les antivirus, mais totalement inoffensif. */
    public const EICAR = 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

    public function handle(VirusScanner $scanner): int
    {
        if (! config('cousp.antivirus.enabled')) {
            $this->warn('Analyse antivirus désactivée (ANTIVIRUS_ENABLED=false) : les fichiers ne sont pas analysés.');

            return self::FAILURE;
        }

        $version = $scanner->version();
        if (! $version) {
            $this->error('L\'antivirus ne répond pas ('.config('cousp.antivirus.host').':'.config('cousp.antivirus.port').'). Au premier démarrage, il lui faut quelques minutes.');

            return self::FAILURE;
        }
        $this->info('Antivirus : '.$version);

        $stream = fopen('php://memory', 'r+');
        fwrite($stream, self::EICAR);
        rewind($stream);
        $result = $scanner->scanStream($stream);
        fclose($stream);

        if (! $result->isInfected()) {
            $this->error('Le fichier de test EICAR n\'a pas été détecté ('.$result->status.' '.$result->detail.').');

            return self::FAILURE;
        }
        $this->info('Fichier de test EICAR détecté ('.$result->detail.') : l\'antivirus fonctionne.');

        return self::SUCCESS;
    }
}
