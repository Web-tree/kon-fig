---
title: "Security and trust"
description: "Threat model, authority and safe processing"
---

# Security and trust

## Threat model

Assume cloned projects, extracted archives, imported shared configuration, remote identifiers, version-control metadata, symlinks, malformed documents and provider output can be attacker-controlled. A compromised operating system or authorized malicious consumer is outside the resolver's ability to protect.

## Source and authority

Trust is assigned by the local operator or authenticated administrative policy, not by document claims, filenames or matching remote URLs. Personal storage requires ownership/access checks and explicit approval of project associations. A file in a checkout is not trusted merely because version control ignores it or does not track it.

Shared team policy is not automatically trusted just because it is in a team file.

## Baseline policy

Every layer has an authority, fixed by where it comes from. This baseline applies when the operator has configured nothing; operator policy may restrict it further, and may extend it only by explicit, revocable grants.

| Source | Authority |
| --- | --- |
| Declaration; system store; global, context-personal and project-personal stores in the user's own storage root; environment bindings; invocation overrides | Privileged |
| Context-shared and project-shared documents | Shared |
| Checkout layer | Shared, unless established as the user's own (below) |

A store in the user's storage root is privileged only while it is owned by the principal and not writable by other users; otherwise its layers are shared. The system store is privileged only while ordinary users cannot write it.

A checkout layer is established as the user's own only when all of the following hold; any doubt makes it shared:

- the checkout is an [approved checkout](identity.md#registration-and-association) of its project;
- the document is a regular file owned by the principal whose canonical path lies inside the canonical checkout root;
- where the file lies inside one or more version-controlled working trees, including a nested repository or submodule, every one of them positively reports that it does not track the file. A missing tool, an error or any other answer counts as doubt.

A shared source MAY set ordinary values in the scopes a setting allows. It MUST NOT, without an explicit grant:

- supply or suppress secret bindings;
- write a location marked `personal` or `securitySensitive`, which includes unsetting it, restoring its default, or replacing or removing an ancestor of it;
- supply executable content or instructions that are run.

Path settings have their own rule: a shared source's path value must stay inside the directory it resolves against, and a violation fails the load (see [file and folder values](files.md#file-and-folder-values)).

### Denied operations

An operation that authority, `allowedScopes` or operator policy does not allow is **discarded**: it is never applied, the remainder of its layer applies, and the resolver reports it — `untrusted-source` when the source lacks authority, `policy-denied` when a scope restriction or operator policy excludes it — as a warning naming the layer and the location or secret, without the value. When both reasons apply, it reports `untrusted-source`. A cloned project can therefore never point a credential at a command of its own, and cannot break resolution for everyone by trying.

A binding from a shared source is reported as `untrusted-source` whether or not its name is declared; a binding from a privileged source for an undeclared name is discarded as `unknown-secret`.

A request MAY set **strict** mode, in which every discarded operation (`untrusted-source`, `policy-denied`, `unknown-secret`) is an error and fails the load instead. A management implementation MUST refuse to write an operation that would be discarded.

## Capabilities

Policy decisions are independent of configuration precedence and cannot be relaxed by ordinary layers. Deny by default for secret release, arbitrary file access, command execution, network/schema fetching and extension loading. Approval identifies principal, component/declaration identity, capability, resource, workspace association, profile and content digest where executable content is involved. Revocation or changed approved content invalidates the grant. A grant to read a secret is not a grant to execute a command.

This draft defines these grants. Each is recorded in the registry by an explicit act of the operator, names exactly one subject, and can be listed and revoked:

| Grant | Effect |
| --- | --- |
| Checkout approval | The checkout is an approved checkout of the named project |
| Remote association, per context | A `remote` match associates the workspace with that context, so its personal layer applies |
| Sensitive shared layer, per context | That context's shared layer may write `securitySensitive` locations. It trusts whoever can edit that layer |

A binding the principal stores in a privileged layer is the principal's approval for that provider reference, for that component, in the workspaces where that layer applies. It approves nothing else.

Bind credentials to an approved audience, account and destination where applicable. Validate security-sensitive effective fields before release; reject an unauthorized endpoint even when a secret reference itself is trusted. The consumer MUST enforce downstream audience restrictions that the resolver cannot verify.

Declaration authors SHOULD mark as `securitySensitive` every setting that decides where a secret is sent, such as a service URL. Otherwise a shared project layer can redirect a trusted credential.

## Filesystem and process safety

Validate all identifiers and pointer operations. Reject traversal, unsafe symlink escapes, prototype manipulation, duplicate keys and ambiguous encodings. Resolve paths within approved roots and avoid check/use races by using secure file handles or revalidation at consumption. Apply resource limits. Provider executable resolution MUST use a trusted executable path or trusted search path and a minimized environment. Do not forward unrelated credentials or raw stderr. Avoid exposing secrets in process metadata, temporary files, telemetry and crash diagnostics.

## Disclosure

Report suspected vulnerabilities privately via the repository's security contact once established. Until then, do not include exploit details or real credentials in public issues; ask maintainers for a private channel.
