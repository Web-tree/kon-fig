---
title: "Contexts"
description: "Grouping workspaces, matching rules and context order"
---

# Contexts

A context is a named group of workspaces: every project of one organization, wherever it is cloned, or every folder under one directory. What the group shares is written once into the context instead of once per project. Each context in effect contributes two layers, shared then personal, between the global and project scopes (see [scope order](scopes.md)).

## Definitions

A context has an ID, an optional parent ID and matching rules. The ID uses lowercase ASCII letters, digits and hyphens, 1–64 characters, and is not a reserved device name (see [files](files.md#safe-path-segments)). Definitions are registered outside the project; a project document MUST NOT define a context or place itself in one.

A definition has two parts, kept in separate documents:

| Part | Holds | Shared with others |
| --- | --- | --- |
| Shared definition | ID, optional parent, rules of kind `remote` and `project` | Yes |
| Personal definition | Rules of kind `path` only | Never |

The split exists because a remote or project ID means the same on every machine and a filesystem path does not. A personal definition cannot change the ID, the parent or the order. A shared definition MUST NOT contain a `path` rule, and a personal definition MUST NOT contain any other kind; a document that does is invalid. See the [shared](../../schemas/context.schema.json) and [personal](../../schemas/context-personal.schema.json) schemas.

```json
{"formatVersion": 1, "id": "acme-web", "parent": "acme",
 "match": [{"kind": "remote", "operator": "glob", "value": "github.com/acme/web-*"}]}
```

```json
{"formatVersion": 1, "match": [{"kind": "path", "operator": "prefix", "value": "~/git/acme/web"}]}
```

A context with no rules in either part is abstract: it applies only as an ancestor or by explicit selection.

## Workspace facts

Rules are tested against facts about the workspace, which the caller or a discovery adapter supplies and the resolver snapshots:

- **Project ID**: the registered ID of the current project, if any.
- **Remotes**: the [normalized](#remote-normalization) URL of every remote configured for the checkout and for each enclosing superproject. Any remote counts, so a fork whose upstream points at the organization is in its context.
- **Paths**: the working directory, the checkout root and, for a linked worktree, the main checkout root, each in lexical and in canonical (symlinks resolved) form. Paths are absolute, use `/` as separator, contain no `.` or `..` segments and have no trailing separator. A path rule needs no project and no version control.

Facts are discovery input, not authority; see [personal layers](#personal-layers).

## Rules

A rule is `{"kind", "operator", "value"}` with an optional `"ignoreCase": true`. A context matches when any rule in either part matches any fact of the rule's kind: rules are ORed.

The subject and the value are split into segments on `/`. In a `path` rule a value beginning with `~/` first has `~` replaced by the principal's home directory; a `path` value MUST otherwise be absolute.

| Operator | Matches when |
| --- | --- |
| `exact` | Every segment of the subject equals the corresponding segment of the value, and the counts are equal |
| `prefix` | The value's segments equal the leading segments of the subject; `example.org/team` matches `example.org/team/app` but not `example.org/teamwork` |
| `glob` | The pattern below matches the whole subject |

### Glob patterns

A pattern is matched segment by segment:

- A segment that is exactly `**` matches zero or more whole segments of the subject. `**` anywhere else in a segment is invalid.
- In any other segment, `*` matches zero or more characters, `?` exactly one character, and `[abc]`, `[a-z]` or `[!abc]` one character in (or, with `!`, not in) the set; ranges compare code points. None of them matches `/`.
- `\` makes the next character literal. A trailing `\` or an unclosed `[` is invalid.
- Every other character matches itself. Characters are Unicode code points.
- Apart from the leading empty segment of an absolute path, an empty segment is invalid, so a pattern never ends in `/`.

So `github.com/acme/*` matches `github.com/acme/web` but not `github.com/acme/platform/web`, which needs `github.com/acme/**`; and `github.com/acme/**` also matches `github.com/acme` itself. With `ignoreCase`, ASCII letters compare without regard to case under every operator; other characters always compare exactly.

A rule with an invalid pattern makes its definition document invalid. Patterns longer than 1024 characters MUST be rejected. Matching MUST take time bounded by a documented limit.

### Remote normalization

A remote URL is normalized before matching:

1. Reject a URL that is empty or contains whitespace, a control character, a backslash, `%`, `?` or `#`.
2. Accept the form `scheme://[user@]host[:port]/path` for any scheme except `file`, and the scp-like form `[user@]host:path`. Anything else, including a local path, is not a network remote and yields no fact.
3. Lowercase the host. Drop the user. Drop the port when it is the scheme's default (ssh and git+ssh 22, https 443, http 80, git 9418); otherwise keep it as `host:port`.
4. From the path remove leading and trailing `/`, then one final `.git`. Keep its case.
5. Reject an empty path and any empty, `.` or `..` segment.

The result is `host[:port]/path`. A rejected URL yields no fact and a warning; it never matches.

## Order

The contexts in effect form a chain, outermost first. Later contexts override earlier ones.

1. Take every context with a matching rule, unless the request selects no context.
2. Add every ancestor of those contexts. A child need not repeat its parent's rules: when it matches, its whole parent line applies, even where the parents' own rules would not match.
3. Order the roots by the operator-defined order list, then by ASCII ID for those the list does not name. Visit each root depth-first: a parent always precedes its children, and siblings follow the order list, then ASCII ID. Each context appears once.
4. If the request explicitly selects a context, add its ancestors that are not yet in the chain, in root-to-leaf order, at the end. Then place the selected context last. The one exception: a selected context that is an ancestor of another context in the chain keeps its place, because a parent always precedes its child.

The last context in the chain is the **innermost**. It is the default target when a setting recommended for a context scope is written.

An explicit selection adds a context whether or not it matched; it does not bypass trust. A request may combine "no context" with an explicit selection: only the selected context and its ancestors then apply. Format 1 allows one explicit selection per request.

When two contexts in the chain, neither an ancestor of the other, both write the same location, an ancestor or a descendant of it (by value, unset or default restoration), the resolver MUST report `context-conflict` as a warning naming both contexts and the location. The value still follows the order; the shadowing is never silent.

## Personal layers

A context's shared layer applies whenever the context is in the chain. Its personal layer may carry secret bindings and personal settings, so it needs more than a fact an untrusted directory can forge. A context's personal layer applies only when the workspace is associated with the context by one of:

- a `path` rule of the context, or of a descendant of it in the chain, matched; the principal wrote that rule on this machine;
- an explicit selection of the context or of a descendant;
- the current checkout being an [approved checkout](identity.md#registration-and-association) of a project that a `project` rule of the context or of a descendant matched;
- an operator grant that accepts `remote` matches as associations for that context.

A personal layer that exists but is not applied MUST be reported as `association-required`, a warning naming the context. A `remote` match alone therefore selects shared defaults only.

## Invalid definitions

- An unknown parent, a parent cycle, an order list naming an unknown context, and an explicit selection or edit naming an unknown context are errors (`unknown-context`, or `invalid-context` for a cycle): resolution fails, because dropping the context silently would change which values apply and where edits go.
- An invalid or unreadable shared definition makes its context unavailable and is reported as `invalid-context`, a warning. It becomes an error when a parent, the order list, a selection or an edit names that context.
- An invalid personal definition keeps the context without its `path` rules, with the same warning. An invalid order list leaves the order to ASCII ID, with the same warning.
- A directory in the contexts store that holds no shared definition is not a context. It is reported as `invalid-context` with severity info; a hidden entry is skipped silently.
- Duplicate IDs are an error.

## Managing contexts

A management implementation creates, changes and removes contexts through explicit operations. Removing a context MUST be refused while another context names it as parent, and, unless forced, while any component keeps a layer in it; the refusal names those components. Changing a parent MUST be refused when it would create a cycle. A removed context is also removed from the order list.
