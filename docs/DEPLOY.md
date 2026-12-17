# Deploying on a VPS that already runs Traefik

Used for the Standards office on the Hostinger VPS (next to Paperclip). Nothing else on the server is touched: the app lives in its own folder and publishes no port.

1. DNS: an A record for the domain pointing at the VPS.
2. `git clone <repo> /docker/meridian-hq-standards && cd /docker/meridian-hq-standards`
3. Create `.env` (see `.env.example`): `CLIENT_SLUG`, `DOMAIN`, `LLM_PROVIDER`, `LLM_API_KEY`, `ADMIN_TOKEN`, `ADMIN_USER`, `ADMIN_PASSWORD`. Type the secrets on the server; never commit `.env`.
4. `docker compose -f docker-compose.traefik.yml up -d --build`
5. Check: `docker compose -f docker-compose.traefik.yml ps` shows healthy; open `https://<domain>`.

Traefik finds the container through its Docker labels and gets the certificate (Let's Encrypt, HTTP challenge) the first time the domain is opened. `TRUST_PROXY=1` is set by the compose file so the rate limits count each visitor, not Traefik.

Update: `git pull && docker compose -f docker-compose.traefik.yml up -d --build`. Back up `./data` (workspace, users, usage, stored documents).
