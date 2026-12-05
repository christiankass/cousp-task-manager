import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

/** Adresse de l'API : app.json > extra.apiUrl, ou variable EXPO_PUBLIC_API_URL. */
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string) ?? "http://10.0.2.2:8000/api/v1";

const TOKEN_KEY = "cousp_token";

export type ApiResult<T> = { success: boolean; message: string; data: T; errors?: Record<string, string[]>; code?: string };

export class ApiError extends Error {
  constructor(public status: number, public body: Partial<ApiResult<unknown>>) {
    super(body?.message ?? `HTTP ${status}`);
  }
  /** Message lisible, avec le détail des champs invalides. */
  get details(): string {
    const fields = this.body.errors ? Object.values(this.body.errors).flat().join(" ") : "";
    return [this.message, fields].filter(Boolean).join(" ");
  }
}

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

export const getToken = () => SecureStore.getItemAsync(TOKEN_KEY);
export const saveToken = (t: string) => SecureStore.setItemAsync(TOKEN_KEY, t);
export const clearToken = () => SecureStore.deleteItemAsync(TOKEN_KEY);

export async function api<T>(path: string, init: RequestInit & { locale?: string } = {}): Promise<ApiResult<T>> {
  const token = await getToken();
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const response = await fetch(`${API_URL}/${path.replace(/^\//, "")}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(init.locale ? { "Accept-Language": init.locale } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (response.status === 401 && token) {
    await clearToken();
    onUnauthorized();
  }

  const body = response.status === 204 ? { success: true } : await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body);
  return body as ApiResult<T>;
}

export type TaskStatus = "todo" | "in_progress" | "on_hold" | "submitted" | "validated" | "rejected";

export type Task = {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  expected_result: string | null;
  priority: "low" | "normal" | "high" | "critical";
  status: TaskStatus;
  is_overdue: boolean;
  progress: number;
  organization_unit?: { id: string; name: string };
  due_at: string | null;
  assignees?: { user_id: string; name: string; role: "responsible" | "collaborator" }[];
  can?: { update: boolean; execute: boolean; submit: boolean; decide: boolean; delete: boolean; checklist?: boolean; checklist_manage?: boolean };
};

export type Me = {
  user: { id: string; name: string; email: string; preferred_language: "fr" | "en"; units?: { id: string; name: string; is_primary: boolean }[] };
  institution: { id: string; name: string; code: string };
  permissions: string[];
};

export type OrganizationUnit = { id: string; name: string; parent_id?: string | null; children?: OrganizationUnit[] };
export type Person = { id: string; name: string; email?: string };

export type MissionStatus = "planned" | "in_progress" | "report_submitted" | "completed";

export type Mission = {
  id: string;
  reference: string;
  title: string;
  destination: string;
  objectives: string;
  departure_at: string;
  return_at: string;
  status: MissionStatus;
  status_label: string;
  leader: Person | null;
  health_event: { id: string; reference: string; title: string } | null;
  task: { id: string; reference: string; status: TaskStatus } | null;
  members_count: number | null;
  report_submitted_at: string | null;
};

export type MissionLocation = { latitude: number; longitude: number; accuracy: number | null; captured_at: string | null };

export type MissionDetail = Mission & {
  report: string | null;
  report_location: MissionLocation | null;
  members: { id: string; user: Person | null; assignment: string | null }[];
  can: { manage: boolean; report: boolean };
};

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  related_entity_id: string | null;
  read_at: string | null;
  created_at: string;
};

export function formatDate(iso: string | null, locale: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(locale === "en" ? "en-GB" : "fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Personnes actives de l'institution, pour attribuer une tâche (droit « consulter les utilisateurs »). */
export async function loadPeople(locale?: string): Promise<(Person & { units?: { name: string }[] })[]> {
  const r = await api<(Person & { units?: { name: string }[] })[]>("users?status=active&per_page=100", { locale });
  return r.data;
}

/** "25/12/2026" → date à 17 h (heure locale), ou null si la date est invalide. */
export function parseDayInput(text: string): Date | null {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(year, month - 1, day, 17, 0, 0);
  return date.getDate() === day && date.getMonth() === month - 1 ? date : null;
}

/** Fin de journée de travail (17 h) dans `days` jours. */
export function inDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(17, 0, 0, 0);
  return d;
}
