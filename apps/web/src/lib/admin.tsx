"use client";

import type { ReactNode } from "react";
import { useI18n } from "./i18n";
import type { TaskStatus } from "./api";

/* ---------- Textes des menus Documents, Audit et sécurité, Paramètres ---------- */

const fr = {
  // Documents
  docsTitle: "Documents",
  docsIntro:
    "Tous les documents et livrables déposés dans les tâches que vous pouvez consulter. Pour ajouter un document, ouvrez la tâche concernée.",
  search: "Rechercher",
  docsSearchPlaceholder: "Nom du fichier, référence ou intitulé de la tâche",
  fileType: "Type de fichier",
  allFileTypes: "Tous les types",
  cat_pdf: "PDF",
  cat_word: "Texte (Word…)",
  cat_excel: "Tableur (Excel…)",
  cat_presentation: "Présentation",
  cat_image: "Image",
  cat_archive: "Archive (zip)",
  cat_other: "Autre",
  unit: "Structure",
  allUnits: "Toutes les structures",
  taskType: "Type de tâche",
  allTaskTypes: "Tous les types",
  tt_administrative: "Administrative",
  tt_operational: "Opérationnelle",
  from: "Du",
  to: "Au",
  onlyMine: "Seulement ceux que j'ai déposés",
  reset: "Effacer les filtres",
  docsCount: "documents",
  docsSize: "au total",
  file: "Fichier",
  task: "Tâche",
  uploadedBy: "Déposé par",
  uploadedAt: "Le",
  size: "Taille",
  download: "Télécharger",
  noDocs: "Aucun document ne correspond à votre recherche.",
  prevPage: "Précédent",
  nextPage: "Suivant",
  pageOf: "Page {page} sur {last}",

  // Audit
  auditTitle: "Audit et sécurité",
  auditIntro:
    "Qui a fait quoi, et quand. Ce journal ne peut être ni modifié ni effacé, y compris par les administrateurs.",
  tabOverview: "Vue d'ensemble",
  tabJournal: "Journal des actions",
  tabLogins: "Connexions",
  period: "Période",
  last1: "Dernières 24 heures",
  last7: "7 derniers jours",
  last30: "30 derniers jours",
  last90: "90 derniers jours",
  loginsOk: "Connexions réussies",
  loginsFailed: "Connexions échouées",
  activeUsers: "Personnes connectées",
  actionsCount: "Actions enregistrées",
  sensitiveCount: "Actions sensibles",
  failedAccounts: "Comptes avec des échecs de connexion",
  failedAccountsHint: "Plusieurs échecs sur un même compte peuvent signaler un oubli de mot de passe ou une tentative d'intrusion.",
  attempts: "essais",
  attempt: "essai",
  lastAttempt: "dernier essai",
  noFailures: "Aucun échec de connexion sur la période.",
  recentSensitive: "Dernières actions sensibles",
  recentSensitiveHint: "Comptes, rôles, structures, paramètres et sécurité.",
  seeAll: "Tout voir",
  mfaCoverage: "Comptes d'administration protégés par la connexion en deux étapes",
  mfaAllProtected: "Tous les comptes d'administration sont protégés.",
  mfaUnprotected: "Pas encore protégés :",
  module: "Domaine",
  allModules: "Tous les domaines",
  person: "Personne",
  allPeople: "Toutes les personnes",
  onlySensitive: "Seulement les actions sensibles",
  journalSearchPlaceholder: "Action, nom ou adresse e-mail",
  exportXlsx: "Télécharger en Excel",
  date: "Date",
  action: "Action",
  element: "Élément concerné",
  details: "Détails",
  device: "Appareil",
  ip: "Adresse IP",
  system: "Système",
  sensitive: "Sensible",
  before: "Avant",
  after: "Après",
  noLogs: "Aucune action ne correspond à votre recherche.",
  email: "Adresse e-mail",
  result: "Résultat",
  allResults: "Toutes",
  succeeded: "Réussie",
  failed: "Échouée",
  reason: "Motif",
  noLogins: "Aucune connexion ne correspond à votre recherche.",
  openTask: "Ouvrir la tâche",

  // Paramètres
  settingsTitle: "Paramètres",
  settingsIntro: "Réglages propres à votre institution. Chaque modification est inscrite dans le journal d'audit.",
  identity: "Identité de l'institution",
  instName: "Nom",
  instCode: "Code (utilisé à la connexion)",
  instCodeHint: "Le code ne peut pas être modifié ici, car il sert à la connexion.",
  instDescription: "Description",
  timezone: "Fuseau horaire",
  timezoneHint: "Sert à afficher les échéances et à dater les rapports.",
  language: "Langue par défaut",
  lang_fr: "Français",
  lang_en: "Anglais",
  notifTitle: "Notifications et rappels",
  mailNotif: "Envoyer aussi les notifications par e-mail",
  mailUnavailable: "L'envoi d'e-mails n'est pas configuré sur le serveur. Contactez l'équipe informatique pour l'activer.",
  dueSoon: "Prévenir avant l'échéance (en heures)",
  dueSoonHint: "Les personnes chargées d'une tâche reçoivent un rappel lorsque l'échéance approche. Exemple : 24 = la veille, 48 = deux jours avant.",
  securityTitle: "Sécurité",
  mfaEnforce: "Imposer la connexion en deux étapes aux comptes d'administration",
  mfaEnforceHint:
    "Les comptes qui gèrent les utilisateurs, les rôles, les paramètres ou les circuits de validation devront l'activer avant de pouvoir continuer à travailler.",
  mfaForced: "Déjà imposée par le serveur pour toutes les institutions.",
  mfaSelfWarning: "Attention : votre propre compte n'a pas encore la connexion en deux étapes. Après l'enregistrement, vous devrez l'activer.",
  docsSettings: "Documents",
  maxSize: "Taille maximale d'un document (en Mo)",
  maxSizeHint: "Limite du serveur : {max} Mo.",
  save: "Enregistrer",
  saving: "Enregistrement…",
  saved: "Paramètres enregistrés.",
  lastChange: "Dernière modification",
  by: "par",
} as const;

