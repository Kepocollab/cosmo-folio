import { formatSeedDate, seedBusinessDate } from "./seedCalendar";
import type { MailMessage } from "../types";

function syncTimestamp(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
}

/**
 * Date-anchored fictional campus & community mail batch fetched by "Fetch mail & PDFs".
 * IDs are deterministic (`mail-sync-*`) so repeated syncs remain idempotent.
 */
export function buildLiveCampusMailBatch(): MailMessage[] {
  const dpLabDate = seedBusinessDate(2);
  const ps6DueDate = seedBusinessDate(4);
  const grantMeetingDate = seedBusinessDate(3);
  const lidarDate = seedBusinessDate(2);

  const dpLabLabel = formatSeedDate(dpLabDate);
  const ps6DueLabel = formatSeedDate(ps6DueDate);
  const grantLabel = formatSeedDate(grantMeetingDate);
  const lidarLabel = formatSeedDate(lidarDate);

  return [
    {
      id: "mail-sync-cs201-dp",
      accountId: "acc-campus",
      fromName: "Prof. Elena Brooks",
      fromEmail: "ebrooks@oakridge.edu",
      toEmail: "alex.chen@oakridge.edu",
      subject: "CS 201 Lecture 11 — Dynamic Programming Handout & Review Lab",
      dateIso: syncTimestamp(1),
      preview: `Attached the DP handout PDF ahead of our ${dpLabLabel} review lab in North Hall 210.`,
      body: `Hi class,\n\nAttached is the Lecture 11 PDF covering memoization, bottom-up tabulation, weighted interval scheduling, and knapsack state compression.\n\nWe will walk through three timed exam-style recurrences during the CS 201 DP Review Lab on ${dpLabLabel} from 15:00 to 16:30 in North Hall 210.\n\nBest,\nProf. Brooks`,
      isUnread: true,
      isStarred: false,
      isArchived: false,
      labels: ["CS 201 Algorithms", "Handout"],
      attachments: [
        {
          id: "att-sync-cs201-dp-pdf",
          filename: "CS201-Dynamic-Programming-Handout.pdf",
          mimeType: "application/pdf",
          sizeLabel: "420 KB",
          resourceKind: "pdf",
          previewText: [
            "CS 201 · LECTURE 11 HANDOUT",
            "",
            `Review Lab: ${dpLabLabel} · 15:00–16:30 · North Hall 210`,
            "",
            "Core Patterns:",
            "- Optimal substructure + overlapping subproblems checklist",
            "- Weighted interval scheduling: O(n log n) sort + binary search p(j)",
            "- 0/1 Knapsack: O(nW) table reduced to O(W) rolling 1D array",
            "- Edit distance & parent pointer reconstruction",
            "",
            "Practice Exam Problems:",
            "- Problem 1: Coin change minimum count with trace back",
            "- Problem 2: Longest increasing subsequence in O(n log n)",
          ].join("\n"),
        },
      ],
      thread: [],
      suggestedEvent: {
        title: "CS 201 DP Review Lab",
        date: dpLabDate,
        startTime: "15:00",
        endTime: "16:30",
        location: "North Hall 210",
        category: "course",
      },
      suggestedEvents: [
        {
          title: "CS 201 DP Review Lab",
          date: dpLabDate,
          startTime: "15:00",
          endTime: "16:30",
          location: "North Hall 210",
          category: "course",
        },
      ],
    },
    {
      id: "mail-sync-math210-ps6",
      accountId: "acc-campus",
      fromName: "Dr. Henrik Lindqvist",
      fromEmail: "hlindqvist@oakridge.edu",
      toEmail: "alex.chen@oakridge.edu",
      subject: "MATH 210 Problem Set 6 & Eigenvalue Worksheet (PDF)",
      dateIso: syncTimestamp(2),
      preview: `PS6 PDF is posted — due ${ps6DueLabel} at 17:00 in the North Hall dropbox.`,
      body: `Dear students,\n\nProblem Set 6 focuses on symmetric matrices, spectral decomposition, and least-squares projections. Submit your PDF packet by ${ps6DueLabel} at 17:00 (North Hall 102 dropbox or digital upload).\n\nReview the attached worksheet before starting Problem 4.\n\nRegards,\nDr. Lindqvist`,
      isUnread: true,
      isStarred: false,
      isArchived: false,
      labels: ["MATH 210 Linear Algebra", "Homework"],
      attachments: [
        {
          id: "att-sync-math210-ps6-pdf",
          filename: "MATH210-PS6-Eigenvalues.pdf",
          mimeType: "application/pdf",
          sizeLabel: "285 KB",
          resourceKind: "pdf",
          previewText: [
            "MATH 210 · PROBLEM SET 6",
            "",
            `Due: ${ps6DueLabel} · 17:00 · North Hall 102`,
            "",
            "Exercises:",
            "- Verify orthogonality of eigenvectors for real symmetric A = A^T",
            "- Compute spectral decomposition A = Q Lambda Q^T for 3x3 matrix",
            "- Solve least-squares fit via normal equations A^T A x = A^T b",
            "- Prove positive definiteness using leading principal minors",
          ].join("\n"),
        },
      ],
      thread: [],
      suggestedEvent: {
        title: "MATH 210 PS6 Due",
        date: ps6DueDate,
        startTime: "17:00",
        endTime: "17:30",
        location: "North Hall 102",
        category: "deadline",
      },
      suggestedEvents: [
        {
          title: "MATH 210 PS6 Due",
          date: ps6DueDate,
          startTime: "17:00",
          endTime: "17:30",
          location: "North Hall 102",
          category: "deadline",
        },
      ],
    },
    {
      id: "mail-sync-coop-grant",
      accountId: "acc-community",
      fromName: "Maya Patel",
      fromEmail: "maya@oakridge-aid.org",
      toEmail: "volunteers@oakridge-aid.org",
      subject: "Oakridge Mutual Aid Fall Grant Budget & Checklist",
      dateIso: syncTimestamp(3),
      preview: `Attached the CSV budget and grant PDF checklist before our ${grantLabel} review call.`,
      body: `Hi organizers,\n\nWe are submitting our $4,850 community pantry equipment grant this week. Please review the attached CSV budget breakdown and PDF compliance checklist before our Food Co-op Grant Review on ${grantLabel} from 18:00 to 19:00 at Oakridge Community Hub.\n\nWarmly,\nMaya`,
      isUnread: true,
      isStarred: false,
      isArchived: false,
      labels: ["Mutual Aid", "Grant"],
      attachments: [
        {
          id: "att-sync-grant-csv",
          filename: "Mutual-Aid-Grant-Budget.csv",
          mimeType: "text/csv",
          sizeLabel: "9 KB",
          resourceKind: "spreadsheet",
          previewText: "Line-item equipment grant budget totaling $4,850 across cold storage, shelving, and crates.",
          sheet: {
            columns: ["Category", "Item", "Qty", "Est. Cost"],
            rows: [
              ["Cold Storage", "Commercial Reach-In Cooler", "1", "$2,400"],
              ["Shelving", "NSF Steel Dry-Goods Racks", "4", "$960"],
              ["Transport", "Insulated Delivery Crates", "18", "$810"],
              ["Signage", "Multilingual Allergen Boards", "6", "$680"],
            ],
          },
        },
        {
          id: "att-sync-grant-pdf",
          filename: "Grant-Compliance-Checklist.pdf",
          mimeType: "application/pdf",
          sizeLabel: "198 KB",
          resourceKind: "pdf",
          previewText: [
            "MUTUAL AID GRANT CHECKLIST",
            "",
            `Review Meeting: ${grantLabel} · 18:00–19:00 · Oakridge Community Hub`,
            "",
            "Required Enclosures:",
            "- Signed fiscal sponsor letter (Oakridge Commons)",
            "- Line-item equipment budget CSV ($4,850 total)",
            "- Weekly household reach log (68 households served)",
            "- Two vendor quotes for cold-storage unit",
          ].join("\n"),
        },
      ],
      thread: [],
      suggestedEvent: {
        title: "Food Co-op Grant Review",
        date: grantMeetingDate,
        startTime: "18:00",
        endTime: "19:00",
        location: "Oakridge Community Hub",
        category: "community",
      },
      suggestedEvents: [
        {
          title: "Food Co-op Grant Review",
          date: grantMeetingDate,
          startTime: "18:00",
          endTime: "19:00",
          location: "Oakridge Community Hub",
          category: "community",
        },
      ],
    },
    {
      id: "mail-sync-robotics-lidar",
      accountId: "acc-campus",
      fromName: "Samira Okafor",
      fromEmail: "sokafor@oakridge.edu",
      toEmail: "alex.chen@oakridge.edu",
      subject: "Robotics Club — LiDAR Calibration Slides & Bench Slot",
      dateIso: syncTimestamp(4),
      preview: `3-slide calibration checklist for our ${lidarLabel} bay test in Makerspace Bay B.`,
      body: `Hey Alex,\n\nI exported the calibration checklist slides for Rover MK-II. Let's run the laser scan offset test on ${lidarLabel} from 17:00 to 18:15 in Makerspace Bay B so odometry is locked before Demo Night.\n\n— Samira`,
      isUnread: true,
      isStarred: false,
      isArchived: false,
      labels: ["Robotics Club"],
      attachments: [
        {
          id: "att-sync-lidar-slides",
          filename: "Lidar-Calibration-Notes.slides",
          mimeType: "application/vnd.folio.slides",
          sizeLabel: "1.1 MB",
          resourceKind: "slides",
          previewText: "3-slide Rover MK-II LiDAR extrinsics, wheel odometry gain, and safety cutoff procedure.",
          slides: [
            { id: "lc-1", title: "Sensor Extrinsics", bullets: ["Mount height 28.5 cm above chassis deck", "Verify 0.0 deg yaw against wall reference"] },
            { id: "lc-2", title: "Odometry Gain", bullets: ["Run 5 m straight corridor calibration pass", "Target drift under 1.5% across 3 trials"] },
            { id: "lc-3", title: "Cutoff Verification", bullets: ["Test E-stop relay under full load (<40 ms)", "Log rosbag snapshot to shared lab drive"] },
          ],
        },
      ],
      thread: [],
      suggestedEvent: {
        title: "LiDAR Calibration Session",
        date: lidarDate,
        startTime: "17:00",
        endTime: "18:15",
        location: "Makerspace Bay B",
        category: "club",
      },
      suggestedEvents: [
        {
          title: "LiDAR Calibration Session",
          date: lidarDate,
          startTime: "17:00",
          endTime: "18:15",
          location: "Makerspace Bay B",
          category: "club",
        },
      ],
    },
  ];
}
