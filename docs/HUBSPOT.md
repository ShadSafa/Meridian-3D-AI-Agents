# HubSpot

Reads your **open deals** from HubSpot and adds them to the pipeline after you have looked at them. It is read only: nothing is ever changed in HubSpot. Closed deals are not imported, because they would change the sales totals. A deal that was imported before is skipped, so importing twice makes no copies.

## 1. Create a private app in HubSpot
In HubSpot: Settings (gear icon) > Integrations > Private Apps > Create a private app. Under Scopes tick **read** access only:
- `crm.objects.deals.read`
- `crm.objects.contacts.read`
- `crm.objects.companies.read`
- `crm.objects.owners.read` (optional: lets the import show who owns each deal)
- `crm.schemas.deals.read` (lets the import read the pipeline's stage names)

Create the app and copy its **access token**. Treat it like a password: it goes in the server's `.env` only, never in chat, email or the repository.

## 2. Give it to the server
On the server, add to `.env`:

```
HUBSPOT_TOKEN=<the token>
HUBSPOT_APP_URL=https://app-eu1.hubspot.com   # your HubSpot address (EU accounts); leave out for the default
HUBSPOT_PORTAL_ID=150035029                    # your account number: gives each deal a link back to HubSpot
```

then restart: `docker compose -f docker-compose.traefik.yml up -d` (VPS) or restart `npm start`.

## 3. Import
Settings > **HubSpot** > Read my HubSpot deals. You see how many deals would be added, how HubSpot's stages map to your pipeline stages (a stage with the same name maps to it; every other starts at your first stage, so pick the right one in each drop-down) and who gets them. Then Import. The deals appear in the first stages you chose, with company, contact, email, phone and expected close date when HubSpot has them, and a link back to the deal.

## Notes
- HubSpot has no sales targets or office team, so imported deals go to one team member you pick. Move them later (or ask the head agent to reassign).
- Up to 500 deals are read at a time. A free account allows about 100 calls per 10 seconds; one read uses only a handful.
- Errors are shown in plain words: a rejected token, a missing permission (the card names it), a rate limit.
- Not included yet: updating cards already imported when HubSpot changes, and sending stage changes back to HubSpot. Both need your say-so first.