const en: Record<keyof typeof fr, string> = {
  docsTitle: "Documents",
  docsIntro: "All documents and deliverables attached to the tasks you can see. To add a document, open the related task.",
  search: "Search",
  docsSearchPlaceholder: "File name, task reference or title",
  fileType: "File type",
  allFileTypes: "All types",
  cat_pdf: "PDF",
  cat_word: "Text (Word…)",
  cat_excel: "Spreadsheet (Excel…)",
  cat_presentation: "Presentation",
  cat_image: "Image",
  cat_archive: "Archive (zip)",
  cat_other: "Other",
  unit: "Unit",
  allUnits: "All units",
  taskType: "Task type",
  allTaskTypes: "All types",
  tt_administrative: "Administrative",
  tt_operational: "Operational",
  from: "From",
  to: "To",
  onlyMine: "Only the ones I uploaded",
  reset: "Clear filters",
  docsCount: "documents",
  docsSize: "in total",
  file: "File",
  task: "Task",
  uploadedBy: "Uploaded by",
  uploadedAt: "On",
  size: "Size",
  download: "Download",
  noDocs: "No document matches your search.",
  prevPage: "Previous",
  nextPage: "Next",
  pageOf: "Page {page} of {last}",

  auditTitle: "Audit and security",
  auditIntro: "Who did what, and when. This log cannot be changed or erased, not even by administrators.",
  tabOverview: "Overview",
  tabJournal: "Activity log",
  tabLogins: "Sign-ins",
  period: "Period",
  last1: "Last 24 hours",
  last7: "Last 7 days",
  last30: "Last 30 days",
  last90: "Last 90 days",
  loginsOk: "Successful sign-ins",
  loginsFailed: "Failed sign-ins",
  activeUsers: "People signed in",
  actionsCount: "Recorded actions",
  sensitiveCount: "Sensitive actions",
  failedAccounts: "Accounts with failed sign-ins",
  failedAccountsHint: "Several failures on one account can mean a forgotten password or an intrusion attempt.",
  attempts: "attempts",
  attempt: "attempt",
  lastAttempt: "last attempt",
  noFailures: "No failed sign-in over the period.",
  recentSensitive: "Latest sensitive actions",
  recentSensitiveHint: "Accounts, roles, units, settings and security.",
  seeAll: "See all",
  mfaCoverage: "Administration accounts protected by two-step sign-in",
  mfaAllProtected: "All administration accounts are protected.",
  mfaUnprotected: "Not protected yet:",
  module: "Area",
  allModules: "All areas",
  person: "Person",
  allPeople: "Everyone",
  onlySensitive: "Only sensitive actions",
  journalSearchPlaceholder: "Action, name or email",
  exportXlsx: "Download as Excel",
  date: "Date",
  action: "Action",
  element: "Item",
  details: "Details",
  device: "Device",
  ip: "IP address",
  system: "System",
  sensitive: "Sensitive",
  before: "Before",
  after: "After",
  noLogs: "No action matches your search.",
  email: "Email",
  result: "Result",
  allResults: "All",
  succeeded: "Succeeded",
  failed: "Failed",
  reason: "Reason",
  noLogins: "No sign-in matches your search.",
  openTask: "Open task",

  settingsTitle: "Settings",
  settingsIntro: "Settings specific to your institution. Every change is recorded in the audit log.",
  identity: "Institution identity",
  instName: "Name",
  instCode: "Code (used to sign in)",
  instCodeHint: "The code cannot be changed here because it is used to sign in.",
  instDescription: "Description",
  timezone: "Time zone",
  timezoneHint: "Used to show deadlines and to date reports.",
  language: "Default language",
  lang_fr: "French",
  lang_en: "English",
  notifTitle: "Notifications and reminders",
  mailNotif: "Also send notifications by email",
  mailUnavailable: "Email sending is not set up on the server. Ask the IT team to enable it.",
  dueSoon: "Warn before the deadline (hours)",
  dueSoonHint: "People in charge of a task get a reminder when the deadline gets close. Example: 24 = the day before, 48 = two days before.",
  securityTitle: "Security",
  mfaEnforce: "Require two-step sign-in for administration accounts",
  mfaEnforceHint: "Accounts that manage users, roles, settings or approval circuits will have to enable it before they can keep working.",
  mfaForced: "Already required by the server for every institution.",
  mfaSelfWarning: "Warning: your own account does not have two-step sign-in yet. After saving, you will have to enable it.",
  docsSettings: "Documents",
  maxSize: "Maximum document size (MB)",
  maxSizeHint: "Server limit: {max} MB.",
  save: "Save",
  saving: "Saving…",
  saved: "Settings saved.",
  lastChange: "Last change",
  by: "by",
};

