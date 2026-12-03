# Recipe: the quest needs more buffs than the party can carry

**Signal:** at the muster, the skills this quest needs don't fit in the party's buff slots at its current level.

Running out of slots is a sizing check you get for free. Slots are the context budget, so a quest that needs more than the party can carry is asking each agent to hold more than it can use well. Don't force it through. Read the signal first.

## Two readings

Lay out the skills the quest needs and group them by terrain (payments, schema, front end, infra, a vendor API).

| What you see | Reading | Fix |
|---|---|---|
| The skills span **different terrains**: payments, a migration and accessibility in one quest | **The quest is too big.** It's several quests wearing one ticket. | Split it in the tavern. |
| The skills are **one terrain in fragments**: `stripe-webhooks`, `stripe-refunds`, `stripe-idempotency` | **The skills are too narrow.** | Forge them into one broader skill. |

When both are true, merge the fragments first, then check again. If it still doesn't fit, split.

## Split the quest (too big)

1. Go back to the tavern (`/dungeons:tavern`).
2. Make each terrain group its own quest, small enough that one party at this level can carry its skills.
3. Order them so each one leaves a save point the next can build on.
4. Rate each with `questDc`. Take the first; the rest stay on the board.

## Forge the fragments (too narrow)

1. Check the Vault: skills that keep showing up together in loadouts are candidates.
2. At the next Round Table, propose one merged skill named for the terrain (`stripe-api`, not `stripe-refunds`), keeping only what the party actually used.
3. Forge it (`/dungeons:reforge`) and retire the fragments. The merged skill starts proving like any new skill.

## Don'ts

- Don't drop a needed skill just to make it fit. The room that needed it will roll worse, and the Round Table will flag it later.
- Don't stuff the extras into a class's base sheet to dodge the limit. Base sheets are for skills the class needs on nearly every quest.
- Don't equip a skill from the wrong terrain to fill a gap. It gives nothing and still takes a slot.

## Example

> **Quest:** "Add team billing with a usage dashboard."
> **Skills needed:** `rails-migrations`, `stripe-api`, `stripe-webhooks`, `charts`, `lens-clarity`. The Fighter carries 2 at level 2.
>
> Readings: three terrains (schema, payments, front end), so the quest is too big. And `stripe-api` plus `stripe-webhooks` are fragments of one terrain.
>
> Fix: forge `stripe-webhooks` into `stripe-api`. Split into "Billing schema and Stripe plans" (schema and payments) and "Usage dashboard" (front end, with the Lens of Clarity). Each now fits.
