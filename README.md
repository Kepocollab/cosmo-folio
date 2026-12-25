# Folio (CosmoFolio)

**Turn a campus email into a plan.** Folio (CosmoFolio) is a local-first student workspace connecting Mail, Calendar, and Resources. When a course email contains an appointment and a study guide, students can save both in one step and reopen the original message and guide from their calendar later.

[Live demo](https://cosmo-folio-three.vercel.app/) · [Source code](https://github.com/Kepocollab/cosmo-folio) · [Cosmo Hacks 2026](https://cosmohacks.devpost.com/) · [Design system](DESIGN.md)

Built for **Cosmo Hacks 2026 · College / University division**.

## Try it in under a minute

1. Open **Mail** and select Prof. Brooks' midterm email (*CS 201 Midterm Scope & Extra Office Hours*). Click **Plan this email** to add the extra office-hours slot to Calendar and save the attached midterm study guide to Resources.
2. Click **In Calendar · View**, then open **CS201 Midterm Guide** from the event. The guide links back to the event and the original course email.
3. Reload the page, open the study guide again in **Resources**, and follow those links back to Calendar and Mail to verify the plan persists locally.

For a broader walkthrough, use **Fetch mail & PDFs** (`⌘⇧M`) to scan inbox threads and build the **AI Mail & PDF Digest**, or explore the **Workspace Sidebar** (`⌘⇧B`) and **Folio AI** (`⌘J`).

Start with the included Oakridge University sample workspace. No account or API key is required (offline Local AI works out of the box, with optional BYOK Gemini 2.5 Flash). The demo inbox is fictional: it does not connect to a real mailbox or send external email.

## Cross-tab dataflow

```mermaid
flowchart LR
  M["Mail (threads, .eml / paste import)"] -->|"Plan this email / Add to Calendar"| C["Calendar (Month, Week, Agenda)"]
  M -->|"Save to Resources"| R["Resources (notes, handouts, PDFs, slides, sheets)"]
  C <-->|"linkedEventIds / linkedResourceIds"| R
  C -->|"sourceMailId / Reply"| M
  R -->|"sourceMailId / Share"| M
  R --> LS["localStorage"]
  C --> LS
  M --> LS
  R --> IDB["IndexedDB (local .pdf blobs)"]
  C --> ICS[".ics import / export"]
  R --> JSON["JSON workspace backup"]
  C --> JSON
  M --> JSON
```

## Screenshots

**From a campus email to a plan.** Turn an office-hours slot into a Calendar event and save the midterm study guide to Resources right from the same message.

![Folio Mail showing a sample midterm email with Add to Calendar and Save to Resources buttons](docs/screenshots/mail-to-plan.png)

**Every saved document stays linked.** Open the saved study guide in Resources to read the formatted handout alongside direct chips back to the source email and its scheduled event.

![Folio Resources reader showing CS 201 Midterm Scope with linked source email and calendar event chips](docs/screenshots/linked-pdf-reader.png)

**Course materials in one view.** Browse notes, handouts, decks, spreadsheets, and diagrams by course folder or file type.

![Folio Resources showing course notes and handouts in a grid](docs/screenshots/resources.png)

**Pure black (`#000000`) dark theme.** Switch themes smoothly with full contrast parity across the fixed 42-cell Month grid, Week timeline, and Agenda view.

![Folio Calendar in pure black dark theme showing the month grid](docs/screenshots/calendar-dark.png)

## What you can do

| View | What it offers |
| --- | --- |
| **Resources** | Browse folders and files, import local files, edit Markdown notes and slide decks, edit CSV spreadsheets with live sums, and follow linked events or emails. |
| **Calendar** | Switch between a fixed 42-cell Month grid, overlap-aware Week view (drag-move & 15-min resize), and Agenda; import/export RFC 5545 `.ics` files. |
| **Mail** | Read fictional threaded accounts, bulk-import `.eml` / `.mbox` mailboxes or pasted text, run **Fetch mail & PDFs** (`⌘⇧M`) to auto-file attachments and build an **AI Mail & PDF Digest** with **Schedule all** + Undo, detect multiple events with overlap cues, and bundle actions with **Plan this email**. |
| **Sidebar & Folio AI** | Toggle the pinnable **Workspace Sidebar** (`⌘⇧B`) for inboxes, favorites, folders, and upcoming items; use the draggable **Folio AI** floating bar (`⌘J`) that docks into a resizable, retractable right side panel with offline Local AI or optional Gemini 2.5 Flash (BYOK). |

> **Honesty note on PDFs, AI & sync:** Folio supports Markdown-backed handouts, base64 `.eml`/`.mbox` text extraction, and local IndexedDB binary `.pdf` upload/download — no cloud sync or backend server. Workspace metadata persists in `localStorage` (`cosmo-folio.workspace.v1`) and uploaded `.pdf` binaries stay in browser IndexedDB on this device. Folio Local AI runs 100% locally; if you opt into **Gemini 2.5 Flash (BYOK)**, your API key stays in browser `localStorage` and prompts go directly to `generativelanguage.googleapis.com`.

## Keyboard shortcuts

| Shortcut | Scope | Action |
| --- | --- | --- |
| `⌘1` / `⌘2` / `⌘3` | Global | Switch to Resources, Calendar, or Mail |
| `⌘K` | Global | Open command palette & quick event add |
| `⌘⇧B` | Global | Toggle workspace sidebar (drawer or pinned) |
| `⌘J` | Global | Toggle Folio AI floating bar / docked right panel |
| `⌘⇧M` | Global | Fetch all mail & embedded PDFs into Resources + AI Digest |
| `j` / `k` | Mail, Resources | Move to next or previous item |
| `Enter` | Resources | Open highlighted resource |
| `a` | Mail | Add email to Calendar |
| `c` | Mail | Compose a new message |
| `s` | Mail | Star or unstar the open message |
| `u` | Mail | Toggle read or unread status |
| `n` | Resources | Create a new resource |
| `f` | Resources | Toggle favorite on active resource |
| `g` / `l` | Resources | Switch between Grid and List views |
| `m` / `w` / `a` | Calendar | Switch between Month, Week, and Agenda views |
| `/` | Active tab | Focus search input |
| `Esc` | Global | Close top-most popover, modal, reader, or reply |

## Run locally

```bash
npm ci
npm run dev
```

Open the URL Vite prints (default: `http://localhost:5178`).

Built with React 19, TypeScript, Vite, Tailwind CSS, and Motion. State lives in `src/store`, sample data in `src/data`, parsers/codecs in `src/lib`, and the three views in `src/components`.

### Project checks

```bash
npm run guard
npm run typecheck
npm run typecheck:tests
npm test
npm run build
```

The guard scripts use Python 3. To run the localhost browser verification script after `npm run build`, install Playwright first:

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/qa_verify_localhost.py
```

## AI Tool Usage Disclosure

Transparently disclosing AI assistance per **Cosmo Hacks 2026** rules: AI coding assistants were used for scaffolding, iterative React/TypeScript/CSS code generation, automated QA and static guardrail scripting, documentation drafting, and visual/motion audit checks. Architectural decisions, scope limits (3 tabs, local-first storage, fictional demo data), `DESIGN.md` standards, and automated verification gates (`guard`, `typecheck`, `test`, `build`, and multi-viewport QA) were directed, reviewed, and enforced throughout development.

## License

[MIT](LICENSE).
