# Conformance fixtures

Language-neutral cases for the [specification](../docs/specification/index.md). Each file is a JSON array of cases (one file is an object holding shared declarations and its cases). Every case has an `id` and states either what is expected or the diagnostic code of the error. Compare JSON structures independent of object member order. No case needs credentials, a network or project code.

The repository's [reference resolver](../reference/README.md) runs all of them with `bun test`.

## Conventions

- **Fragments.** Most cases give only the parts they exercise. The runner wraps them: a declaration with a 2020-12 object schema, and layer envelopes with the declaration's component ID and schema version.
- **Layers** list their operations (`values`, `unset`, `useDefault`, `bindings`) and, where it matters, a `scope`. Where a case gives no scope, the layers are privileged and apply in the order listed. Where it gives scopes, the resolver decides which layers apply and orders them itself; cases deliberately list them out of order.
- **Diagnostics** are stated as the code and what it is about (`pointer`, `secret`, or the `contexts` of a conflict). A case's `diagnostics` is the complete set of warnings and errors expected, in any order; a case without the member expects none. Where a case also states the `scope` or `context` of the layer concerned, or the `severity`, that must match too.
- **`error`** names the code of the one error that fails the case. A failed load returns no values.

## Files

| File | Covers | Case members |
| --- | --- | --- |
| composition.json | Merge, null, unset, default restoration, atomic objects, pointer escaping and order | `defaults`, `atomic` pointers, `layers` |
| environment.json | Environment bindings: encodings, missing and empty variables, overlapping targets | `defaults`, `environment` (the declaration's map), `variables`, `layers` |
| schema-version.json | Layer and declaration schema versions, and the `allowFutureSchema` option | `declarationSchemaVersion`, `layers` with `schemaVersion`, `options` |
| declaration.json | Accepting a declaration: format, dialect, envelope, schema support, defaults, metadata consistency, extensions | `declaration`, a set of members laid over a minimal valid declaration; `supportedExtensions` |
| project-id.json | Project-ID grammar and its storage location | `projectId`; `expectedPath` relative to components/<component-id>/ |
| remote-normalization.json | Remote URL normalization | `url`; `expected` is the normalized remote, or null when the URL yields no fact |
| context-match.json | Rule operators and glob patterns | `rule`, `subject`, `home`; `expected` is whether it matches |
| context-order.json | Which contexts are in effect, their order, why, and whether the personal layer applies | `contexts` (each with `match`, the shared definition's rules, and `personalMatch`, the personal one's), `order`, `facts`, `selection`, `remoteGrants`; `expected` is the chain. An entry states `rule` only where the case is about it |
| context-conflict.json | Unrelated contexts writing the same place | `contexts`, `facts`, `selection`, `layers` with `scope` and `context`; `diagnostics` name both contexts |
| profiles.json | Profile registration and overlay order | `declaredProfiles`, `registeredProfiles`, `profile`, `contexts`, `layers` with `scope`, `context` and `profile` |
| authority.json | What each source may contribute; discarded operations; strict mode | `settings`, `secrets`, `layers` with `scope`, `own` and `authority`, `facts`, `options`; `expectedBindings` |
| relaxed-validation.json | Relaxed validation of defaults and single layers | `schema`, `candidate`, `valid` |
| validation.json | Full validation and the missing-value rule | `schema`, `value`, `diagnostics` |
| secrets.json | Readiness without a provider; resolution with `env`; audience; `cacheEnv` and the session variable | `secrets`, `layers`, `variables`, `request`; `expected` holds `ready`, `required`, `released`, `bindingKeys`, `diagnostics` |
| paths.json | Path settings, lexically: bases, home, containment | `metadata`, `value`, `source` (authority and directory), `home`, `checkout`, `directory` (what the request is resolved for) |
| resolution.json | Whole requests with full documents, used by the [walkthrough](../docs/guides/walkthrough.md) | `declarations`, and per case the request and the expected result |

`facts.approvedCheckout` says the checkout is approved for the project ID it claims. In `authority.json` a checkout layer is the user's own only with `own: true` and an approved checkout; `authority: "shared"` marks a user store that failed its ownership check. In `secrets.json` a case with `request` performs a load and one secret request, and `released` is absent whenever the request fails. In `resolution.json` the expected `missing` is what inspect reports for the same request; a failed load itself returns diagnostics and nothing else.

`scripts/schema-patterns.test.ts` also checks project-id.json against the schema patterns.

## Limits

These fixtures cover the Core profile and the provider-independent part of the Secrets profile. They do not yet cover raw-JSON rules (duplicate keys, number range), the filesystem (ownership, symlinks, existence), editing, migration or the CLI binding. See [conformance requirements](../docs/specification/conformance.md).
