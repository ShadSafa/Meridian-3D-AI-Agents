# Skills (SKILL.md)

A skill is a Markdown file that tells an agent how to do part of its job, or tells every agent a rule of the company. Skills are text in the agent's prompt. A skill cannot change settings, move a card, send anything or call a tool.

## The file

```markdown
---
name: proposals-and-pricing
description: Build client proposals and quote training fees
scope: role            # role (an agent's own skill) or company
tags: [proposal, pricing, pptx]
apply: relevant        # company skills only: always or relevant
---
# Proposals
Steps, rules, templates, examples ...
```

- `name` is required (or the first `# Heading` is used). The text after the header is required.
- `tags` decide when a skill fits a job: a tag that appears in the job (its stage, document or question) makes it match.
- `<!-- notes for people -->` are kept in the file and never sent to the model.
- A file can be up to 100 KB. Files over 20 KB are kept in the server file store, and the workspace holds a summary.

## Where skills live

| Who | Where to manage | Stored in |
| --- | --- | --- |
| A team member | Team tab > Config > **Skills** | the member |
| The head agent, the coach | Config > **Skills** | `settings.agents.head` / `.coach` |
| The whole company | Settings > **Company skills** | `settings.skills` |

Each tab can upload one or more `.md` / `.txt` files, write or paste one (with a Write / Preview switch), rename, download and remove. A badge shows whether a skill is a **Starter** (shipped with the pack), **Mine** (uploaded or edited), **Converted** (from the old skill list) or built in.

## Document abilities

PDF, PowerPoint, Excel and Word are four built-in skills, switched on per agent. An agent can file a document in the cabinet only if it has that ability. Agents that had the old skill chips keep their abilities: the chips are converted when the workspace loads.

## What reaches a prompt (`src/ai/skills.js`, `src/skills.js`)

1. **Company rules** marked *Always apply*: every agent (reps, the head agent and the coach).
2. **The agent's own skills.** A skill that matches the current job (by its tags or name) is included in full; one that does not shows only its outline.
3. **Company skills marked *When relevant*** that match the job.

Company rules come first and win over a personal skill. Each skill is trimmed to its headings when long, and the whole block is capped at about 6,000 characters, which keeps the AI cost per call down. Rep work, emails, documents, coaching and the head agent's chat all use it.

## Starter skills for a pack

Files in `src/packs/skills/<pack id>/` ship with the pack:

- `company/*.md`: company skills (rules, voice, pricing, accreditation for Standards)
- `roles/<member id>.md`: the skill of the roster member with that id
- `head.md`, `coach.md`: the head agent's job description and the coach's playbook

A new workspace starts with them, and **Add a starter** on any Skills list restores one that was removed. The Standards starters are drafts from `standards.json`. They state no fee, rule or accreditation that is not in the pack, so replace them with the company's own files.

## Delegating a job by skill

Tell the CEO to hand a job to whoever has the skill: "Delegate the job of creating the email signature", "Get someone to design the LinkedIn banner", "Ask Yara to write the welcome note", or "Who can create an email signature?". The CEO reads every rep's SKILL.md files (name, tags, description and the text inside), picks the best fit (then the least busy), calls them in, and the rep does the job with those skills in their prompt. The finished piece comes back in the chat and the AI workforce log. If nobody's skills cover it, the CEO says so and names the skills the team has. This needs the AI to be online; the choice of rep does not.

## Jobs the CEO hands to one rep

"Delegate the job of creating the email signature" (or the same ask in plain words) picks the rep whose skill files fit best. The job gets its own card, owned by that rep, in the Content pipeline (the first pipeline if there is none). The rep writes it with their skill in the prompt and files it as a document in the filing cabinet, ready for your review, and it is listed with the other jobs waiting for your approval (approving releases it; nothing else moves). It is Word unless the order says spreadsheet, slides or PDF. The chat only reports that it is done and on which card. You can read it, download it or send it back with remarks from the card, like any other document.

Email signatures are the exception: they are laid out by the app from the company's document theme (`docTheme` in `client.config.json`: logo, heading and body fonts, colours, offices, website, and the tagline from the order or the footer), so they look the same every time and work without the AI. The document holds the template and, when the order is for all staff, one signature per active person with their name and role filled in. Phone and email stay as [brackets] because the app does not know them.
