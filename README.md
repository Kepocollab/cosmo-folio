# Folio (CosmoFolio)

**Turn a campus email into a plan.** CosmoFolio is a student workspace that connects course resources, calendar events, and campus mail so deadlines and documents don't get lost between tabs.

[Try the live demo](https://cosmo-folio-three.vercel.app/) · [Cosmo Hacks 2026](https://cosmohacks.devpost.com/) · [Design documentation](DESIGN.md)

Built for **Cosmo Hacks 2026 · College / University division**.

## Try it in under a minute

1. Open **Mail** and choose a sample message with a deadline or attachment.
2. Select **Add to Calendar** to create a prefilled event. Open the event to see the link back to the original message.
3. Select **Save to Resources** on an attachment, then open it in **Resources** without searching your inbox again.

Start with the included Oakridge University sample workspace. No account or API key is required. The demo inbox is fictional: it does not connect to your real mailbox or send external email.

## Screenshots

**From a campus email to a plan.** Save the office-hours slot to Calendar and the study guide to Resources from the same message.

![CosmoFolio Mail showing a sample midterm email with Add to Calendar and Save to Resources buttons](docs/screenshots/mail-to-plan.png)

**Course materials in one view.** Browse notes and documents by course or file type.

![CosmoFolio Resources showing course notes and PDF handouts in a grid](docs/screenshots/resources.png)

**Every saved document stays linked.** Open the saved study guide in Resources to see the PDF masthead along with direct chips back to the source email and its scheduled office-hours event.

![Folio Resources PDF reader showing CS 201 Midterm Scope with linked source email and calendar event chips](docs/screenshots/linked-pdf-reader.png)

## What you can do

| View | What it offers |
| --- | --- |
| **Resources** | Browse folders and files, import local documents, edit Markdown notes, and preview slides and spreadsheets. |
| **Calendar** | Switch between month, week, and agenda, move events, and import or export `.ics` calendar files. |
| **Mail** | Read sample threads, preview attachments, and turn a message into an event or save its attachment. |

Changes are stored in the browser. Use **Settings** to export or import a JSON backup or reset the demo. Workspace changes do not sync across devices. The app includes light and dark themes and a keyboard command palette (`⌘K` on macOS).

## Run locally

```bash
npm ci
npm run dev
```

Open the URL Vite prints (default: `http://localhost:5178`).

Built with React, TypeScript, Vite, Tailwind CSS, and Motion. The workspace state lives in `src/store`, sample data in `src/data`, and the three views in `src/components`.

### Project checks

```bash
npm run guard
npm run typecheck
npm test
npm run build
```

The guard scripts use Python 3. After building, `python3 scripts/qa_verify_localhost.py` runs the browser checks in the project's QA environment.

## AI use

AI coding assistants helped scaffold components and tests, draft documentation, and write QA scripts. The project keeps its scope to three connected views and uses repository checks for code and UI constraints.

## License

[MIT](LICENSE).
