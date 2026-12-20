export type CalendarViewMode = "month" | "week" | "agenda";

export type CalendarCategory =
  | "course"
  | "exam"
  | "deadline"
  | "club"
  | "community"
  | "personal";

export type CalendarColor = "blue" | "ink" | "green" | "amber" | "violet" | "red";

export type CalendarEventStatus = "confirmed" | "provisional" | "done";

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  category: CalendarCategory;
  color: CalendarColor;
  status: CalendarEventStatus;
  notes?: string;
  linkedResourceId?: string;
  linkedResourceIds?: string[];
  sourceMailId?: string;
}

export interface CalendarPrefs {
  weekStartsOn: 1 | 0;
  showWeekends: boolean;
}
