<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Lien pour choisir un nouveau mot de passe (« mot de passe oublié »). */
class ResetPasswordEmail extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim(config('cousp.web_url'), '/').'/reinitialiser-mot-de-passe?'.http_build_query([
            'token' => $this->token,
            'email' => $notifiable->email,
        ]);

        return (new MailMessage)
            ->subject(__('auth.reset_mail_subject'))
            ->greeting(__('notifications.mail_greeting', ['name' => $notifiable->name]))
            ->line(__('auth.reset_mail_intro'))
            ->action(__('auth.reset_mail_action'), $url)
            ->line(__('auth.reset_mail_expiry', ['minutes' => config('auth.passwords.users.expire')]))
            ->line(__('auth.reset_mail_ignore'));
    }
}
