---
name: setup
description: Check that Dungeons & Deployments is ready to play in this project. Reports what's set up and what's missing (the dungeon table pane, Linear for the war table, Jev for the crystal ball, git and GitHub for save points and PRs) with the fix for each. Use after installing the plugin, or when something on the table isn't working.
---

# Setup check

Check each item below without changing anything, then give the player one short list: what's ready, what's missing, and the exact fix for each missing item. Only Claude Code and git are required; everything else is optional and the game plays without it.

1. **The dungeon table.** Call `campaign_update` with no fields. If the tool exists, the plugin's mod is loaded and the pane works: run `/dungeon-table` to open it. If there's no `campaign_update` tool, this Claude Code build doesn't run mods: the agents and skills still work, but there's no pane, dice, ledger or levels. The fix is a recent Claude Code with mods turned on.
2. **The crystal ball.** The `campaign_update` result has a "Crystal ball" line. If it says the fallback seer reads, the game works with Sonnet and nothing is needed. To use Jev instead, point the player to the README's "Jev for the crystal ball": a TypeSafe key, best fetched from their keyring with `jev_token_command`, saved with `claude plugin configure dungeons --values-stdin`. If the line says the token couldn't be read, run their token command yourself only to check its exit code, never printing its output.
3. **Linear, for the war table.** Look for Linear tools in this session (names containing `linear`, such as `list_projects` or `get_project`). If there are none, the war table can't read the campaign. The fix: `claude mcp add --transport http linear https://mcp.linear.app/mcp/readonly`, then `/mcp` to sign in. Quests still run without it, as side quests.
4. **git.** Run `git rev-parse --is-inside-work-tree`. The Fighter's commits are the save points, so the project must be a git repository.
5. **GitHub, for the return to town.** Run `gh auth status`. The Bard opens the pull request with `gh`. Without it, the Bard writes the PR description and the player opens the PR.
6. **The ledger folder.** Mention that `.dungeons/` holds the ledger, the crystal ball's calibration file and the project's house rules (`house-rules.md`, the project's own amendments to skills, which outlast plugin updates), and ask whether to commit it or add it to `.gitignore`. Don't change `.gitignore` without a yes.

Never ask the player to paste a token into the chat. Tokens go into `claude plugin configure` or `/mcp`, never into a message.

End with the next step: `/dungeons:war-table` if Linear is ready, otherwise `/dungeons:campaign` with a first quest.
