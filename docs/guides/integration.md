---
title: "Integrating applications"
description: "Adopt the standard in any kind of software"
---

# Integrating applications

Any program that reads settings can use the standard: a command-line tool, a service, a desktop application, a CI job or an agent. None of it is specific to agents. No released resolver exists yet, so this page describes what an integration consists of, not a package to install.

## What every application does

1. **Choose a component ID.** A stable reverse-domain name such as `org.example.reportgen`. It never changes when the package is renamed.
2. **Write a declaration** and ship it with the application: a JSON Schema for the settings, the defaults, the logical secrets, and metadata for the settings that need it. Mark as `securitySensitive` every setting that decides where a secret is sent, and as `personal` every setting that is one person's own answer.
3. **Load** at startup, passing the declaration. Use the values; show the diagnostics.
4. **Ask for secrets when they are needed**, by logical name, in one request.
5. **Treat "not ready" as a normal state.** An interactive program turns inspect's `missing` list into questions and writes the answers to the recommended scope. An unattended one reports the list and stops.

The [walkthrough](walkthrough.md) shows all five for one application.

## Ways to connect

| Approach | For | How |
| --- | --- | --- |
| Library | Programs that can link a resolver | Call load and the secret request as functions; secrets are return values |
| CLI | Scripts, and programs in a language with no library | Run a resolver that follows the [CLI binding](../specification/cli.md): JSON on standard output, secrets on a separate descriptor, documented exit statuses |
| Wrapper | Programs that cannot be changed | A launcher loads the configuration and starts the program with selected values and secrets in that child's environment only |

All three give the same result for the same inputs. That is the point of the standard.

## By kind of software

**Command-line tools.** Global settings for the person, project settings in the repository, a checkout layer for one working copy. Offer `--set` style overrides as the invocation scope. Bind secrets to a password manager and name a `cacheEnv` variable so that it asks once per session.

**Services and containers.** Usually no workspace at all: the system scope holds the deployment's settings, declared environment bindings carry per-instance overrides, and a profile selects the environment. Secrets come from the `env` provider or from files mounted by the orchestrator through the `file` provider. Run noninteractively and in strict mode, so that a discarded operation fails the start instead of passing as a warning.

**CI jobs.** The project layer and a `ci` profile overlay hold the job's settings; the job's own environment supplies secrets through `env` bindings kept in the CI machine's global layer or passed with the invocation. Nothing prompts.

**Desktop applications.** The global scope is the person's preferences; contexts separate work for different organizations. A settings screen is inspect plus edit: draw a field for each setting from the schema and metadata, show where each value comes from, and write to the scope the person picks.

**Agents and their tools.** The same, plus what is particular to agents: instructions for onboarding, verification steps, dependencies on other skills. Those travel in a declaration extension and are worked by an adapter; see [migrating from ACS](acs-migration.md).

## Things to get right

- Distinguish missing configuration from a failed provider; they need different help.
- Never fall back to a default silently when a path or a secret does not resolve.
- Verify connectivity explicitly, after configuration is valid. A valid reference is not a working credential.
- When starting another program in a different directory, resolve for that directory.
- Use a secret only for the audience the declaration names.
