import type { CalendarEvent, CalendarPrefs } from "./calendar";
import type { MailAccount, MailMessage } from "./mail";
import type { ResourceItem } from "./resources";

export type * from "./resources";
export type * from "./calendar";
export type * from "./mail";

export type MainTab = "resources" | "calendar" | "mail";

export type ThemeMode = "light" | "dark";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: "neutral" | "accent" | "danger";
  action?: ToastAction;
}

export interface UserProfile {
  name: string;
  email: string;
}

export interface WorkspaceState {
  version: number;
  resources: ResourceItem[];
  events: CalendarEvent[];
  mailAccounts: MailAccount[];
  messages: MailMessage[];
  calendarPrefs: CalendarPrefs;
  userProfile?: UserProfile;
}