export type AKey = keyof typeof fr;

export function useA() {
  const { locale } = useI18n();
  const dict: Record<string, string> = locale === "en" ? en : fr;
  return {
    a: (k: AKey, vars: Record<string, string | number> = {}) => dict[k].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? "")),
    ax: (k: string) => dict[k] ?? k,
  };
}

/* ---------- Types ---------- */

export type DocCategory = "pdf" | "word" | "excel" | "presentation" | "image" | "archive" | "other";

export type DocumentItem = {
  id: string;
  file_name: string;
  category: DocCategory;
  mime_type: string;
  file_size: number;
  uploaded_by: { id: string; name: string } | null;
  created_at: string;
  task: {
    id: string;
    reference: string;
    title: string;
    task_type: "administrative" | "operational";
    status: TaskStatus;
    organization_unit: { id: string; name: string } | null;
  };
};

export type AuditEntry = {
  id: string;
  action: string;
  action_label: string;
  module: string;
  sensitive: boolean;
  user: { id: string; name: string } | null;
  entity_type: string | null;
  entity_type_label: string | null;
  entity_id: string | null;
  entity_label: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  device: string | null;
  created_at: string;
};

export type LoginEntry = {
  id: string;
  email: string;
  user: { id: string; name: string } | null;
  succeeded: boolean;
  failure_reason: string | null;
  failure_reason_label: string | null;
  ip_address: string | null;
  device: string | null;
  created_at: string;
};

export type AuditSummary = {
  days: number;
  logins: { succeeded: number; failed: number; active_users: number };
  actions: number;
  sensitive_actions: number;
  failed_by_account: { email: string; total: number; last_at: string }[];
  recent_sensitive: AuditEntry[];
  mfa: { privileged: number; protected: number; unprotected: { id: string; name: string }[] };
};

