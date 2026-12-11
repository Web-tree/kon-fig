---
title: "Contexts"
description: "Grouping workspaces, matching rules and context order"
---

# Contexts

A context is a named group of workspaces: every project of one organization, wherever it is cloned, or every folder under one directory. What the group shares is written once into the context instead of once per project. Each context in effect contributes two layers, shared then personal, between the global and project scopes (see [scope order](scopes.md)).

## Definitions

A context has an ID, an optional parent ID and matching rules. The ID uses lowercase ASCII letters, digits and hyphens, begins with a letter or digit, is 1–64 characters long, and is not a reserved device name (see [files](files.md#safe-path-segments)). Definitions are registered outside the project. A project document cannot define a context; by the remote or project ID it claims it can at most bring a context's shared layer into effect, never its personal one.

A definition has two parts, kept in separate documents and in separate places:

| Part | Holds | Shared with others |
| --- | --- | --- |
| Shared definition | ID, optional parent, rules of kind `remote` and `project` | Yes |
| Personal definition | Rules of kind `path` and `project` | Never |

The split exists because a remote means the same on every machine and a filesystem path does not, and because the personal part is what the principal alone controls. A personal definition cannot change the ID, the parent or the order. A shared definition MUST NOT contain a `path` rule, and a personal definition MUST NOT contain a `remote` rule; a document that does is invalid. See the [shared](../../schemas/context.schema.json) and [personal](../../schemas/context-personal.schema.json) schemas.

```json
{"formatVersion": 1, "id": "acme-web", "parent": "acme",
 "match": [{"kind": "remote", "operator": "glob", "value": "github.com/acme/web-*"}]}
```

```json
{"formatVersion": 1, "match": [{"kind": "path", "operator": "prefix", "value": "~/git/acme/web"}]}
```

In the filesystem profile the `id` of a shared definition MUST equal the name of its directory; a mismatch makes the definition invalid.

A context with no rules in either part is abstract: it applies only as an ancestor or by explicit selection.

## Workspace facts

Rules are tested against facts about the workspace, which the caller or a discovery adapter supplies and the resolver snapshots:

- **Project ID**: the ID the project's manifest claims, if any. It is a claim until the checkout is [approved](identity.md#registration-and-association).
- **Remotes**: the [normalized](#remote-normalization) URL of every remote configured for the checkout and for each enclosing superproject. Any remote counts, so a fork whose upstream points at the organization is in its context.
- **Paths**: the working directory and the checkout root, each in lexical and in canonical (symlinks resolved) form. For a linked worktree the main checkout root is added only when the main repository's own administrative data lists that worktree; a directory's own claim to belong to a repository is not enough. Paths are absolute, use `/` as separator, contain no `.` or `..` segments and have no trailing separator. A path rule needs no project and no version control.

Facts are discovery input, not authority; see [personal layers](#personal-layers).

## Rules

A rule is `{"kind", "operator", "value"}` with an optional `"ignoreCase": true`. A context matches when any rule in either part matches any fact of the rule's kind: rules are ORed.

The subject and the value are split into segments on `/`. Under every operator a value MUST NOT contain an empty segment, except the leading one of an absolute path; the value `/` alone is the filesystem root. In a `path` rule a value beginning with `~/` first has `~` replaced by the principal's home directory; a `path` value MUST otherwise be absolute.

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

So `github.com/acme/*` matches `github.com/acme/web` but not `github.com/acme/platform/web`, which needs `github.com/acme/**`; and `github.com/acme/**` also matches `github.com/acme` itself. With `ignoreCase`, ASCII letters compare without regard to case under every operator; other characters always compare exactly. A set is taken as written, and holds an ASCII letter when it holds either case of it. Adjacent `**` segments mean the same as one. The home directory substituted for `~` is literal text, whatever characters it contains.

A rule with an invalid value makes its definition document invalid. Values longer than 1024 characters MUST be rejected. Matching MUST take time bounded by a documented limit.

### Remote normalization

A remote URL is normalized before matching:

1. Reject a URL that is empty or contains whitespace, a control character (U+0000–U+001F, U+007F–U+009F), a backslash, `%`, `?` or `#`.
2. Accept the form `scheme://[userinfo@]host[:port]/path` for any scheme except `file`, and the scp-like form `[user@]host:path`. The host is a name, an IPv4 address or a bracketed IPv6 address. In the scp-like form a host of a single letter is a drive letter, not a host. Anything else, including a local path, is not a network remote and yields no fact.
3. Lowercase the host. Drop the userinfo, including any password. Reject a port written with a leading zero. Drop the port when it is the scheme's default (ssh and git+ssh 22, https 443, http 80, git 9418); otherwise keep it as `host:port`.
4. From the path remove leading and trailing `/`, then one final `.git`. Keep its case.
5. Reject an empty path and any empty, `.` or `..` segment.

The result is `host[:port]/path`. A rejected URL yields no fact; it never matches.

## Order

The contexts in effect form a chain, outermost first. Later contexts override earlier ones.

1. Take every context with a matching rule, unless the request selects no context.
2. Add every ancestor of those contexts. A child need not repeat its parent's rules: when it matches, its whole parent line applies, even where the parents' own rules would not match.
3. Order the roots by the operator-defined order list, then by ASCII ID for those the list does not name. Visit each root depth-first: a parent always precedes its children, and siblings follow the order list, then ASCII ID. Each context appears once.
4. If the request explicitly selects a context, add its ancestors that are not yet in the chain, in root-to-leaf order, at the end. Then place the selected context last. The one exception: a selected context that is an ancestor of another context in the chain keeps its place, because a parent always precedes its child.

The last context in the chain is the **innermost**. It is the default target when a setting recommended for a context scope is written.

A request has two independent context inputs: whether matched contexts apply at all, and at most one explicitly selected context. An explicit selection adds a context whether or not it matched; it does not bypass trust. With matching switched off and a context selected, only that context and its ancestors apply.

Each context contributes, in this order: its shared layer, the shared layer's profile overlay, its personal layer, the personal layer's profile overlay.

When two contexts in the chain, neither an ancestor of the other, both write the same location, an ancestor or a descendant of it (by value, unset or default restoration), the resolver MUST report `context-conflict` as a warning naming both contexts and the location. The value still follows the order; the shadowing is never silent.

## Personal layers

A context's shared layer applies whenever the context is in the chain. Its personal layer may carry secret bindings and personal settings, so it needs more than a fact an untrusted directory can forge, and more than a statement in a definition other people can edit. A context's personal layer applies only when the workspace is associated with **that context itself**, by one of:

- a rule of the context's own personal definition matched: a `path` rule, or a `project` rule while the current checkout is an [approved checkout](identity.md#registration-and-association) of that project;
- an explicit selection of that context;
- an operator grant that accepts `remote` matches as associations for that context. The grant trusts whoever can edit the context's shared definition.

Association is not inherited. A parent link and the rules of a shared definition come from a document colleagues can change, so neither a matched descendant nor a matched ancestor associates a context. A personal layer that exists but is not applied MUST be reported as `association-required`, a warning naming the context. A `remote` match alone therefore selects shared defaults only.

## Invalid definitions

- An unknown parent, a parent cycle, an order list naming an unknown context, and an explicit selection or edit naming an unknown context are errors (`unknown-context`, or `invalid-context` for a cycle): resolution fails, because dropping the context silently would change which values apply and where edits go.
- An invalid or unreadable shared definition makes its context unavailable and is reported as `invalid-context`, a warning. It becomes an error when a parent, the order list, a selection or an edit names that context.
- An invalid personal definition keeps the context without its personal rules, with the same warning. An invalid order list leaves the order to ASCII ID, with the same warning.
- A directory in the contexts store that holds no shared definition is not a context. It is reported as `invalid-context` with severity info; a hidden entry is skipped silently.
- Two definitions with the same ID are an error (`invalid-context`).

## Managing contexts

A management implementation creates, changes and removes contexts through explicit operations. Creating a context MUST be refused when the ID is taken or the named parent does not exist. Changing one keeps every member it was not asked to change, writes path rules to the personal definition, remote rules to the shared one and project rules to the personal one unless asked for the shared one, and MUST be refused when asked to remove a rule that is not there. Removing a context MUST be refused while another context names it as parent, and, unless forced, while any component keeps a layer in it; the refusal names those components. Changing a parent MUST be refused when it would create a cycle. A removed context is also removed from the order list.
