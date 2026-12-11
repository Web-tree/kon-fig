---
title: "Validation and resolution"
description: "Resolution stages, readiness and diagnostics"
---

# Validation and resolution

## Resolution stages

A resolver MUST, in this order:

1. Snapshot the request: declaration, principal, workspace facts, selected profile, context selection, environment values of declared bindings, invocation overrides and options.
2. Validate the trusted declaration.
3. Determine the [context chain](contexts.md#order) and the applicable layers.
4. Validate each present layer envelope and check that its schemaVersion equals the declaration's.
5. Compose values and bindings, discarding and reporting operations that [authority](security.md#baseline-policy) or scope restrictions do not allow.
6. Normalize declared [path settings](files.md#file-and-folder-values).
7. Validate the effective values against the structural schema.
8. Determine [secret readiness](secrets.md#readiness) and check policy.

Only then may it release results or resolve any secret. It MUST NOT execute providers while inspecting, describing or validating configuration.

Partial layers need not satisfy required-property constraints for the full effective schema. Invalid final values MUST block load and execution. A document that violates the format is invalid as a whole and fails the load even if every value in it would later be overridden.

Distinguish configuration readiness from external connectivity. A valid secret reference is not proof a credential works; verification is an explicitly requested consumer operation.

## Request options

| Option | Default | Effect |
| --- | --- | --- |
| `interactive` | false | Whether a provider may ask a person for approval |
| `strict` | false | Fail the load when any operation is discarded |
| `allowFutureSchema` | false | Apply layers written for a newer schema version, with a warning; see [schema evolution](lifecycle.md#schema-evolution) |

Options are part of the snapshot. No option weakens validation of the effective values.

## Missing values

When a `required` or `dependentRequired` keyword fails in a position that [relaxed validation](documents.md#defaults-and-relaxed-validation) relaxes, the resolver reports `missing-value` with the pointer of the absent property. Every other validation failure, including a `required` under `anyOf`, `oneOf`, `not` or `items`, is `invalid-value` at the location of the value that failed. Together with `missing-binding` this is what an onboarding tool needs: the list of things a person still has to answer, each with its [metadata](documents.md#setting-metadata) — description, recommended scope, whether it is personal.

## Diagnostics

A diagnostic has a stable machine-readable `code`, a `severity` (`error`, `warning` or `info`), a sanitized `message`, the component ID and, where they apply, a `pointer`, a `secret`, a `context` and the `layer` (scope, context, profile). Consumers branch on codes, never on message text. Messages MUST NOT contain resolved secrets or raw provider output.

| Code | Meaning |
| --- | --- |
| `invalid-document` | A document breaks the data model or its envelope rules |
| `unsupported-format` | Unknown format version, schema dialect or required extension |
| `unknown-component`, `ambiguous-component` | No declaration, or several, for the requested component |
| `invalid-schema` | The declaration's schema, metadata or defaults are invalid |
| `stale-schema`, `future-schema` | A layer was written for an older or newer schema version |
| `invalid-value` | A value fails validation, a pointer operation is invalid, or an encoding is wrong |
| `missing-value` | A required value is absent |
| `missing-binding`, `invalid-binding`, `unknown-secret` | A required secret is unbound; a binding's parameters are refused; a secret name is not declared |
| `unknown-profile` | The selected profile is not registered for the component |
| `unknown-context`, `invalid-context`, `context-conflict` | A named context does not exist; a definition is unusable; unrelated contexts write the same location |
| `association-required` | A personal layer exists but the workspace is not associated with it |
| `untrusted-source`, `policy-denied` | An operation was discarded for lack of authority, or by a scope restriction or operator policy |
| `path-denied` | A path is not allowed or escapes its root |
| `provider-unavailable`, `provider-timeout`, `provider-failed`, `secret-not-found`, `interaction-required` | Provider outcomes; see [providers](providers.md#contract) |
| `cache-conflict` | Two different bindings name the same `cacheEnv` variable |
| `write-conflict` | A document changed since the revision an edit expected |
| `internal-error` | The implementation failed |

Non-interactive resolution MUST NOT prompt, install software, migrate files or change trust. Inspection MAY return incomplete data with diagnostics, but successful load MUST return only validated data. A failed secret resolution MUST NOT release partial secret results. All limits and timeouts MUST be finite and documented.
