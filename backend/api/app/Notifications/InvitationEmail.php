<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Message de bienvenue envoyé quand un administrateur ajoute une personne.
 * Avec un jeton : nouveau compte, la personne choisit son mot de passe.
 * Sans jeton : compte déjà existant (ou mot de passe fixé par l'administrateur), simple lien de connexion.
 */
class InvitationEmail extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $institutionName,
        public ?string $inviterName = null,
        public ?string $token = null,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $web = rtrim(config('cousp.web_url'), '/');
        $intro = $this->inviterName
            ? __('auth.invite_mail_intro_by', ['inviter' => $this->inviterName, 'institution' => $this->institutionName])
            : __('auth.invite_mail_intro', ['institution' => $this->institutionName]);

        $mail = (new MailMessage)
            ->subject(__('auth.invite_mail_subject', ['institution' => $this->institutionName]))
            ->greeting(__('notifications.mail_greeting', ['name' => $notifiable->name]))
            ->line($intro);

        if ($this->token === null) {
            return $mail
                ->line(__('auth.invite_mail_existing'))
                ->action(__('auth.invite_mail_login'), $web.'/login');
        }

        $days = max(1, intdiv((int) config('auth.passwords.invitations.expire'), 1440));

        return $mail
            ->line(__('auth.invite_mail_choose'))
            ->action(__('auth.invite_mail_action'), $web.'/activer-compte?'.http_build_query([
                'token' => $this->token,
                'email' => $notifiable->email,
            ]))
            ->line(__('auth.invite_mail_expiry', ['days' => $days]))
            ->line(__('auth.invite_mail_mobile'));
    }
}
