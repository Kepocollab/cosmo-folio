import type { CalendarCategory } from "./calendar";
import type { ResourceKind, SlideDeckItem, SpreadsheetData } from "./resources";

export type MailProvider = "campus" | "community" | "personal";

export interface MailAccount {
  id: string;
  label: string;
  email: string;
  provider: MailProvider;
}

export interface MailAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeLabel: string;
  resourceKind: ResourceKind;
  previewText: string;
  sheet?: SpreadsheetData;
  slides?: SlideDeckItem[];
  imageDataUrl?: string;
}

export interface MailReplyMessage {
  id: string;
  fromName: string;
  fromEmail: string;
  dateIso: string;
  body: string;
  isSelf?: boolean;
}

export interface MailSuggestedEvent {
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  category: CalendarCategory;
}

export interface MailMessage {
  id: string;
  accountId: string;
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  dateIso: string;
  preview: string;
  body: string;
  isUnread: boolean;
  isStarred: boolean;
  isArchived: boolean;
  labels: string[];
  attachments: MailAttachment[];
  thread: MailReplyMessage[];
  suggestedEvent?: MailSuggestedEvent;
  suggestedEvents?: MailSuggestedEvent[];
}

export type MailFilter = "all" | "unread" | "starred" | "sent";
