# Proposal from a brief

Give the head agent a brief in the chat (a long message that asks for a proposal or deck and lists topics, a sequence or requirements). He does none of the work himself: he plans it, hands each task to the team member whose skills fit, and checks what comes back before it reaches you.

## What happens

1. **Plan.** the head agent reads the brief (client, topics, the sequence of the deck, who owns it, fees and attendees if stated) and opens a card for it. The person named in the brief ("Give that to Nour") owns it.
2. **Delegate.** Each task goes to the member whose SKILL.md skills match it best (research to the analyst, content to the content designer, trainers to the lead trainer, fees to pricing). They walk to the head agent's office to be briefed, then work.
3. **Research.** The analyst researches the client. With the Anthropic provider this uses web search; if that is not available the answer comes from general knowledge and is clearly marked as not verified.
4. **Topics: catalogue first.** Each topic is looked up in the company catalogue. A topic that is there uses the real course introduction, outline and objectives. One that is not is researched and suggested, and marked as a suggestion with the closest catalogue courses listed.
5. **Trainers** come from the trainer library. If the library has no details to match them to topics they are proposed in library order and marked "please confirm".
6. **Fees.** If the brief has no fees, the fees task waits for you: enter one fee per training and the number of attendees (20 by default) in the card's **Project** tab. "Continue without fees" shows "To be confirmed". Nothing is invented.
7. **The deck** is written by the owner in the order the brief asked for (for each topic: Introduction, Outline, Objectives) and filed in the cabinet.
8. **The head agent checks it** against the brief: every section present and in order, no placeholder text, fees and trainers in. A problem stops it; otherwise it goes to your approvals with notes for you to look at. A task that comes back wrong is sent back once.

Nothing is sent to a client. The card's **Project** tab shows each task, who has it, what it found, the research and its sources, and the head agent's check.

## Notes

- Up to the parallel limit (Settings, default 4) run at once, one per person.
- The state is saved on the card (`deal.project`), so it survives a reload and is shared like the rest of the workspace. A project left running is picked up again by the browser that runs the agents.
- Web search is billed by the provider per search. Searches are counted in Settings > AI usage and budget (`webSearchPerCall` in `server/prices.json`, an estimate). If your Anthropic organisation has not enabled web search, research falls back to general knowledge.
- The logic is in `src/projects.js` (pure, tested) and `src/ai/projects.js` (the run).
