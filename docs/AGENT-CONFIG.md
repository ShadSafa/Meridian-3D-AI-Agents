# Agent Config popup

Right-click any agent in the 3D office and choose **Config…** (also: Settings → Team & characters → **Config**, or the **Config** button on an agent's card).

| Agent | Tabs |
|---|---|
| Team member (rep, agent, recruiter…) | Profile · Look · Behaviour · AI model |
| Head agent (Neon in the sales pack) | Profile · Look · Behaviour · AI model |
| Coach (Nova in the sales pack) | Profile · Behaviour · AI model |

## What you can change

**Profile** – name, role, monthly target, current figures, desk activity (typing / on the phone).

**Look** – team/outfit colour, skin tone, hair style and colour, outfit, accessory, with a live 3D turntable.

**Behaviour**
- *Active* – a paused agent takes no work.
- *Autonomy* – office default, act on their own, or ask for approval before moving an item.
- *Skill* – how often the agent wins at the final stage.
- *Tone of voice* and *Custom instructions* – added to every prompt the agent uses (status lines, emails, coaching or commands). Plain English.
- *Email sign-off* – what the agent signs emails with.

**AI model** – pick a model for this agent and set its creativity. Agents may only choose models the server allows:

```
LLM_ALLOWED_MODELS=claude-haiku-5-5,claude-sonnet-5-5
```

Leave it empty and every agent uses the office model. The server ignores any model not on the list, so the client's key can't be pointed at an unapproved model from the browser.

## Where it is stored

Team members: on the member record (same place as their look and numbers, so it travels with workspace export/import). Head and coach: `settings.agents` in the same workspace. **Reset to defaults** on those returns to the office pack's values.
