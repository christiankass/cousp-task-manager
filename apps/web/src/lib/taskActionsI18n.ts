"use client";

import { useI18n } from "@/lib/i18n";

/** Textes des actions de la fiche tâche (documents, modification, report, délégation, transfert, sous-tâches). */
const fr = {
  manage: "Gérer la tâche",
  edit: "Modifier",
  editTitle: "Modifier la tâche",
  postpone: "Reporter l'échéance",
  newDueAt: "Nouvelle échéance",
  postponeReason: "Motif du report (obligatoire)",
  delegate: "Déléguer",
  delegateTitle: "Déléguer la responsabilité",
  delegateHint: "La personne choisie devient responsable de la tâche ; l'ancien responsable reste collaborateur.",
  newResponsible: "Nouveau responsable",
  transfer: "Transférer",
  transferTitle: "Transférer vers une autre structure",
  targetUnit: "Structure de destination",
  transferReason: "Motif du transfert",
  addCollaborator: "Ajouter un collaborateur",
  remove: "Retirer",
  removeConfirm: "Retirer ce collaborateur de la tâche ?",
  addSubtask: "Créer une sous-tâche",
  subtaskOf: "Sous-tâche : voir la tâche principale",
  parentTask: "Tâche principale",
  noSubtasks: "Aucune sous-tâche pour le moment.",
  documents: "Documents joints",
  noDocuments: "Aucun document joint.",
  addDocument: "Joindre un document",
  uploading: "Envoi en cours…",
  download: "Télécharger",
  allowedFiles: "PDF, Word, Excel, PowerPoint, CSV, texte, images ou ZIP, 20 Mo maximum.",
  uploadedBy: "ajouté par",
  choose: "Choisir…",
  noPeople: "Aucune personne disponible : vous n'avez pas accès à la liste des membres.",
  people: "Équipe",
  stillCollaborator: "déjà sur la tâche",
};

const en: Record<keyof typeof fr, string> = {
  manage: "Manage task",
  edit: "Edit",
  editTitle: "Edit task",
  postpone: "Postpone deadline",
  newDueAt: "New deadline",
  postponeReason: "Reason for postponing (required)",
  delegate: "Delegate",
  delegateTitle: "Delegate responsibility",
  delegateHint: "The selected person becomes responsible; the former responsible stays as a collaborator.",
  newResponsible: "New responsible",
  transfer: "Transfer",
  transferTitle: "Transfer to another unit",
  targetUnit: "Destination unit",
  transferReason: "Reason for transfer",
  addCollaborator: "Add a collaborator",
  remove: "Remove",
  removeConfirm: "Remove this collaborator from the task?",
  addSubtask: "Create a subtask",
  subtaskOf: "Subtask: open the parent task",
  parentTask: "Parent task",
  noSubtasks: "No subtasks yet.",
  documents: "Attached documents",
  noDocuments: "No documents attached.",
  addDocument: "Attach a document",
  uploading: "Uploading…",
  download: "Download",
  allowedFiles: "PDF, Word, Excel, PowerPoint, CSV, text, images or ZIP, 20 MB max.",
  uploadedBy: "added by",
  choose: "Choose…",
  noPeople: "No one available: you do not have access to the member list.",
  people: "Team",
  stillCollaborator: "already on the task",
};

export type TaKey = keyof typeof fr;

export function useTA() {
  const { locale } = useI18n();
  const dict = locale === "en" ? en : fr;
  return (k: TaKey) => dict[k];
}
