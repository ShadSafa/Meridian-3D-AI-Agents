# Documents and the filing cabinet

Reps write real documents (PDF, PowerPoint, Excel, Word) in the client's colours and fonts and file them in the **filing cabinet** in the 3D office. You review them, write remarks, and send them back for corrections.

## What you see

- **The cabinet** stands on the open floor facing the default camera. Its label shows how many documents are filed and how many wait for your review. Click it to open the library.
- **The library** is a set of shelves with one folder per card (proposal/deal). The folder colour follows the card's stage; a dot means something waits for you. Filter by type or search by client. Open a folder to see its documents.
- **Each card** also has a **Documents** tab (and a paperclip count on its pipeline card). Everything a rep files is attached to the card that asked for it.

## The review loop

1. **Download** the file and read it on your computer.
2. In **Review**, add one or more remarks ("add a slide on pricing", "use the early-bird fee").
3. **Send back to the rep.** The rep revises the document into a new version (v2, v3...). Older versions stay downloadable.
4. **Approve** it when it is right. Documents can be deleted too.

With the AI online, the rep rewrites the document from your remarks. With the AI offline, your remarks are added to the document as a "Revisions requested" section so nothing is lost.

## Document skills

A rep can make a format if they have its skill (Config > Skills): **PDF documents**, **PowerPoint decks**, **Excel sheets**, **Word documents**. Asking a rep from a card's Documents tab teaches them the skill automatically. Reps also file documents on their own as they work, when the pack says so.

Types: Proposal (PPTX, DOCX, PDF), Invitation (PDF, DOCX), Attendee list (XLSX, PDF), Fee statement (PDF, XLSX), Status report (DOCX, PDF). The content comes from the card: client, programme, dates, venue, fees, attendees and payments, plus a short AI-written introduction when the AI is online.

## Pack settings

```jsonc
// In the pack: documents filed automatically when a rep finishes work at a stage
"docs": { "auto": { "Proposal": [{ "kind": "proposal", "format": "pptx" }],
                    "Payment":  [{ "kind": "statement", "format": "pdf" }] } },
// Roster members can start with skills
"roster": [{ "name": "Omar", "skills": [{ "name": "PowerPoint decks", "level": 4 }] }]
```

## Brand colours and fonts

In `client.config.json`:

```json
"docTheme": { "primary": "#202A44", "accent": "#D0A030", "ink": "#2B303B", "muted": "#5A6173", "paper": "#F6F7FA",
              "headingFont": "Montserrat", "bodyFont": "Open Sans", "footer": "STANDARDS · standards-hrc.com" }
```

Without `docTheme`, documents use neutral colours with the office accent and Arial. Word and PowerPoint files name the fonts, so they look right on computers that have them installed (otherwise the viewer substitutes one). PDFs always use Helvetica, because fonts are not embedded.

## Where files are stored

The files live on the server in `DATA_DIR/files` (back this folder up with `workspace.json`); the workspace keeps their details on the card, so they sync like everything else. With no server (plain `npm run dev`) they stay in the browser. Deleting a card deletes its files.

## Not included yet

- Reps walk to the cabinet and stand at it before the file appears (up to 40 seconds, then it is filed anyway, for example if a meeting starts). The walk only shows in the browser that made the document.
- Documents are made in the browser that triggers them. An agent working while nobody has the dashboard open will file nothing until someone does.
- No logo images: the wordmark is text. A client logo can be added to the renderers in `src/docs/render.js`.

## Approval before the rep carries on

When a rep files a stage document (`docs.auto`, e.g. the proposal), the card **stops at that stage** whatever the autonomy setting. The rep presents the document in the cabinet and an item appears under "waiting for your approval". Approving the document (in the cabinet, or the tick on the approval item) moves the card on; sending it back with remarks makes the rep revise it, and it still needs your approval. Rejecting the approval item opens the card's folder in the cabinet. Documents you request yourself never hold a card.

## Design and company library

PowerPoint decks follow the client's catalogue style: warm paper background, navy lettering, titles with a light first part and a bold last word, the logo at the top, the website at the bottom, and a navy "course page" for outlines. Colours, fonts, logos and the website come from `docTheme`, `logo` and `docTheme.web` in `client.config.json`. `library.catalogue` (a JSON list of courses) and `library.files` (downloads such as the catalogue PDF) are the company library; see `src/library.js`.

When a remark cannot be applied without the AI model (offline), the rep leaves it open and says so instead of pasting it into the document.

## Choosing a course, adding courses and fonts

- **Course dropdown and search.** A search box above the list looks through titles, categories, objectives and outlines. Creating or editing a card shows a "Course from the catalogue" list grouped by category. Picking a course sets the title and remembers the course, so its proposal carries the real objectives and outline (no title matching needed).
- **Adding courses.** Open the cabinet and use "Add a course" in the Company library band, or add entries to `public/courses.json` (same fields as the existing ones). Courses added in the app are saved with the shared settings.
- **Fonts.** Put the font files in `public/fonts/` and list them in `client.config.json`, e.g. `"fonts": [{ "family": "Montserrat", "weight": 400, "url": "/fonts/Montserrat-Regular.ttf" }, { "family": "Montserrat", "weight": 700, "url": "/fonts/Montserrat-Bold.ttf" }]`. The app loads them, and PDFs embed any `.ttf`/`.otf` files whose family matches `docTheme.headingFont` / `bodyFont`. PowerPoint and Word only name the font, so it shows on computers that have it installed.

## The PowerPoint template

Decks follow the company's proposal template: a split cover (year, badge, title, "Prepared for", date, contact and motto), content slides with a navy band, logo and gold rule, white cards with gold bars, a pricing slide, a navy course page, and a closing slide with the office details and next steps. The wording on the cover and closing slides comes from `docTheme` in `client.config.json` (`badge`, `tagline`, `motto`, `company`, `whyName`, `highlights`, `address`).

## When a rep says the AI is needed

Without a connected AI model a rep can only add the course outline from the catalogue (after you pick the course on the card). Anything else in a remark stays open. To connect the AI, sign in as an admin, open **Settings → AI assistant → Change AI provider or API key**, pick Anthropic Claude, paste the key, Save and Test. Or put `LLM_PROVIDER=anthropic` and `LLM_API_KEY=...` in a `.env` file next to `package.json` and restart `npm start`. The key stays on the server (see `docs/LLM-PROVIDERS.md`).

## Trainer bios and the timeline

On a card's **Details** tab, add the trainers (name, role, credentials, responsibilities, industry context) and the milestones (name, date, who is involved). The proposal then gets a "Trainer Bios" slide (three per slide, initials in the circle) and a "Timeline & Milestones" slide, in the template's look. They are left out when the card has none. In Word, PDF and Excel they appear as tables.

## The trainer library

The **Team** tab has a **Trainers** list shared by every rep: name, role, credentials, industry context and an optional photo (shrunk to a small square). On a card's Details tab, **Add from the trainer library** copies a trainer into that card's Trainers list, where you add what they do on this programme. The photo then appears in the circle on the Trainer Bios slide. Removing a trainer from the library does not change cards that already have them.

## What a rep can do from a remark

Remarks about the **course outline or objectives**, the **trainer bios** or the **timeline** are applied straight from the card (course, Trainers and Timeline on the Details tab), with or without the AI. Remarks about the logo re-draw the document in the company design. Everything else goes to the AI model when it is connected. If the card has no trainers or timeline, the rep says so instead of guessing.
