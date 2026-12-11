---
title: "Roadmap"
description: "From ACS extraction to an independent standard"
---

# Roadmap

## Draft phase
- Review the normative decisions and threat model. The [decision record](decisions.md) lists what needs review.
- Complete machine-readable schemas and conformance fixtures. The Core profile and the provider-independent part of Secrets are covered; raw JSON, filesystem, management and CLI fixtures remain.
- Harden ACS regressions: provider timeouts, sanitized diagnostics, credential atomicity, validation, path safety and trust. The specification now requires each; see [ACS parity](acs-parity.md).

## Reference implementation
The repository holds a pure [reference resolver](../../reference/README.md) that runs the fixtures. Next: the filesystem profile (discovery, storage, ownership checks), the remaining providers, management operations and a CLI that follows the binding. Keep agent-specific discovery and onboarding in an ACS adapter and preserve legacy behavior through compatibility tests.

## Adoption
Validate with existing ACS consumers, an independent non-agent CLI (Runspore is a candidate), a CI use case and a no-code-change application adapter. Test on Linux, macOS and Windows.

## Stable release
Resolve open design decisions, perform security review, run conformance vectors against independent implementations, publish versioned documentation and schemas. No release date is committed.

## Later
Additional providers, native SDKs, standalone settings UI, synchronization adapters and deployment integrations. A hosted service, custom configuration language and mandatory daemon are not initial goals.
