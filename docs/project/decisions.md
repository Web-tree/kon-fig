---
title: "Design decisions"
description: "Draft decisions requiring maintainer review"
---

# Design decisions

The following are proposed design decisions, not historical claims.

| Decision | Draft choice | Reason |
| --- | --- | --- |
| Data model | JSON, RFC 6901 pointers | Portable, deterministic |
| Deletion | Explicit unset; literal null preserved | Avoid overloaded null/default resurrection |
| Identity | Reverse-domain component ID; registered project identity | Prevent collisions and spoofing |
| Precedence | Scope-first, profile overlay within scope | Ownership independent of environment |
| Trust | Independent capability policy | Prevent project-controlled secret release |
| Validation | JSON Schema 2020-12 | Existing interoperable vocabulary |
| Discovery | Explicit registry, project manifest, optional Git | Support non-agent and non-Git consumers |
| Paths | Origin-relative, policy-constrained | Portable and safer |
| Context match | Exact/segment-prefix in native v1 | Avoid cross-runtime glob ambiguity; ACS adapter retains old globs |
| License | MIT for the whole repository | Adopted; consistent with upstream ACS |
| Environment targets | Overlapping binding pointers rejected in format 1 | Portable result without relying on map iteration order |
| Schema versions | Layer schemaVersion must equal the declaration's in format 1 | No compatibility model to specify yet; migration handles change |
| Project storage | Path-safe project-ID grammar; segments become directories unencoded | Readable like ACS user-repo paths, collision-free, no traversal |
| Site | Plain Markdown plus YAML metadata/navigation | No framework lock-in |

Open design work: canonical registry/policy exchange format, provider-specific contracts beyond env, wire protocol, richer match language, declarative migration format, secret transport details, formal threat-model vectors, and naming/package availability. These are not prerequisites to reviewing this initial draft, but unresolved normative requirements must be settled before stable release.
