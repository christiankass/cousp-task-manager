<?php

namespace App\Services\Security;

/**
 * Analyse antivirus des fichiers déposés (cahier des charges : « analyse antivirus
 * des documents téléversés »). L'implémentation par défaut interroge ClamAV.
 */
interface VirusScanner
{
    /** Analyse un fichier local. Ne lève pas d'exception : un problème donne ScanResult::unavailable(). */
    public function scanFile(string $path): ScanResult;

    /** Analyse un flux (fichier déjà stocké sur un disque Laravel). */
    public function scanStream($stream): ScanResult;

    /** true si l'antivirus répond. */
    public function ping(): bool;

    /** Version de l'antivirus et date de sa liste de virus, ou null s'il ne répond pas. */
    public function version(): ?string;
}
