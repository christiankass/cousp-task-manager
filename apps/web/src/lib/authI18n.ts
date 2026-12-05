"use client";

import { useI18n } from "./i18n";

/* ---------- Textes : mot de passe oublié, activation de compte, invitations ---------- */

const fr = {
  forgotLink: "Mot de passe oublié ?",
  forgotTitle: "Mot de passe oublié",
  forgotHint: "Saisissez l'adresse e-mail de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe.",
  sendLink: "Recevoir le lien",
  sending: "Envoi…",
  backToLogin: "Retour à la connexion",
  checkMailbox: "Pensez à regarder aussi dans les courriers indésirables (spam).",
  resetTitle: "Choisir un nouveau mot de passe",
  activateTitle: "Activer mon compte",
  activateHint: "Bienvenue ! Choisissez le mot de passe que vous utiliserez pour vous connecter, sur le site comme sur l'application mobile.",
  newPassword: "Nouveau mot de passe",
  confirmPassword: "Retapez le mot de passe",
  passwordRules: "Au moins 10 caractères, avec une majuscule, une minuscule, un chiffre et un symbole (par exemple ! ou @).",
  mismatch: "Les deux mots de passe ne sont pas identiques.",
  save: "Enregistrer",
  activate: "Activer mon compte",
  goToLogin: "Aller à la connexion",
  badLink: "Ce lien est incomplet. Ouvrez le lien reçu par e-mail en entier, ou refaites une demande.",
  requestNewLink: "Demander un nouveau lien",
  // Page Utilisateurs
  invite: "Inviter une personne",
  inviteTitle: "Inviter une personne",
  inviteHint: "La personne recevra un e-mail avec un lien pour activer son compte et choisir son mot de passe.",
  fullName: "Nom complet",
  phone: "Téléphone (facultatif)",
  language: "Langue des e-mails",
  unit: "Structure (facultatif)",
  role: "Rôle (facultatif)",
  none: "—",
  sendInvite: "Envoyer l'invitation",
  cancel: "Annuler",
  status: "Statut",
  pending: "Invitation en attente",
  active: "Actif",
  suspended: "Suspendu",
  resend: "Renvoyer l'invitation",
  resent: "Invitation renvoyée à",
  invitedTo: "Invitation envoyée à",
  failed: "L'opération a échoué.",
};

type Key = keyof typeof fr;

const en: Record<Key, string> = {
  forgotLink: "Forgot your password?",
  forgotTitle: "Forgot password",
  forgotHint: "Enter the email address of your account. You will receive a link to choose a new password.",
  sendLink: "Send me the link",
  sending: "Sending…",
  backToLogin: "Back to sign in",
  checkMailbox: "Remember to check your spam folder too.",
  resetTitle: "Choose a new password",
  activateTitle: "Activate my account",
  activateHint: "Welcome! Choose the password you will use to sign in, on the website and on the mobile app.",
  newPassword: "New password",
  confirmPassword: "Type the password again",
  passwordRules: "At least 10 characters, with an uppercase letter, a lowercase letter, a number and a symbol (for example ! or @).",
  mismatch: "The two passwords do not match.",
  save: "Save",
  activate: "Activate my account",
  goToLogin: "Go to sign in",
  badLink: "This link is incomplete. Open the full link from the email, or make a new request.",
  requestNewLink: "Request a new link",
  invite: "Invite someone",
  inviteTitle: "Invite someone",
  inviteHint: "They will receive an email with a link to activate their account and choose their password.",
  fullName: "Full name",
  phone: "Phone (optional)",
  language: "Email language",
  unit: "Unit (optional)",
  role: "Role (optional)",
  none: "—",
  sendInvite: "Send invitation",
  cancel: "Cancel",
  status: "Status",
  pending: "Invitation pending",
  active: "Active",
  suspended: "Suspended",
  resend: "Resend invitation",
  resent: "Invitation sent again to",
  invitedTo: "Invitation sent to",
  failed: "The operation failed.",
};

export const ROLE_LABELS: Record<string, { fr: string; en: string }> = {
  agent: { fr: "Agent / Exécutant", en: "Agent" },
  unit_head: { fr: "Chef de service", en: "Head of unit" },
  director: { fr: "Responsable de direction", en: "Director" },
  validator: { fr: "Contrôleur / Validateur", en: "Validator" },
  observer: { fr: "Observateur", en: "Observer" },
  general_coordinator: { fr: "Coordonnateur général", en: "General coordinator" },
  institution_admin: { fr: "Administrateur institutionnel", en: "Institution administrator" },
};

export function useAuthText() {
  const { locale } = useI18n();
  const dict = locale === "en" ? en : fr;
  return { a: (k: Key) => dict[k], locale };
}

/** Envoie un formulaire public (sans connexion) à l'API via le relais Next.js. */
export async function postPublic(action: "forgot" | "reset" | "invitation", payload: unknown, locale: string) {
  const response = await fetch(`/api/auth/password/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept-Language": locale },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  const error = response.ok ? null : body.errors ? (Object.values(body.errors) as string[][]).flat().join(" ") : (body.message as string);
  return { ok: response.ok, message: (body.message as string) ?? "", error };
}
