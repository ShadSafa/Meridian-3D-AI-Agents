# AI providers

Meridian HQ talks to an LLM through a small gateway built into the server (`server/`). The browser never sees an API key.

```
browser  ->  /api/llm/chat  ->  gateway (holds the key)  ->  Claude / OpenAI / OpenRouter / Ollama / any OpenAI-compatible API
```

## Default: Claude (Meridian's key)

Set these in the client's `.env`:

```bash
LLM_PROVIDER=anthropic
LLM_API_KEY=sk-ant-...           # Meridian's key, kept on the server
```

The default model is `claude-haiku-5-5` (fast and cheap, which suits the many small background calls the agents make). Override with `LLM_MODEL`, for example `claude-sonnet-5-5` for better writing quality.

## Client brings their own LLM and key

Two ways, both server-side:

1. **From the dashboard (no SSH).** Set `ADMIN_TOKEN` in `.env`. The client opens **Settings → AI assistant → Change AI provider or API key**, enters the token, picks a provider, model and key, and presses Save and then Test. The key is stored in `data/llm.json` on the server (file mode 0600, kept in the Docker volume) and only its last 4 characters are ever shown again. **Use server default** removes it.
2. **From `.env`.** Change `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` and `LLM_BASE_URL`, then `docker compose up -d`.

A key saved from the dashboard wins over `.env`.

| `LLM_PROVIDER` | Talks to | Needs |
|---|---|---|
| `anthropic` | Claude API | key |
| `openai` | OpenAI | key, model (default `gpt-4o-mini`) |
| `openrouter` | OpenRouter (hundreds of models) | key, model |
| `ollama` | Ollama on the VPS or elsewhere | model; base URL if not on the VPS host |
| `custom` | Any OpenAI-compatible server (vLLM, LM Studio, Azure-style gateways, a client's private endpoint) | base URL, model, key if the server needs one |
| `none` | No AI. Agents use the built-in rule-based assistant | nothing |

Tool calling is required for the head agent's commands ("follow up a client"); every provider above supports it for capable models.

## Cost and safety controls

- `LLM_DAILY_CALL_LIMIT` (default 5000) is a hard cap per day. `RATE_LIMIT_PER_MIN` (default 90) limits each visitor.
- `ACCESS_PASSWORD` puts HTTP Basic auth in front of the whole dashboard, so strangers cannot spend the client's key. Use it (or a VPN) until proper user login ships in Phase 2.
- Output is capped at 1024 tokens per call.
- If the provider fails or no key is set, the dashboard falls back to its built-in assistant, so the demo never breaks.

## Local development

```bash
cp .env.example .env       # add LLM_API_KEY
npm run server             # gateway on :3000
npm run dev                # dashboard on :5173, /api proxied to the gateway
```

## AI usage and budget

The gateway counts the tokens of every call it makes (input and output, from the provider's reply) and keeps the totals in `DATA_DIR/usage.json`, so they survive restarts. Each call is tagged with the agent (rep, head, coach) and the job (deal work, email, coaching, chat, document).

- **Prices:** `server/prices.json` holds one entry per model, in US dollars per million tokens. They are **estimates**: check them against your provider's price list and edit them. A model with no entry is counted in calls and tokens but not in cost.
- **Budget:** Settings > AI usage and budget. Set a monthly amount and choose what happens at 100%: stop AI calls (everyone uses the built-in offline text until the month ends or the budget is raised) or keep going and warn. A warning appears at 80% either way.
- **Who can change it:** an admin (`ADMIN_TOKEN` or a signed-in admin). On a single-user install with neither, anyone can.
- **Set a hard limit with your provider too.** The app counts only the calls it makes itself. In the Anthropic Console, set a monthly spend limit on the workspace for the key you use here.