export type InstitutionSettingsData = {
  institution: { id: string; name: string; code: string; description: string | null; timezone: string; default_language: "fr" | "en" };
  settings: { mail_notifications: boolean; due_soon_hours: number; mfa_enforce_privileged: boolean; attachments_max_mb: number };
  limits: { mail_available: boolean; mfa_forced_by_server: boolean; attachments_max_mb: number; due_soon_hours_max: number };
  updated_at: string | null;
  updated_by: { id: string; name: string } | null;
};

/* ---------- Aides ---------- */

/** Noms lisibles des champs affichés dans le détail d'une action du journal. */
const FIELD_LABELS: Record<string, [string, string]> = {
  name: ["Nom", "Name"],
  title: ["Intitulé", "Title"],
  description: ["Description", "Description"],
  reference: ["Référence", "Reference"],
  email: ["Adresse e-mail", "Email"],
  phone: ["Téléphone", "Phone"],
  status: ["Statut", "Status"],
  priority: ["Priorité", "Priority"],
  progress: ["Avancement", "Progress"],
  due_at: ["Échéance", "Deadline"],
  start_at: ["Début", "Start"],
  timezone: ["Fuseau horaire", "Time zone"],
  default_language: ["Langue par défaut", "Default language"],
  preferred_language: ["Langue", "Language"],
  mail_notifications: ["Notifications par e-mail", "Email notifications"],
  due_soon_hours: ["Rappel avant l'échéance (heures)", "Reminder before deadline (hours)"],
  mfa_enforce_privileged: ["Connexion en deux étapes imposée", "Two-step sign-in required"],
  attachments_max_mb: ["Taille maximale d'un document (Mo)", "Maximum document size (MB)"],
  reason: ["Motif", "Reason"],
  comments: ["Commentaire", "Comment"],
  step: ["Étape", "Step"],
  final: ["Décision finale", "Final decision"],
  task: ["Tâche", "Task"],
  report: ["Rapport", "Report"],
  format: ["Format", "Format"],
  filters: ["Filtres", "Filters"],
  count: ["Nombre", "Count"],
  role: ["Rôle", "Role"],
  user_id: ["Personne", "Person"],
  parent_id: ["Structure parente", "Parent unit"],
  manager_id: ["Responsable", "Manager"],
  code: ["Code", "Code"],
};

export const fieldLabel = (key: string, locale: string) => FIELD_LABELS[key]?.[locale === "en" ? 1 : 0] ?? key.replace(/_/g, " ");

export function formatSize(bytes: number, locale: string): string {
  const units = locale === "en" ? ["B", "KB", "MB", "GB"] : ["o", "Ko", "Mo", "Go"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: i === 0 ? 0 : 1 })} ${units[i]}`;
}

/** Pastille d'icône par type de fichier. */
export function FileIcon({ category }: { category: DocCategory }) {
  const style: Record<DocCategory, string> = {
    pdf: "bg-red-100 text-red-700",
    word: "bg-blue-100 text-blue-700",
    excel: "bg-emerald-100 text-emerald-700",
    presentation: "bg-orange-100 text-orange-700",
    image: "bg-violet-100 text-violet-700",
    archive: "bg-amber-100 text-amber-800",
    other: "bg-slate-100 text-slate-600",
  };
  const label: Record<DocCategory, string> = { pdf: "PDF", word: "DOC", excel: "XLS", presentation: "PPT", image: "IMG", archive: "ZIP", other: "…" };
  return <span className={`inline-flex h-8 w-10 shrink-0 items-center justify-center rounded text-[10px] font-bold ${style[category]}`}>{label[category]}</span>;
}

export function Pager({ page, last, onChange }: { page: number; last: number; onChange: (p: number) => void }) {
  const { a } = useA();
  if (last <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm">
      <button type="button" className="btn-secondary disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {a("prevPage")}
      </button>
      <span className="text-slate-600">{a("pageOf", { page, last })}</span>
      <button type="button" className="btn-secondary disabled:opacity-40" disabled={page >= last} onClick={() => onChange(page + 1)}>
        {a("nextPage")}
      </button>
    </div>
  );
}

export function Stat({ label, value, tone = "", children }: { label: string; value: ReactNode; tone?: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-bold ${tone}`}>{value}</div>
      {children}
    </div>
  );
}
