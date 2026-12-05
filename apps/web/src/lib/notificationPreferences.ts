/** Préférences de notification renvoyées par GET /notification-preferences. */
export type NotificationChannel = "in_app" | "email" | "push";

export type NotificationPreferences = {
  channels: { key: NotificationChannel; label: string; available: boolean }[];
  types: {
    type: string;
    label: string;
    description: string | null;
    locked: NotificationChannel[];
    channels: Record<NotificationChannel, boolean>;
  }[];
};
