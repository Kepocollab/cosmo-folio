import type { CalendarEvent, CalendarPrefs } from "../types";

function toIsoLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isHolidaySkip(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day === 25) || (month === 0 && day === 1);
}

export function offsetDateIso(days: number, base: Date = new Date()): string {
  return toIsoLocal(new Date(base.getFullYear(), base.getMonth(), base.getDate() + days));
}

/** Return the first date >= `minDaysAhead` days from `base` on `targetDay` (0=Sun..6=Sat), skipping Dec 25 and Jan 1. */
export function nextWeekdayIso(minDaysAhead: number, targetDay: number, base: Date = new Date()): string {
  const target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + minDaysAhead);
  const delta = (targetDay - target.getDay() + 7) % 7;
  target.setDate(target.getDate() + delta);
  while (isHolidaySkip(target)) {
    target.setDate(target.getDate() + 7);
  }
  return toIsoLocal(target);
}

/** Return the first Mon–Fri date >= `minDaysAhead` days from `base`, skipping Dec 25 and Jan 1. */
export function nextBusinessDayIso(minDaysAhead: number, base: Date = new Date()): string {
  const target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + minDaysAhead);
  while (target.getDay() === 0 || target.getDay() === 6 || isHolidaySkip(target)) {
    target.setDate(target.getDate() + 1);
  }
  return toIsoLocal(target);
}

/** Format a local `YYYY-MM-DD` seed date for human-readable copy (e.g. "Mon, Jan 4"). */
export function formatSeedDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export const SEED_PANTRY_SHIFT_DATE = nextWeekdayIso(2, 6);
export const SEED_BIKE_CLINIC_DATE = nextWeekdayIso(3, 0);
export const SEED_MATH210_QUIZ_DATE = nextBusinessDayIso(5);
export const SEED_ROBOTICS_DEMO_DATE = nextBusinessDayIso(10);
export const SEED_CS201_MIDTERM_DATE = nextBusinessDayIso(14);

export const SEED_CALENDAR_PREFS: CalendarPrefs = {
  weekStartsOn: 1,
  showWeekends: true,
};

