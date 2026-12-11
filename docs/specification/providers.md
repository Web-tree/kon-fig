---
title: "Secret providers"
description: "Provider contract and the standard providers"
---

# Secret providers

A provider turns a binding's parameters into a secret. This page defines the contract every provider follows and the providers this draft specifies. The Secrets conformance profile requires `env` and `file`; the others are optional, and an implementation that offers one MUST follow its specification here.

## Contract

- **Identifier.** Lowercase ASCII letters, digits, `.` and `-`, beginning with a letter or digit. Identifiers without a dot are reserved for this specification, including names a later version may add; third-party providers MUST use a reverse-domain name such as `com.example.vault`.
- **Parameters.** A provider defines a JSON Schema for its parameters, with no unknown properties allowed. The [bindings schema](../../schemas/bindings.schema.json) carries the schemas of the standard providers. Parameters never contain a secret.
- **Result.** One UTF-8 string. Where a provider reads a stream or file, exactly one trailing line terminator (`\n` or `\r\n`) is removed.
- **Limits.** A finite, documented time limit (30 seconds unless documented otherwise) and output limit (64 KiB unless documented otherwise). Exceeding the time limit is `provider-timeout`; exceeding the output limit is `provider-failed`.
- **Failures.** `provider-unavailable` when the provider, or a tool it needs, is not present; `secret-not-found` when the provider works but has nothing under that reference; `interaction-required` when it needs a person and the request is noninteractive; `provider-failed` otherwise. Messages name the logical secret, the provider and a fix; they never include provider output.
- **Processes.** A provider that runs a program resolves it from a trusted path, passes arguments as an array without a shell, never puts a secret in its arguments, and discards its standard error. The program receives a base environment only: the home directory, the trusted search path, the user name, locale and time zone, the temporary directory and the platform's per-user directory variables. Each provider below says what it adds.
- **Paths.** A provider that reads a file takes `path` and an optional `base`. With `base: document`, the default, a relative path resolves against the directory of the layer document that holds the binding; a declared default resolves against the declaration's directory; in an invocation override, which has no document, a relative path is refused (`invalid-binding`). The trusted base directory a request may carry is for path settings only. With `base: checkout` it resolves against the root of the current checkout, so that one binding in a personal layer reads each checkout's own file. The checkout then supplies the secret, so three conditions apply: the checkout MUST be approved, the canonical path MUST stay inside the canonical checkout root, and the target MUST be a regular file. Otherwise, and without a checkout, the secret is `secret-not-found`. `~/` resolves against the principal's home directory.

No provider is invoked while inspecting, describing or validating configuration.

## env

Parameters: `name`, matching `[A-Za-z_][A-Za-z0-9_]*`.

The value of that environment variable in the resolver's own environment. An unset variable is `secret-not-found`. An empty value is subject to the declaration's `allowEmpty`. This is the provider for CI and for containers that receive secrets as variables.

## file

Parameters: `path`; optional `base`.

The contents of a regular file, such as a secret mounted into a container at `/run/secrets/token`. A missing file is `secret-not-found`; a directory, a file over the output limit or invalid UTF-8 is `provider-failed`. An implementation SHOULD warn when other users can read the file.

## dotenv

Parameters: `path`, `name`; optional `base`.

One variable from a `KEY=value` file. Parsing:

- The file is UTF-8. Lines end with `\n` or `\r\n`.
- Blank lines, lines whose first non-space character is `#`, and lines without `=` are skipped.
- An optional leading `export ` is ignored. The name is the text before the first `=`, trimmed; the value is the text after it.
- The value is first trimmed of surrounding spaces and tabs. A value then wrapped in double quotes has the quotes removed and the escapes `\n`, `\r`, `\t`, `\\` and `\"` replaced; any other backslash stays as written. A value wrapped in single quotes has the quotes removed and is otherwise literal. Any other value is literal; `#` does not start a comment inside a value.
- Values do not span lines and are not expanded. When a name is defined more than once, the last definition wins.

A missing file or name is `secret-not-found`. Where the file lies inside a version-controlled working tree, an implementation that can ask the version-control system MUST refuse it with `provider-failed` unless the file is ignored there: a tracked dotenv file leaks its secret.

## 1password

Parameters: `ref`, beginning with `op://`; optional `account`.

The result of the 1Password CLI reading that reference (`op read <ref>`, with `--account <account>` when given). `account` matters when a person has several accounts. The CLI receives the base environment and every variable whose name begins with `OP_`. It may ask for biometric or interactive approval, so this provider needs an interactive request, a session cache or a service-account environment; otherwise it fails as the contract describes. A missing CLI is `provider-unavailable`.

## keychain

Parameters: `service`, `account`.

A generic password from the operating system's credential store: on macOS the Keychain item with that service and account. Mappings for other platforms are not specified in this draft; an implementation without one reports `provider-unavailable`.

## command

Parameters: `executable`; `args`, an array of strings, default empty; optional `env`, an array of environment variable names to pass through.

The standard output of that program. `executable` is an absolute path, a `~/` path, or a bare name without a separator, looked up on the trusted search path; any other relative path is refused (`invalid-binding`). It is never passed to a shell. A nonzero exit status is `provider-failed`. The program receives the base environment and the variables named in `env`, and nothing else: a tool that reads its address or login from the environment needs those names listed.

This is the escape hatch for secret managers without a provider of their own, and it runs a program of the binding author's choosing. That is acceptable only because a binding is honoured from privileged layers alone. A tool that writes such a binding on a person's behalf MUST show them the executable and arguments first.

A shell pipeline is expressed explicitly, for example `{"executable": "sh", "args": ["-c", "vault kv get -field=token secret/app"]}`, which keeps the use of a shell visible in the reference.
