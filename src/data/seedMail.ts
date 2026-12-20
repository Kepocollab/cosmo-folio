import type { MailAccount, MailMessage, MailSuggestedEvent } from "../types";
import {
  SEED_BIKE_CLINIC_DATE,
  SEED_CS201_MIDTERM_DATE,
  SEED_DAY_2_DATE,
  SEED_DAY_3_DATE,
  SEED_MATH210_QUIZ_DATE,
  SEED_PANTRY_SHIFT_DATE,
  SEED_ROBOTICS_DEMO_DATE,
  formatSeedDate,
  offsetDateIso,
  seedBusinessDate,
} from "./seedCalendar";

export { offsetDateIso };

const OFFICE_HOURS_DATE = seedBusinessDate(1);
const OFFICE_HOURS_LABEL = formatSeedDate(OFFICE_HOURS_DATE);
const HW4_DUE_LABEL = formatSeedDate(SEED_DAY_3_DATE);
const MIDTERM_LABEL = formatSeedDate(SEED_CS201_MIDTERM_DATE);
const PANTRY_LABEL = formatSeedDate(SEED_PANTRY_SHIFT_DATE);
const BIKE_CLINIC_LABEL = formatSeedDate(SEED_BIKE_CLINIC_DATE);
const MATH210_QUIZ_LABEL = formatSeedDate(SEED_MATH210_QUIZ_DATE);
const ROBOTICS_DEMO_LABEL = formatSeedDate(SEED_ROBOTICS_DEMO_DATE);
const ROBOTICS_BUILD_LABEL = formatSeedDate(SEED_DAY_2_DATE);
const LIBRARY_DUE_DATE = SEED_DAY_3_DATE;
const LIBRARY_DUE_LABEL = formatSeedDate(LIBRARY_DUE_DATE);
const STUDY_GROUP_DATE = SEED_DAY_3_DATE;
const STUDY_GROUP_LABEL = formatSeedDate(STUDY_GROUP_DATE);

const OFFICE_HOURS_SUGGESTION: MailSuggestedEvent = {
  title: "Prof. Brooks Extra Office Hours", date: OFFICE_HOURS_DATE,
  startTime: "13:00", endTime: "14:00", location: "North Hall 318", category: "course",
};
const MIDTERM_SUGGESTION: MailSuggestedEvent = {
  title: "CS 201 Midterm Exam", date: SEED_CS201_MIDTERM_DATE,
  startTime: "09:00", endTime: "11:00", location: "Grand Lecture Hall A", category: "exam",
};

