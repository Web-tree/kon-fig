---
title: "Identity and discovery"
description: "Stable component and project identities"
---

# Identity and discovery

## Component identity

A component ID MUST be a lowercase reverse-domain-style identifier with at least two dot-separated ASCII segments, each matching `[a-z0-9](?:[a-z0-9-]*[a-z0-9])?`. Maximum length 253 characters. IDs are stable across package names, versions and runtimes. A local alias is only a lookup convenience and MUST NOT be used for authorization. Duplicate registrations with distinct publishers MUST fail until the operator selects an authorized declaration.

An identifier is not proof of domain ownership. Declaration authenticity MUST be established by trusted registration, installation or a verified digest pinned by the operator. Project files MUST NOT replace a registered declaration or change its trust policy.

## Project identity

A project ID is an opaque, locally registered UUID or a stable publisher-assigned ID mapped by the operator to an approved workspace. A project manifest and Git remotes are discovery hints, not authorization. A changed origin or cloned project MUST NOT automatically inherit privileged authorization.

In format 1, a project ID is one or more segments separated by `/`, at most 253 characters in total. Each segment is 1–63 characters of lowercase ASCII letters, digits, `.`, `-` and `_`, beginning and ending with a letter or digit. A segment MUST NOT be a reserved device name (see [files](files.md#safe-path-segments)) and MUST NOT end in `.json`. Lowercase UUIDs and readable IDs such as `example.org/team/app` both qualify. The grammar makes every segment safe as a directory name on all supported platforms, so storage needs no encoding and two distinct IDs never share a location. An ID outside this grammar MUST be rejected with invalid-document wherever it appears; it MUST NOT be normalized, escaped or truncated into a valid one. Prefix matches on project IDs use segment boundaries: `example.org/team` matches `example.org/team/app` but not `example.org/teamwork`.

## Discovery

The caller MAY explicitly select a registered declaration and workspace. Otherwise discover the nearest ancestor containing .konfig/project.json, stopping at the filesystem root; if absent, a Git adapter MAY discover the current repository. Nested project manifests take precedence over enclosing manifests. Without a workspace, project and checkout layers are absent, but applicable path contexts can still apply. Worktree and clone associations are maintained by the registry, not inferred as authority from Git metadata.

Explicit selection MUST resolve conflicts deterministically. Missing declarations, ambiguous identities and invalid manifests MUST produce structured errors. Discovery MUST NOT run project code, follow unapproved declaration links or fetch remote schemas.

## Declarations

A resolver obtains a declaration in one of three ways:

- **Supplied by the consumer.** An application or library passes the declaration that ships with it, from its own installation. The resolver treats it as trusted for that request: the caller already runs with the principal's authority, and a declaration is that program describing itself.
- **Registered.** An installation step or the operator places the declaration in a [declaration directory](files.md#storage-layout) or records it in the registry, and a request names the component ID.
- **Pinned.** The operator pins a digest, and a declaration matching it is accepted from any location.

A declaration MUST NOT be taken from the project, the checkout or any other workspace content, and workspace content MUST NOT redirect the resolver to one. Two registered declarations with the same ID and different content are ambiguous (`ambiguous-component`) until the operator selects one.

## Registration and association

A registry, owned by the operator, records which projects exist and which checkouts are approved for each. Its serialization is implementation-specific in this draft; its meaning is not:

- **Registering** a project records its ID and approves the checkout it is registered from. For a project without a manifest, registration writes `.konfig/project.json` with a newly generated ID; the manifest then travels with the project so that collaborators agree on the ID. It remains a hint: each collaborator approves their own checkouts.
- **Approving** a checkout associates one more location with a registered project. It is an explicit act of the principal, never a consequence of what the checkout contains.
- A linked worktree that shares the repository directory of an approved checkout is approved with it, because it is physically the same repository. Every other clone or copy needs its own approval.
- The registry can **list** projects and their approved checkouts, so that a tool can run across every registered project, and MAY keep a local alias per project for lookup. An alias grants nothing.

The project-personal layer, and a checkout layer's standing as the user's own, depend on the checkout being approved. When a project-personal layer exists for the claimed project ID but the checkout is not approved, the layer MUST NOT apply and the resolver reports `association-required`.
