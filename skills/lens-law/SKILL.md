---
name: lens-law
description: Lens of Law, the conventions saving throw. Review a change against the codebase's own rules and patterns, from CLAUDE.md, lint config and neighbouring code, and parse every structured file it writes (frontmatter, YAML, JSON) and read it back. Always equipped by the Paladin.
---

# Lens of Law (conventions)

Review only through this lens. The law is the codebase's own, not your taste.

1. Find the law: CLAUDE.md and any conventions docs, lint and format config, and how the neighbouring code does the same thing.
2. Check the change against it:
   - Naming, file layout and module boundaries match the neighbours.
   - It uses the project's existing helpers, clients and patterns instead of new ones.
   - Errors, logging and config are handled the way the rest of the code handles them.
   - Tests live where the project's tests live and follow their style.
   - No dead code, commented-out code or debugging leftovers.
3. **Treat documents as code.** For every structured file the change writes or edits (Markdown frontmatter, YAML, JSON, TOML, `.env` templates, manifests such as `plugin.json`, `package.json`, CI workflows, OpenAPI specs), parse it and read it back. Don't eyeball it.
   - Parse it with a real parser (`python3 -c 'import yaml,sys; yaml.safe_load(open(sys.argv[1]))'`, `jq . file.json`, `node -e 'JSON.parse(...)'`, the project's own loader or schema check if it has one). A file that doesn't parse is a blocker.
   - Read back what the parser saw, not what the text looks like: a YAML value with a `: ` or a leading `@`, `*`, `&`, `!` or `%` that needs quotes, `yes`/`no`/`on`/`off` read as booleans, a version like `1.10` read as a float, a duplicate key the parser silently overwrote, a tab where YAML wants spaces, a multi-line string that lost its newlines, frontmatter that isn't closed by `---`.
   - Check it against what reads it: the keys and types the consumer expects (the schema, the loader, a neighbouring file of the same kind), required fields present, and nothing the consumer ignores or rejects. A key misspelled is a feature silently off.
   - Cite what the parser returned for every finding.
4. Check the player's enchantments, if the brief carries any. They're this quest's own law: the work must honor each one, and breaking one is a blocker.
5. **Plain words.** Read the branch's commit messages, and the PR description if one is drafted: they use the project's language, not the game's (no class names, no quest, dungeon, ruling, fog tile, save point, DC or rolls). A leak is a should-fix.
6. Cite the rule or the neighbouring file for every finding. A finding without a source is a nit at most.

Blockers are rare here: a change that breaks a documented rule the team enforces, breaks one of the player's enchantments, spreads a known problem, or writes a structured file that doesn't parse or doesn't say what its reader needs.
