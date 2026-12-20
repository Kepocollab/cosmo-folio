import type { CalendarCategory, CalendarColor } from "../types";

export const CATEGORY_COLOR_MAP: Record<CalendarCategory, CalendarColor> = {
  course: "blue",
  exam: "red",
  deadline: "amber",
  club: "violet",
  community: "green",
  personal: "ink",
};

export const VALID_CATEGORIES: ReadonlySet<CalendarCategory> = new Set<CalendarCategory>([
  "course",
  "exam",
  "deadline",
  "club",
  "community",
  "personal",
]);