export const SEED_EVENTS: CalendarEvent[] = [
  {
    id: "evt-cs201-lecture",
    title: "CS 201: Priority Queues & Heaps",
    date: offsetDateIso(0),
    startTime: "09:30",
    endTime: "11:00",
    location: "Science Hall 204",
    category: "course",
    color: "blue",
    status: "confirmed",
    notes: "Review binary heap insertion and O(n) build-heap proof before lecture.",
    linkedResourceId: "res-cs201-heaps-slides",
  },
  {
    id: "evt-aid-sync",
    title: "Mutual Aid Logistics Check-in",
    date: offsetDateIso(0),
    startTime: "10:15",
    endTime: "11:15",
    location: "Commons Atrium",
    category: "community",
    color: "green",
    status: "provisional",
    notes: "Confirm Saturday driver pairings and crate pickup schedule.",
    linkedResourceId: "res-aid-guide",
    sourceMailId: "mail-aid-briefing",
  },
  {
    id: "evt-study-graphs",
    title: "Graph Algorithms Study Block",
    date: offsetDateIso(0),
    startTime: "14:00",
    endTime: "15:30",
    location: "Main Library 3F",
    category: "personal",
    color: "ink",
    status: "confirmed",
    notes: "Walk through BFS/DFS cycle detection and Dijkstra edge cases.",
    linkedResourceId: "res-cs201-graphs",
  },
  {
    id: "evt-math210-lab",
    title: "MATH 210: Eigenvalue Lab",
    date: offsetDateIso(1),
    startTime: "10:00",
    endTime: "11:30",
    location: "Euler Lab 112",
    category: "course",
    color: "blue",
    status: "confirmed",
    notes: "Bring worksheet 6 and verify spectral decomposition problems.",
    linkedResourceId: "res-math210-eigen",
  },
  {
    id: "evt-cs201-lab-checkoff",
    title: "CS 201: Heap Lab Checkoff",
    date: offsetDateIso(1),
    startTime: "10:45",
    endTime: "11:45",
    location: "North Hall 318",
    category: "course",
    color: "violet",
    status: "confirmed",
    notes: "Walk through sift-down invariant proof with teaching assistant.",
  },
  {
    id: "evt-robotics-build",
    title: "Robotics Club: Chassis Build",
    date: offsetDateIso(1),
    startTime: "17:30",
    endTime: "19:30",
    location: "Makerspace Bay B",
    category: "club",
    color: "amber",
    status: "confirmed",
    notes: "Test new aluminum extrusion brackets and LiDAR mast clearance.",
    linkedResourceId: "res-robotics-kickoff",
  },
  {
    id: "evt-psyc-seminar",
    title: "PSYC 105: Working Memory Seminar",
    date: offsetDateIso(2),
    startTime: "13:00",
    endTime: "14:15",
    location: "Cedar Hall 108",
    category: "course",
    color: "blue",
    status: "confirmed",
    notes: "Discussion lead on Baddeley phonological loop readings.",
    linkedResourceId: "res-psyc105-memory",
  },
  {
    id: "evt-mentor-coffee",
    title: "Peer Tutor Pairing Coffee",
    date: offsetDateIso(2),
    startTime: "13:30",
    endTime: "14:30",
    location: "Quad Cafe",
    category: "personal",
    color: "ink",
    status: "provisional",
    notes: "Quick handoff with incoming sophomore study group.",
  },
  {
    id: "evt-hw4-deadline",
    title: "CS 201 Problem Set 4 Due",
    date: nextBusinessDayIso(3),
    location: "Campus Portal",
    category: "deadline",
    color: "red",
    status: "confirmed",
    notes: "Submit PDF writeup and benchmark CSV before 11:59 PM.",
    linkedResourceId: "res-grades-sheet",
  },
  {
    id: "evt-food-drive",
    title: "Neighborhood Pantry Shift",
    date: SEED_PANTRY_SHIFT_DATE,
    startTime: "09:00",
    endTime: "12:30",
    location: "Oakridge Community Hub",
    category: "community",
    color: "green",
    status: "confirmed",
    notes: "Packing dry goods crates and updating cold-storage counts.",
    linkedResourceId: "res-aid-checklist",
    sourceMailId: "mail-aid-briefing",
  },
  {
    id: "evt-math210-quiz",
    title: "MATH 210 Quiz 3",
    date: SEED_MATH210_QUIZ_DATE,
    startTime: "11:00",
    endTime: "11:50",
    location: "North Hall 102",
    category: "exam",
    color: "red",
    status: "confirmed",
    notes: "Covers determinants, eigenvalues, and orthogonal bases.",
    linkedResourceId: "res-math210-eigen",
  },
  {
    id: "evt-clinic-shift",
    title: "Eastside Homework Clinic",
    date: nextBusinessDayIso(6),
    startTime: "15:00",
    endTime: "17:00",
    location: "Eastside Tutoring Center",
    category: "community",
    color: "green",
    status: "provisional",
    notes: "Drop-in algebra and intro coding support for high school students.",
  },
  {
    id: "evt-hackathon-sprint",
    title: "Campus Civic Tech Sprint",
    date: offsetDateIso(8),
    endDate: offsetDateIso(10),
    location: "Innovation Studio",
    category: "club",
    color: "violet",
    status: "confirmed",
    notes: "Three-day student sprint building open tools for campus transit and aid.",
  },
  {
    id: "evt-robotics-demo",
    title: "Rover Demo Night",
    date: SEED_ROBOTICS_DEMO_DATE,
    startTime: "18:00",
    endTime: "19:30",
    location: "Engineering Atrium",
    category: "club",
    color: "amber",
    status: "confirmed",
    notes: "Presenting autonomous waypoint demo with final slide deck.",
    linkedResourceId: "res-robotics-slides",
    sourceMailId: "mail-robotics-demo",
  },
  {
    id: "evt-cs201-midterm",
    title: "CS 201 Midterm Exam",
    date: SEED_CS201_MIDTERM_DATE,
    startTime: "09:00",
    endTime: "11:00",
    location: "Grand Lecture Hall A",
    category: "exam",
    color: "red",
    status: "confirmed",
    notes: "Closed book, one double-sided handwritten summary sheet allowed.",
    linkedResourceId: "res-cs201-graphs",
  },
  {
    id: "evt-aid-dinner",
    title: "Community Kitchen Supper",
    date: offsetDateIso(17),
    startTime: "18:30",
    endTime: "20:30",
    location: "Commons Dining Hall",
    category: "community",
    color: "green",
    status: "confirmed",
    notes: "Volunteer appreciation meal and spring calendar wrap-up.",
  },
  {
    id: "evt-library-return",
    title: "Return Algorithms Reference Books",
    date: offsetDateIso(-2),
    location: "Main Library Desk",
    category: "personal",
    color: "ink",
    status: "done",
    notes: "Dropped off in the north vestibule return chute.",
  },
  {
    id: "evt-psyc-outline",
    title: "PSYC 105 Paper Outline Submitted",
    date: offsetDateIso(-4),
    startTime: "16:00",
    endTime: "17:00",
    location: "Campus Portal",
    category: "deadline",
    color: "amber",
    status: "done",
    notes: "Two-page thesis outline uploaded ahead of seminar feedback.",
    linkedResourceId: "res-psyc105-memory",
  },
];