function mailTimestamp(daysOffset: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const BIKE_FLYER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400" font-family="system-ui,-apple-system,sans-serif"><rect width="640" height="400" fill="#F5F5F7"/><rect x="28" y="28" width="584" height="344" rx="16" fill="#FFFFFF" stroke="#D2D2D7"/><text x="64" y="88" font-size="11" font-weight="700" letter-spacing="0.08em" fill="#0B6E4B">OAKRIDGE MUTUAL AID · FREE POP-UP</text><text x="64" y="142" font-size="38" font-weight="700" letter-spacing="-0.03em" fill="#1D1D1F">Bike Repair Clinic</text><text x="64" y="176" font-size="16" fill="#5E5E63">Brake tuning, flat patches, chain oil, and free light clips.</text><g fill="none" stroke="#1D1D1F" stroke-width="2.2"><circle cx="468" cy="260" r="42"/><circle cx="556" cy="260" r="42"/><path d="M468 260 L504 206 L544 206 L556 260 M504 206 L512 260 L468 260 M494 206 H518"/></g><rect x="64" y="226" width="290" height="96" rx="12" fill="#F5F5F7" stroke="#D2D2D7"/><text x="86" y="260" font-size="14" font-weight="600" fill="#1D1D1F">West Courtyard · Community Hub</text><text x="86" y="284" font-size="13" fill="#5E5E63">Bring your bike or borrow tools</text><text x="86" y="304" font-size="13" fill="#0066CC" font-weight="600">Open 10:00 – 14:00 · No sign-up</text></svg>`,
)}`;

export const SEED_MAIL_ACCOUNTS: MailAccount[] = [
  { id: "acc-campus", label: "Campus", email: "alex.chen@oakridge.edu", provider: "campus" },
  { id: "acc-community", label: "Community", email: "volunteers@oakridge-aid.org", provider: "community" },
  { id: "acc-personal", label: "Personal", email: "alex@example.org", provider: "personal" },
];

export const SEED_MESSAGES: MailMessage[] = [
  {
    id: "mail-cs201-officehours",
    accountId: "acc-campus",
    fromName: "Prof. Elena Brooks",
    fromEmail: "ebrooks@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "CS 201 Midterm Scope & Extra Office Hours",
    dateIso: mailTimestamp(0, 8, 40),
    preview: `Extra office hours on ${OFFICE_HOURS_LABEL} in North Hall 318 before PS4 is due (${HW4_DUE_LABEL}).`,
    body: `Hi everyone,\n\nI added an extra office hours slot on ${OFFICE_HOURS_LABEL} from 13:00 to 14:00 in North Hall 318 for anyone working through Problem Set 4 (due ${HW4_DUE_LABEL}) or heap runtime proofs.\n\nThe CS 201 Midterm Exam is on ${MIDTERM_LABEL} (09:00–11:00, Grand Lecture Hall A). The attached PDF covers every midterm topic through Dijkstra and binary heaps — one double-sided handwritten sheet is allowed.\n\nBest,\nProf. Brooks`,
    isUnread: true, isStarred: true, isArchived: false, labels: ["CS 201 Algorithms", "Exam"],
    attachments: [{
      id: "att-cs201-midterm-pdf", filename: "CS201-Midterm-Guide.pdf", mimeType: "application/pdf", sizeLabel: "310 KB", resourceKind: "pdf",
      previewText: `CS 201 MIDTERM SCOPE\n\nExam: ${MIDTERM_LABEL} · 09:00–11:00 · Grand Lecture Hall A\nExtra office hours: ${OFFICE_HOURS_LABEL} · 13:00–14:00 · North Hall 318\n\nIncluded:\n- Asymptotics & recurrences (Master Theorem)\n- BFS, DFS, topological sort, Dijkstra\n- Binary min/max heaps and O(n) build-heap\n\nExcluded:\n- Red-black trees and amortized splay analysis`,
    }],
    thread: [],
    suggestedEvent: OFFICE_HOURS_SUGGESTION,
    suggestedEvents: [OFFICE_HOURS_SUGGESTION, MIDTERM_SUGGESTION],
  },
  {
    id: "mail-aid-briefing",
    accountId: "acc-community",
    fromName: "Maya Patel",
    fromEmail: "maya@oakridge-aid.org",
    toEmail: "volunteers@oakridge-aid.org",
    subject: "Saturday Pantry Briefing & Volunteer Shifts",
    dateIso: mailTimestamp(0, 7, 50),
    preview: `Quick shift roster for ${PANTRY_LABEL} at Oakridge Community Hub — doors open 08:45.`,
    body: `Hello crew,\n\nWe have 68 households registered for our pantry pickup on ${PANTRY_LABEL} at Oakridge Community Hub. Shift runs 09:00 to 12:30; setup leads arrive at 08:45.\n\nPlease skim the attached briefing sheet before ${PANTRY_LABEL} if you are helping with cooler logs or dry-goods sorting.\n\nWarmly,\nMaya`,
    isUnread: true, isStarred: true, isArchived: false, labels: ["Mutual Aid"],
    attachments: [{
      id: "att-aid-briefing-pdf", filename: "Volunteer-Briefing.pdf", mimeType: "application/pdf", sizeLabel: "245 KB", resourceKind: "pdf",
      previewText: "SATURDAY PANTRY BRIEFING\n\nStations:\n- Loading dock & crate count (2 volunteers)\n- Dry goods & allergen labeling (3 volunteers)\n- Welcome desk & check-in (2 volunteers)\n\nCooler max temp: 4°C.",
    }],
    thread: [{
      id: "rep-aid-1", fromName: "Maya Patel", fromEmail: "maya@oakridge-aid.org", dateIso: mailTimestamp(0, 8, 12),
      body: "Update: bakery crate pickup is confirmed for 08:30.",
    }],
    suggestedEvent: { title: "Neighborhood Pantry Shift", date: SEED_PANTRY_SHIFT_DATE, startTime: "09:00", endTime: "12:30", location: "Oakridge Community Hub", category: "community" },
  },
  {
    id: "mail-robotics-demo",
    accountId: "acc-campus",
    fromName: "Samira Okafor",
    fromEmail: "sokafor@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "Rover Demo Night — Slide Deck Draft",
    dateIso: mailTimestamp(-1, 18, 20),
    preview: `Attached the 4-slide draft for ${ROBOTICS_DEMO_LABEL} in Engineering Atrium.`,
    body: `Hey Alex,\n\nI put together a clean 4-slide deck for Rover Demo Night on ${ROBOTICS_DEMO_LABEL} (18:00–19:30 in Engineering Atrium). Let me know if the odometry drift numbers match your latest bench run.\n\nWe can rehearse once during our ${ROBOTICS_BUILD_LABEL} build shift.\n\n— Samira`,
    isUnread: true, isStarred: false, isArchived: false, labels: ["Robotics Club"],
    attachments: [{
      id: "att-rover-slides", filename: "Rover-Demo-Draft.slides", mimeType: "application/vnd.folio.slides", sizeLabel: "1.9 MB", resourceKind: "slides",
      previewText: "4-slide deck covering Rover MK-II hardware, sensor fusion metrics, and semester roadmap.",
      slides: [
        { id: "ms-1", title: "Demo Goal", bullets: ["Autonomous 6-obstacle lap in Engineering Atrium", "Max speed capped at 0.8 m/s", "Zero manual interventions"] },
        { id: "ms-2", title: "Navigation Stack", bullets: ["2D LiDAR scan matching + wheel encoders", "EKF drift reduced to 2.1%"] },
        { id: "ms-3", title: "Power & Safety", bullets: ["24V battery yields 95 min runtime", "40 ms hardware emergency stop"] },
        { id: "ms-4", title: "Open Call", bullets: ["Looking for CAD & firmware contributors", "All launch files published post-demo"] },
      ],
    }],
    thread: [],
    suggestedEvent: { title: "Rover Demo Night", date: SEED_ROBOTICS_DEMO_DATE, startTime: "18:00", endTime: "19:30", location: "Engineering Atrium", category: "club" },
  },
  {
    id: "mail-aid-inventory",
    accountId: "acc-community",
    fromName: "David Morales",
    fromEmail: "david@oakridge-aid.org",
    toEmail: "volunteers@oakridge-aid.org",
    subject: "Updated Pantry Stock Sheet (Weekly Batch)",
    dateIso: mailTimestamp(-1, 14, 10),
    preview: "Oat milk, rice, pasta sauce, and lentils are below par — attached the latest CSV.",
    body: "Hi team,\n\nFinished this week's shelf count. We are short on shelf-stable oat milk (16 vs. 32 target), long-grain rice (28 vs. 45), pasta sauce (14 jars below the 36 target), and lentils (8 bags below the 30 target). Everything else looks solid.\n\nAttached the CSV snapshot for our bulk order.\n\nBest,\nDavid",
    isUnread: true, isStarred: false, isArchived: false, labels: ["Mutual Aid", "Budget"],
    attachments: [{
      id: "att-pantry-csv", filename: "Pantry-Order-Weekly.csv", mimeType: "text/csv", sizeLabel: "14 KB", resourceKind: "spreadsheet",
      previewText: "Itemized pantry order gap sheet with unit cost and supplier priority.",
      sheet: {
        columns: ["Item", "Shortfall", "Unit Cost", "Est. Total", "Priority"],
        rows: [
          ["Oat Milk", "16 cartons", "$2.40", "$38.40", "High"],
          ["Long-Grain Rice", "17 bags", "$3.10", "$52.70", "High"],
          ["Pasta Sauce", "14 jars", "$1.95", "$27.30", "Medium"],
          ["Lentils", "8 bags", "$2.20", "$17.60", "Low"],
        ],
      },
    }],
    thread: [],
  },
  {
    id: "mail-math210-quiz",
    accountId: "acc-campus",
    fromName: "Dr. Henrik Lindqvist",
    fromEmail: "hlindqvist@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "MATH 210 Quiz 3 Format & Practice Set",
    dateIso: mailTimestamp(-2, 16, 45),
    preview: `Four problems, 50 minutes on ${MATH210_QUIZ_LABEL} in North Hall 102.`,
    body: `Dear class,\n\nQuiz 3 runs on ${MATH210_QUIZ_LABEL} from 11:00–11:50 in North Hall 102. Expect four concise questions covering determinants, eigenvalues, and orthogonal projections.\n\nAttached is a quick topic checklist for review.\n\nRegards,\nDr. Lindqvist`,
    isUnread: false, isStarred: false, isArchived: false, labels: ["MATH 210 Linear Algebra"],
    attachments: [{
      id: "att-quiz3-md", filename: "Quiz3-Topics.md", mimeType: "text/markdown", sizeLabel: "6 KB", resourceKind: "note",
      previewText: "# Quiz 3 Checklist\n\n- Cofactor expansion & row reduction\n- Characteristic polynomial roots\n- Verifying diagonalizability\n- Gram-Schmidt on 2-vector basis",
    }],
    thread: [],
    suggestedEvent: { title: "MATH 210 Quiz 3", date: SEED_MATH210_QUIZ_DATE, startTime: "11:00", endTime: "11:50", location: "North Hall 102", category: "exam" },
  },
  {
    id: "mail-campus-flyer",
    accountId: "acc-community",
    fromName: "Oakridge Commons",
    fromEmail: "events@oakridge-aid.org",
    toEmail: "volunteers@oakridge-aid.org",
    subject: "Weekend Bike Repair Pop-Up Flyer",
    dateIso: mailTimestamp(-2, 11, 20),
    preview: "Shareable flyer for the free courtyard tune-up clinic — feel free to print or post.",
    body: `Hi volunteers,\n\nWe finalized the flyer for our free Bike Repair Clinic on ${BIKE_CLINIC_LABEL} from 10:00 to 14:00 at Community Hub West Courtyard. Spare tubes and patch kits are stocked.\n\nLet us know if you can spare an hour welcoming riders.\n\nCheers,\nCommons Team`,
    isUnread: true, isStarred: false, isArchived: false, labels: ["Mutual Aid"],
    attachments: [{
      id: "att-bike-flyer", filename: "Bike-Repair-Flyer.svg", mimeType: "image/svg+xml", sizeLabel: "8 KB", resourceKind: "image",
      previewText: "Printable poster for the free Oakridge Bike Repair Clinic (10:00–14:00, West Courtyard).",
      imageDataUrl: BIKE_FLYER_SVG,
    }],
    thread: [],
  },
  {
    id: "mail-psyc-feedback",
    accountId: "acc-campus",
    fromName: "Dr. Priya Nair",
    fromEmail: "pnair@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "Feedback on PSYC 105 Paper Outline",
    dateIso: mailTimestamp(-3, 15, 5),
    preview: "Strong framing on dual-task interference — tighten hypothesis 2 before drafting.",
    body: "Hi Alex,\n\nYour outline reads very clearly and links Baddeley's phonological loop cleanly to classroom note-taking. For the full draft, narrow hypothesis 2 to measurable recall accuracy instead of general focus.\n\nGreat momentum!\nPriya",
    isUnread: false, isStarred: true, isArchived: false, labels: ["PSYC 105 Cognitive Psych"], attachments: [],
    thread: [
      { id: "rep-psyc-1", fromName: "Alex Chen", fromEmail: "alex.chen@oakridge.edu", dateIso: mailTimestamp(-3, 17, 15), body: "Appreciate the fast note! I will rewrite hypothesis 2 around delayed word-span recall.", isSelf: true },
      { id: "rep-psyc-2", fromName: "Dr. Priya Nair", fromEmail: "pnair@oakridge.edu", dateIso: mailTimestamp(-2, 9, 40), body: "Perfect — that will make your methods section much tighter." },
    ],
  },
  {
    id: "mail-library-notice",
    accountId: "acc-campus",
    fromName: "Oakridge Library",
    fromEmail: "desk@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "Courtesy Notice: Reserve Book Due Soon",
    dateIso: mailTimestamp(-3, 9, 0),
    preview: `One course reserve item ('Introduction to Graph Algorithms') is due ${LIBRARY_DUE_LABEL}.`,
    body: `Hello Alex,\n\nThis is a reminder that your borrowed item 'Introduction to Graph Algorithms' is due back at the Main Library Desk on ${LIBRARY_DUE_LABEL}.\n\nYou may renew online once if no hold request is active.\n\nThank you,\nOakridge Library Circulation`,
    isUnread: false, isStarred: false, isArchived: false, labels: ["Campus"], attachments: [], thread: [],
    suggestedEvent: { title: "Return Reserve Book to Library", date: LIBRARY_DUE_DATE, location: "Main Library Desk", category: "deadline" },
  },
  {
    id: "mail-study-group",
    accountId: "acc-personal",
    fromName: "Ben Carter",
    fromEmail: "ben.carter@example.org",
    toEmail: "alex@example.org",
    subject: "Library study session before CS 201 Midterm?",
    dateIso: mailTimestamp(-4, 19, 30),
    preview: `Booked Room 3B in Main Library on ${STUDY_GROUP_LABEL} — want to review Dijkstra problems?`,
    body: `Hey Alex,\n\nI grabbed Room 3B on the third floor from 15:00 to 16:30 on ${STUDY_GROUP_LABEL}. Want to compare notes on Problem Set 4 and quiz each other on heap deletions before the CS 201 Midterm (${MIDTERM_LABEL})?\n\nI'll bring extra whiteboard markers.\n\n— Ben`,
    isUnread: true, isStarred: false, isArchived: false, labels: ["Study Group"], attachments: [], thread: [],
    suggestedEvent: { title: "Algorithms Study Group with Ben", date: STUDY_GROUP_DATE, startTime: "15:00", endTime: "16:30", location: "Main Library Room 3B", category: "personal" },
  },
  {
    id: "mail-coop-newsletter",
    accountId: "acc-personal",
    fromName: "Riverbend Housing Co-op",
    fromEmail: "hello@example.org",
    toEmail: "alex@example.org",
    subject: "Monthly Tool Library Hours & Sign-Up",
    dateIso: mailTimestamp(-5, 10, 15),
    preview: "Updated weekend lending hours for drills, sewing machines, and soldering kits.",
    body: "Neighbors,\n\nOur shared tool library added two cordless drills and a compact sewing machine. Check the attached schedule CSV for open borrowing windows.\n\nThanks for returning items wiped down!\nRiverbend Co-op",
    isUnread: false, isStarred: false, isArchived: false, labels: ["Community"],
    attachments: [{
      id: "att-tool-hours", filename: "Tool-Library-Hours.csv", mimeType: "text/csv", sizeLabel: "4 KB", resourceKind: "spreadsheet",
      previewText: "Weekly lending hours and steward assignments for Riverbend Tool Library.",
      sheet: {
        columns: ["Day", "Hours", "Category", "Steward"],
        rows: [
          ["Wednesday", "17:00 – 20:00", "Hand & Power Tools", "Grace"],
          ["Saturday", "10:00 – 14:00", "All Kits + Bikes", "Tomas"],
          ["Sunday", "13:00 – 16:00", "Sewing & Repair", "Hannah"],
        ],
      },
    }],
    thread: [],
  },
  {
    id: "mail-robotics-parts",
    accountId: "acc-campus",
    fromName: "Noah Kim",
    fromEmail: "nkim@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "Aluminum extrusion order arrived in Makerspace",
    dateIso: mailTimestamp(-6, 13, 50),
    preview: "All six 2020 rails and corner gussets are stacked under Bench 2 in Bay B.",
    body: `Quick heads-up — the aluminum rails landed safely and are labeled 'Rover MK-II' under Bench 2. I cut two side spacers already; the rest are ready for our ${ROBOTICS_BUILD_LABEL} build session.\n\n— Noah`,
    isUnread: false, isStarred: false, isArchived: false, labels: ["Robotics Club"], attachments: [],
    thread: [{ id: "rep-rob-1", fromName: "Alex Chen", fromEmail: "alex.chen@oakridge.edu", dateIso: mailTimestamp(-6, 14, 15), body: `Awesome, bringing the digital calipers on ${ROBOTICS_BUILD_LABEL} at 17:30.`, isSelf: true }],
  },
  {
    id: "mail-advisor-check",
    accountId: "acc-campus",
    fromName: "Career & Advising",
    fromEmail: "advising@oakridge.edu",
    toEmail: "alex.chen@oakridge.edu",
    subject: "Peer Tutoring Stipend Confirmation",
    dateIso: mailTimestamp(-9, 12, 0),
    preview: "Your campus peer tutoring placement has been renewed for the upcoming term.",
    body: "Hello Alex,\n\nWe are glad to confirm your renewed peer tutoring appointment supporting intro algorithms and calculus drop-in hours. No further paperwork is needed.\n\nBest,\nOakridge Advising Office",
    isUnread: false, isStarred: false, isArchived: true, labels: ["Campus"], attachments: [], thread: [],
  },
];
