---
name: council
description: The council in Dungeons & Deployments. The player questions the party before a campaign or a crawl, such as how the Fighter will handle a room or what worries the Paladin, and each class answers in its own voice from the real plan. Use after the briefing, or whenever the player wants to ask a class what it's thinking.
argument-hint: "[a class and a question]"
---

# The council

After the briefing, the player can question the party. Each seat answers for its own part of the work, from the real plan, in its own voice.

1. Take the player's question and who it's for. "Everyone" means each class in the party, plus the Wizard for the plan and the Paladin for the risks.
2. For each seat asked, dispatch its agent (dungeons:fighter, dungeons:wizard, dungeons:paladin, dungeons:cleric, dungeons:rogue, dungeons:ranger, dungeons:bard), several at once when several are asked. The brief carries:
   - the player's question, word for word
   - the briefing, and the plan or the map it rests on
   - the line: "This is the council: answer only, and build, change or roll nothing."
3. Each answers in under 120 words, as itself: how it would tackle it, what it's unsure of, and what would raise its odds. Honest beats confident: "I don't know yet" with what would settle it is a good answer.
4. Show the player each answer under the seat's name, word for word. If two seats disagree, say so in a line, and leave the call to the player.
5. Record the exchange in the ledger with `campaign_update` `note`: "Council: <seat> on <question>: <the answer in a line>".

Hold the council before the crawl starts or between rooms, not while a Fighter is in a room: once the crawl is on, the plugin holds any Fighter whose brief doesn't name one room.

If an answer changes the plan (a room to split, a buff to grant, a fog tile to scout, a question for a person), offer it to the player as the next step: re-plan with the Wizard, grant at the muster, send a Rogue, or send the Herald.
