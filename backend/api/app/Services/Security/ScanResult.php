<?php

namespace App\Services\Security;

/** Résultat de l'analyse antivirus d'un fichier. */
final class ScanResult
{
    public const CLEAN = 'clean';

    public const INFECTED = 'infected';

    /** L'antivirus n'a pas pu analyser le fichier (service arrêté, injoignable, erreur). */
    public const UNAVAILABLE = 'unavailable';

    /** L'analyse est désactivée sur ce serveur (ANTIVIRUS_ENABLED=false). */
    public const DISABLED = 'disabled';

    private function __construct(public readonly string $status, public readonly ?string $detail = null) {}

    public static function clean(): self
    {
        return new self(self::CLEAN);
    }

    public static function infected(string $signature): self
    {
        return new self(self::INFECTED, $signature);
    }

    public static function unavailable(string $reason): self
    {
        return new self(self::UNAVAILABLE, $reason);
    }

    public static function disabled(): self
    {
        return new self(self::DISABLED);
    }

    public function isClean(): bool
    {
        return $this->status === self::CLEAN;
    }

    public function isInfected(): bool
    {
        return $this->status === self::INFECTED;
    }
}
