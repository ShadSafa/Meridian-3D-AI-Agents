# Demo: Finance

Invoices, payment follow-up and collections.

**Goal of this part of the demo:** Invoice, follow up and collect, and show Collected on the wall chart.

**Lead and approver:** CEO. **Team:** Jad.

## 1. Sample data

Type these into the card (or let the prompt below create it):

| Field | Sample value |
| --- | --- |
| Opened by | Signed sale (automatic) or by order |
| Client | Gulf Logistics |
| Amount | 9,500 USD |

## 2. Prompts to type to the CEO

Replace D+n with a real date in YYYY-MM-DD form (for example D+10 becomes the date ten days from the demo day).

```text
Invoice Gulf Logistics for the first instalment, 4750 USD
Move the Gulf Logistics invoice to Collected
```

## 3. The steps, in order

1. **Invoice due.** Jad prepares the invoice (PDF); it waits for approval.
2. **Invoice sent.** Jad follows the invoice for 7 days.
3. **Overdue.** Payment reminder (MD) waits for approval; nothing is sent.
4. **Collected.** Payment receipt (PDF) is made. The Collected bar on the wall chart goes up.

**What the audience should have seen at the end:** A collected invoice and an updated Collected figure.

**If there is time:**
- Written off makes a credit note (PDF).

## 4. The pipeline's steps (from the app)

| # | Step (as shown in the app) | The AI rep's job | Target time |
| - | - | - | - |
| 1 | Invoice due | Preparing the invoice | 2 business days |
| 2 | Invoice sent | Following the invoice | 7 days |
| 3 | Overdue | Chasing the payment | 3 business days |
| 4 | Collected (finished) |  |  |
| 5 | Written off (closed) |  |  |

To move a card by order, use the step's internal name (for example "Move Al Futtaim to Training won"). The full table with who does each step, documents and handoffs is in [../PIPELINE-MAP.md](../PIPELINE-MAP.md) and in the app under Pipeline > Process map.

4 open steps. Nothing is sent to a client at any step: documents wait for approval.
