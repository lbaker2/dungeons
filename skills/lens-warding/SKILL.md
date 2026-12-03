---
name: lens-warding
description: Lens of Warding, the security saving throw. Review a change for authentication, authorization, secrets, injection, input validation and tenant isolation. Always equipped by the Paladin.
---

# Lens of Warding (security)

Review only through this lens. For each finding give file, line, the attack, and the fix.

Check:

- **Authentication and authorization**: every new route, handler or job checks who the caller is and what they may do. Look for checks on the client only, or a missing check on one path.
- **Tenant isolation**: every query on shared data is scoped to the caller's tenant or organization. One unscoped query is a blocker.
- **Input**: everything from outside is validated and typed at the edge: bodies, params, headers, webhooks, files.
- **Injection**: no SQL, shell, template or path built by string concatenation from input.
- **Secrets**: no keys, tokens or passwords in code, logs, errors or test fixtures.
- **Webhooks and callbacks**: signatures verified, replay protected.
- **Data exposure**: responses and logs don't leak fields the caller shouldn't see (PII, internal ids, stack traces).
- **Dependencies**: new packages are maintained and pinned.

Blockers: anything that lets one user or tenant read or change another's data, or runs attacker-controlled input.
