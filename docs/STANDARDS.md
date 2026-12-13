# Standards (standards-hrc.com): HR consultancy and training template

First client of the HR vertical. Standards teaches, coaches and advises (Beirut HQ; Doha, Dubai, Riyadh, Jeddah). Built from their website, brand guide, corporate profile and 2026 training catalogue.

## Use it

```bash
scripts/new-client.sh standards --example standards --dir /docker --up
```

or copy `examples/standards/client.config.json` and `examples/standards/logo-*.png` into `public/` and run `npm start`.

The logos are transparent PNGs made from the supplied files: `logo-light.png` (navy lettering) is used on light surfaces (top bar, login, the office wall, white document pages) and `logo-dark.png` (cream lettering) on navy ones (document covers and header bands).

## What the office does

Every item is a **proposal** for a consulting service, an in-house training or a public speech event. It moves through:

| Stage | What the agent does |
| --- | --- |
| New enquiry | Matches the request to the catalogue, books a discovery call |
| Proposal sent | Prepares and emails the proposal (objectives, outline, fee) |
| Event planning | Date, venue, trainer, materials, attendee list |
| Invitations sent | Sends invitations with agenda, fee and RSVP deadline |
| Replies & RSVPs | Chases invitees who have not answered |
| Fees & payment | Invoices and collects fees |
| Delivered & paid (won) / Declined (lost) | Thank-you with certificates, or a gracious close |

The dashboard figure is **Fees collected**: money counts as attendee payments are recorded (see below).

**Company library.** `examples/standards/courses.json` holds all 127 courses of the 2026 catalogue with their introduction, objectives and outlines, and `library/` holds the catalogue PDF. Both are listed under `library` in `client.config.json`, shown as the "Company library" band at the top of the filing cabinet, and every rep uses them: a proposal for a catalogue course includes its real outline (on a navy course slide in PowerPoint, like the catalogue's course pages), and a remark such as "add the course outline" is applied from the catalogue. Copy `courses.json`, `logo-*.png` and `library/` into `public/` next to `client.config.json`.

Agents know the whole catalogue (about 100 courses in 8 categories) through the pack's persona. The full list with durations is in `examples/standards/catalogue.json`.

## Branding

Navy `#202A44`, Gold `#D0A030` (the accent), Montserrat for headings and Open Sans for body text (loaded from Google Fonts through `fontUrl`; remove `fontUrl` and `font` for offline installs). Voice: "We teach, coach, advise."

## Presentation template

`examples/standards/proposal-template.html` is a 7-slide proposal deck in the Standards style. Fill the `{{placeholders}}`, open it in a browser and print to PDF (landscape). The agents' proposal emails use the same structure.

## Attendees: RSVPs and payments

Each proposal has an **Attendees** tab (turned on by `"attendees": true` in the pack):

- **Event details:** date, RSVP-by date, venue, seats and fee per attendee.
- **Add attendees** by pasting lines (`Name, email, phone`, or just an email). Duplicate emails are skipped.
- **RSVP** per person: No reply, Confirmed, Maybe, Declined. The header shows confirmed vs seats and flags when the event is full.
- **Fees:** each attendee has a fee (waivable). Record one or several payments (transfer, card, cash, invoice); the status shows Unpaid, Part paid or Paid. Declined and waived attendees owe nothing.
- **Copy emails** (for the current filter, e.g. everyone with no reply) and **Export CSV**.
- The agents see the summary ("12 invited: 7 confirmed of 14 seats… $2,400 outstanding") in their Invitations, Replies and Fees prompts and in drafted emails.

Attendees are stored on the proposal, so they save and sync with it.

**Fees collected follows real payments.** Recording a payment adds it to the proposal owner's "Fees collected" (leaderboard, targets, dashboard, reports and the agent's revenue KPI) straight away; removing a payment or an attendee takes it back. Winning a proposal that has attendees adds nothing on top, so nothing counts twice. A proposal with no attendees still credits its value when it is won, as before. Deleting a proposal, reopening a won one, or changing its owner moves the credited money accordingly. The proposal's own value stays the quoted fee. **Contacts** shows each account's fees collected (attendee payments, at any stage) and an Open column of what is still to collect. **Reports** shows "Collected on proposals" and "Still to collect" tiles, and its stage chart counts open proposals at what is still to collect and the won stage at what was collected. The Pipeline's won column and the Overview's open pipeline follow the same rule.

**Monthly chart.** The 12-month revenue chart (Reports, Overview and the office TV) layers real money on the demo history: each payment lands in the month it was recorded, and a won proposal without attendees lands in the month it was won. This month's point is the team total minus money recorded in earlier months, so it always equals the headline figure. Months with nothing recorded keep the demo history. The 12-month total tile and the "vs last month" change use the same series. The demo payments on the seed data are not counted, so the starting figures stay as they are.

## Documents

Standards reps file a proposal deck (PPTX) at the Proposal stage, an invitation (PDF) at Invitations, an attendee list (XLSX) at Replies, and a fee statement (PDF) at Payment, in Standards navy and gold with Montserrat and Open Sans. Review them in the filing cabinet; see `docs/DOCUMENTS.md`.

## Not built yet

- Sending invitations, reminders and invoices: agents draft the emails; sending needs the client's mail or invoicing system connected through the adapter. Online payment links are not included either.
- Attendees do not sync to the client's own CRM (the adapter only carries the proposal).
- The Standards logo artwork is not included; the wordmark is text.
