<?php

namespace App\Services\Security;

use Illuminate\Support\Facades\Log;

/**
 * Client du service ClamAV (clamd) par le réseau, avec le protocole INSTREAM :
 * le fichier est envoyé par morceaux, ClamAV répond « OK » ou « <nom du virus> FOUND ».
 * Aucune extension PHP n'est nécessaire et le fichier ne quitte pas le serveur.
 */
class ClamAvScanner implements VirusScanner
{
    private const CHUNK = 65536;

    public function __construct(
        private string $host,
        private int $port,
        private float $timeout,
        private bool $enabled = true,
    ) {}

    public static function fromConfig(): self
    {
        return new self(
            (string) config('cousp.antivirus.host'),
            (int) config('cousp.antivirus.port'),
            (float) config('cousp.antivirus.timeout'),
            (bool) config('cousp.antivirus.enabled'),
        );
    }

    public function scanFile(string $path): ScanResult
    {
        if (! $this->enabled) {
            return ScanResult::disabled();
        }

        $stream = @fopen($path, 'rb');
        if ($stream === false) {
            return ScanResult::unavailable('Fichier illisible');
        }

        try {
            return $this->scanStream($stream);
        } finally {
            fclose($stream);
        }
    }

    public function scanStream($stream): ScanResult
    {
        if (! $this->enabled) {
            return ScanResult::disabled();
        }

        $socket = $this->connect();
        if (is_string($socket)) {
            return ScanResult::unavailable($socket);
        }

        try {
            $this->write($socket, "zINSTREAM\0");
            while (! feof($stream)) {
                $chunk = fread($stream, self::CHUNK);
                if ($chunk === false) {
                    return ScanResult::unavailable('Lecture du fichier impossible');
                }
                if ($chunk === '') {
                    continue;
                }
                $this->write($socket, pack('N', strlen($chunk)).$chunk);
            }
            $this->write($socket, pack('N', 0));

            return $this->parse($this->readReply($socket));
        } catch (\RuntimeException $e) {
            // ClamAV peut couper la connexion en cours d'envoi (fichier trop gros) : on lit sa réponse si elle existe.
            $reply = @stream_get_contents($socket);

            return $reply ? $this->parse($reply) : $this->unavailable($e->getMessage());
        } finally {
            fclose($socket);
        }
    }

    public function ping(): bool
    {
        return $this->command("zPING\0") === 'PONG';
    }

    public function version(): ?string
    {
        return $this->command("zVERSION\0");
    }

    private function command(string $command): ?string
    {
        if (! $this->enabled) {
            return null;
        }
        $socket = $this->connect();
        if (is_string($socket)) {
            return null;
        }

        try {
            $this->write($socket, $command);

            return trim($this->readReply($socket));
        } catch (\RuntimeException) {
            return null;
        } finally {
            fclose($socket);
        }
    }

    /** @return resource|string la connexion, ou la raison de l'échec */
    private function connect()
    {
        $socket = @stream_socket_client("tcp://{$this->host}:{$this->port}", $errno, $error, $this->timeout);
        if ($socket === false) {
            return $this->reason("Antivirus injoignable ({$this->host}:{$this->port}) : {$error}");
        }
        stream_set_timeout($socket, (int) ceil($this->timeout));

        return $socket;
    }

    private function write($socket, string $data): void
    {
        $length = strlen($data);
        for ($written = 0; $written < $length; $written += $n) {
            $n = @fwrite($socket, substr($data, $written));
            if ($n === false || $n === 0) {
                throw new \RuntimeException('Connexion à l\'antivirus interrompue');
            }
        }
    }

    private function readReply($socket): string
    {
        $reply = '';
        while (! feof($socket)) {
            $part = fread($socket, 4096);
            if ($part === false || ($part === '' && stream_get_meta_data($socket)['timed_out'])) {
                throw new \RuntimeException('L\'antivirus n\'a pas répondu à temps');
            }
            $reply .= $part;
            if (str_contains($reply, "\0")) {
                break;
            }
        }

        return rtrim($reply, "\0\n");
    }

    private function parse(string $reply): ScanResult
    {
        $reply = trim(rtrim($reply, "\0"));
        // Réponses possibles : « stream: OK », « stream: Eicar-Signature FOUND », « ... ERROR ».
        if (preg_match('/^stream: OK$/', $reply)) {
            return ScanResult::clean();
        }
        if (preg_match('/^stream: (.+) FOUND$/', $reply, $m)) {
            return ScanResult::infected($m[1]);
        }

        return $this->unavailable('Réponse de l\'antivirus : '.($reply ?: 'vide'));
    }

    private function unavailable(string $reason): ScanResult
    {
        return ScanResult::unavailable($this->reason($reason));
    }

    private function reason(string $reason): string
    {
        Log::warning('Antivirus : '.$reason);

        return $reason;
    }
}
