---
title: "Secrets"
description: "Logical secrets, bindings, readiness and delivery"
---

# Secrets

A configuration document never contains a secret. It contains a reference saying where to fetch one. A trusted declaration defines named logical secrets; layers bind each name to a [provider](providers.md) reference; the resolver fetches a secret only when a consumer asks for it.

## Declaring secrets

```json
"secrets": {
  "apiToken": {
    "description": "Token for the tracker API",
    "required": true,
    "requiredWhen": {"properties": {"tracker": {"properties": {"kind": {"const": "jira"}}, "required": ["kind"]}}, "required": ["tracker"]},
    "audience": "https://example.atlassian.net"
  }
}
```

| Property | Meaning |
| --- | --- |
| `required` | Whether the component needs the secret to work. This member is mandatory |
| `requiredWhen` | A JSON Schema, in the declaration's dialect, applied to the effective values. When present, the secret is required only if `required` is true and the effective values validate against it |
| `audience` | An opaque identifier of where the secret is meant to be used |
| `allowEmpty` | Whether an empty resolved value is acceptable; default false |
| `recommendedScope` | Where an editor should offer to store the binding; advisory. One of `system`, `global`, `context-personal`, `project-personal` or `checkout`: a scope with a stored layer that can be privileged |
| `default` | A binding used when no layer binds the secret, such as an environment variable the application documents. It is a reference like any other, never a secret, and MUST be a valid binding or the declaration is invalid (`invalid-schema`). It is trusted as the declaration is; a tool that registers a declaration for a person MUST show them a default that runs a program |
| `description` | Text for people and editors |

A logical name uses ASCII letters, digits, `_` and `-`, begins with a letter, and is at most 64 characters.

## Bindings

Bindings live separately from values, in a layer's `bindings` map. A binding MUST be a provider reference, never a literal secret.

```json
{
  "formatVersion": 1,
  "componentId": "org.example.cli",
  "schemaVersion": 2,
  "values": {},
  "bindings": {
    "apiToken": {"provider": "env", "parameters": {"name": "EXAMPLE_API_TOKEN"}}
  }
}
```

| Property | Meaning |
| --- | --- |
| `provider` | Provider identifier |
| `parameters` | The provider's parameters, validated by its own schema |
| `audience` | Optional. Restricts the binding to secrets declared with exactly this audience |
| `cacheEnv` | Optional. Name of an environment variable that may already hold the secret; see [session cache](#session-cache) |

Composition treats each logical name as one unit: a higher layer's binding replaces the lower one whole, so a change of provider never keeps parameters from the previous one. A declared `default` binding is the lowest, with the scope `declaration`. A binding of null suppresses an inherited binding, a declared default included. Pointer operations on values do not affect bindings.

Only a [privileged](security.md#baseline-policy) layer may contribute or suppress a binding. A binding from a shared layer is discarded and reported as `untrusted-source`. A binding for a name the declaration does not define is discarded and reported as `unknown-secret`, a warning.

## Readiness

Configuration is ready when the effective values are valid and every required secret can, in principle, be fetched. The resolver decides this without invoking a provider:

- A required secret with no effective binding is `missing-binding`.
- A binding whose provider the implementation does not offer, including a reserved name it does not know, is `provider-unavailable`.
- A binding whose parameters its provider's schema refuses is `invalid-binding`.
- A binding whose `audience` differs from the declared audience is `policy-denied`. Audiences compare as exact strings.

For one binding the checks run in that order and the first that applies is reported. Each of these fails the load when the secret is required and is a warning when it is optional. A secret that is not required under `requiredWhen` is optional. Readiness says nothing about whether a credential works: a valid reference is not a working credential, and verification is a separate, explicitly requested consumer operation.

A consumer that needs none of a component's secrets for a particular task still loads successfully only when the required ones are bound; a secret is fetched only when requested.

## Resolution and delivery

A secret request names logical secrets and the validated snapshot they belong to. Before any provider is contacted the resolver MUST check, against that same snapshot, that every requested name is declared (`unknown-secret` otherwise), bound and valid as above, and authorized for the principal, component, workspace and profile. A denied or invalid request fails before any provider access.

Fetching then follows these rules:

- Resolve only the requested secrets.
- Use bounded time, bounded output and sanitized errors. Noninteractive mode MUST fail (`interaction-required`, or `provider-timeout` where the need cannot be detected) rather than wait for a person.
- An empty resolved value fails with `provider-failed` unless the declaration sets `allowEmpty`.
- A request succeeds as a whole or not at all: if any requested secret fails, none is released.
- On failure, report which logical secret and which provider failed and, where the provider specification says how, what would fix it; never the raw provider output.

Never store resolved secrets in configuration, journals, exports, logs, diagnostics, command-line arguments or ordinary stdout. Deliver via a native API, dedicated protected channel or narrowly scoped child-process environment.

A consumer receiving a secret can misuse it; the resolver does not sandbox arbitrary applications. The consumer MUST use a secret only for its declared audience. Enforce destination/audience at the consumer or a controlled transport when required.

## Session cache

A command-line consumer is a new process on every call, so a provider that asks for approval would ask every time. Two mechanisms avoid that.

**`cacheEnv`.** When the named environment variable holds a value that is not empty and not only whitespace, the resolver returns that value and does not invoke the provider. The operator seeds the variable once per session. Rules:

- The same authorization checks apply as for a provider call.
- An empty or whitespace-only variable is unseeded: resolution continues with the provider.
- If two bindings that differ in provider or parameters, anywhere in the privileged layers of the snapshot or among the declared defaults, name the same variable, the variable could hold either secret. Discarded bindings do not count, so a shared layer cannot switch the cache off. It is then ignored for both, each resolves from its provider, and the resolver reports `cache-conflict`, a warning.
- The resolver never sets the variable and never offers a way to print a secret so that it can be exported.
- Operator policy MAY disable `cacheEnv`.

**Session variable.** Something that outlives one process, such as a shell session, an editor or an agent harness, can hold secrets it has already obtained and hand them to later resolver processes in one environment variable, `KONFIG_SECRETS`. Its value is a JSON object mapping a **binding key** to a secret. The binding key is the SHA-256, in lowercase hexadecimal, of the [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) canonical JSON of `{"parameters": …, "provider": …}`; `audience` and `cacheEnv` are not part of it. For a provider that reads a file, `path` enters the key as the absolute path it resolved to and `base` is left out, so that the same words in two checkouts or two layers are two keys. Rules:

- The resolver reads the variable and never sets it. A value that is not a JSON object, and any entry that is not a non-blank string, is ignored.
- A binding's own `cacheEnv` is consulted first, then the session variable, then the provider.
- The same authorization checks apply as for a provider call.
- A secret request can report, beside each secret, the binding key it was resolved from, so that the session host can fill the variable; see the [CLI binding](cli.md#secrets). A secret answered from `cacheEnv` reports no key.
- Operator policy MAY disable the session variable.

**Implementation caches.** Any further cache is optional, memory-only, scoped to principal, component, binding identity and authorization, and invalidated on relevant changes. A resolved secret MUST NOT be written to disk as a cache. Do not treat ambient environment caching as a security boundary.
