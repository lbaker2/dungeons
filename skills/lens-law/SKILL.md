---
name: lens-law
description: Lens of Law, the conventions saving throw. Review a change against the codebase's own rules and patterns, from CLAUDE.md, lint config and neighbouring code. Always equipped by the Paladin.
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
3. Cite the rule or the neighbouring file for every finding. A finding without a source is a nit at most.

Blockers are rare here: a change that breaks a documented rule the team enforces, or a pattern that would spread a known problem.
