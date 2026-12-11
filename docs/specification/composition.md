---
title: "Composition and provenance"
description: "Deterministic merge, unset and explain semantics"
---

# Composition and provenance

## Composition algorithm

1. Start with a fresh copy of the trusted declaration defaults.
2. Enumerate layers in [scope order](scopes.md), including the selected profile overlay within each scope.
3. Check source eligibility, format and schema version before applying each layer; a failure here fails the load. Check [authority](security.md#baseline-policy) and scope restrictions for each operation; an operation that is not allowed is discarded and reported, and the rest of the layer applies.
4. Recursively merge the layer values. If both values are objects, merge member by member; otherwise replace with the higher value. Arrays, scalars, null and objects marked atomic replace wholesale. An empty object merged into an object changes nothing; above anything else it is a value like any other and replaces what is there. If the lower value is not an object and the higher is a non-empty object, start with an empty object; that replacement takes effect only if at least one of its members is applied.
5. Apply the layer's pointer operations (unsets and default restorations) after its values. A higher layer may explicitly set the location again.
6. Compose secret bindings separately; each logical binding is atomic. An explicit binding null suppresses inherited binding. Pointer operations do not affect bindings.
7. Validate the effective document and policy.

All object access MUST operate on own data properties without prototype semantics.

## Pointer operations

A pointer MUST use [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901) escaping and MUST target a non-root object property; traversal through an array or scalar is invalid (`invalid-value`). A layer's unsets and default restorations are applied as one list, ordered by number of reference tokens, fewest first, then by code-point order of the pointer text. An ancestor is therefore always processed before its descendants.

| Operation | Effect at the pointer |
| --- | --- |
| Unset | Remove the property. Nothing is inherited there, and the declaration default does not return. Removing an absent property is a no-op |
| Default restoration | Replace whatever is there with a copy of the declaration default at that pointer, creating missing parent objects. If the declaration has no default there, remove the property |

Neither operation deletes array members. For each layer, a set and a pointer operation at the same location is valid and the pointer operation wins. A higher layer setting a parent object may reintroduce children explicitly included in that object. Defaults are never reapplied on their own after composition: a default returns only where a layer asks for it.

Reset is an editing operation, not a layer operation: it removes what the selected layer itself authored at a location, so that lower layers show through again.

| Intent | Use |
| --- | --- |
| "I no longer want my own override" | Reset |
| "Whatever lower layers say, use the built-in default" | Default restoration |
| "Whatever lower layers say, there is no value here" | Unset |
| "The value is deliberately null" | Set null |

## Provenance

Track the source for each surviving scalar, null, array and empty object, and for each leaf of ordinary objects. Track an atomic object at its root. Removing or replacing a subtree MUST discard stale descendant provenance.

A provenance entry names the scope, the context for a context scope, the profile for an overlay, and a handle for the source document and pointer. A value put back by a default restoration has the scope `declaration` and additionally names the layer that restored it. Maintain diagnostics for discarded, blocked or unset operations without exposing sensitive contents. An explain operation SHOULD report the sequence of contributing and overridden operations for a location.

## Example

Defaults: {"port": 80, "features": ["a","b"], "proxy": "auto"}.
Project: {"port": 8080, "features": ["c"], "proxy": null}.
Personal unset: ["/port"].
Result: {"features": ["c"], "proxy": null}. If port is required, validation fails; the default must not return.

Had the personal layer instead restored the default with useDefault: ["/port"], the result would be {"port": 80, "features": ["c"], "proxy": null}.
