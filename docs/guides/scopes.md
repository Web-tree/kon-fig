---
title: "Working with scopes"
description: "Choose where a configuration value belongs"
---

# Working with scopes

| Setting | Recommended scope |
| --- | --- |
| Preferred editor | Global |
| Issue prefixes an organization uses | Context shared |
| The organization's tracker URL, when a token is sent there | Context personal |
| Personal tracker account | Context personal |
| Project service port | Project shared |
| Personal project preference across worktrees | Project personal |
| Machine-specific checkout path | Checkout |
| Where a secret comes from | Global, context personal or project personal |
| A one-off override | Invocation |

A context groups projects and optionally inherits from another context. It has two layers: a shared one, which can be passed to colleagues, and a personal one, which never is. Anything that decides where a secret goes belongs in a personal layer, because a shared layer may not set a security-sensitive setting.

Profiles select environments such as development or production independently of ownership. A production overlay within the project scope can still be overridden by a permitted personal scope; enforce production restrictions through policy rather than relying on precedence.

There are four ways to change what a lower layer set:

| You want | Do this |
| --- | --- |
| To drop your own override, so lower layers show through | Reset |
| The application's built-in default, whatever lower layers say | Restore the default |
| No value at all there | Unset |
| A value that is deliberately null | Set null |

See [composition](../specification/composition.md#pointer-operations) and the [walkthrough](walkthrough.md).
