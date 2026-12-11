---
title: "Scopes and profiles"
description: "Ownership, precedence and selection"
---

# Scopes and profiles

## Scope order

A scope says who owns a layer and where it applies. Lowest to highest:

| Rank | Scope identifier | Layer | Authority |
| --- | --- | --- | --- |
| 1 | `declaration` | Trusted declaration defaults | Privileged |
| 2 | `system` | Optional administrator defaults | Privileged |
| 3 | `global` | The user's settings everywhere | Privileged |
| 4 | `context-shared`, `context-personal` | Each [context](contexts.md) in chain order: shared, then personal | Shared; privileged |
| 5 | `project-shared` | Settings stored with the project | Shared |
| 6 | `project-personal` | The user's settings for one project, across its approved checkouts | Privileged |
| 7 | `checkout` | Settings for one checkout | Shared unless [established as the user's own](security.md#baseline-policy) |
| 8 | `environment` | Declaration-defined environment bindings | Privileged |
| 9 | `invocation` | Overrides passed with the request | Privileged |

Absent layers are skipped; invalid or unreadable present layers MUST be reported, not silently skipped, and fail the load. Non-applicable scopes MUST NOT be materialized. Authority, described in [security](security.md#baseline-policy), limits what a layer may contribute and is independent of precedence: a higher layer cannot grant itself more.

Without a workspace the project and checkout scopes are absent. A component MUST remain usable with the declaration, system and global scopes alone.

## Profiles

A profile is an explicit selector for an execution environment such as development or production. Profile names use lowercase ASCII letters, digits and hyphens, 1–64 characters.

Select zero or one profile by explicit request or a trusted operator-controlled environment binding. No project document may select its own profile. The profiles a request may select are those the declaration lists in `profiles` together with any the operator registered for the component; selecting any other name MUST fail with `unknown-profile`. A declaration with no `profiles` and no operator registration accepts no profile.

Within each applicable scope, the base layer precedes its selected profile overlay; the next scope then follows. A registered profile for which a scope has no overlay document is valid and contributes nothing there. Overlays of profiles that are not selected MUST NOT be loaded. There is no implicit inheritance between profiles.

A production profile does not confer authority. Restrict it separately using policy.

## Environment and invocation

Only trusted declaration-defined environment bindings are considered. Each binding declares a JSON Pointer and encoding (string or JSON). Missing variables contribute nothing; an empty string is a value, not absence. Invalid encoding MUST fail with invalid-value. Neither source bypasses validation, allowed-scope rules or policy.

In format 1, environment binding targets MUST NOT overlap: no two bindings in one declaration may target the same pointer, and no binding may target an ancestor of another binding's pointer (compared by reference tokens, so /a overlaps /a/b but not /ab). A declaration that violates this MUST be rejected with invalid-document, whether or not the variables are set. Because targets are disjoint, all present variables form a single environment layer and their iteration order cannot change the result. A later format may define an explicit order for overlapping targets.

Invocation overrides are one layer with the same operations as a layer document: values, unsets, default restorations and secret bindings. They carry no schema version.
