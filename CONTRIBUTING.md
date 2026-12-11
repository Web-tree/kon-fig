# Contributing to Kon-Fig

Open an issue or pull request against the draft. Explain the problem, proposed behavior, alternatives, security implications and compatibility impact.

Normative changes belong in docs/specification; update related schemas, fixtures and the reference resolver in the same PR, and run `bun test`, `bun run typecheck` and `bun run check`. Tooling is TypeScript run with Bun. Guides are informative and must not introduce conflicting requirements. Use BCP 14 language only for normative requirements.

Use Markdown with YAML front matter (title, description), relative links and fenced code blocks. Keep one topic per page, stable filenames and navigation entries. Do not put secrets into examples or fixtures.

See [governance](docs/project/governance.md) for the decision process. Contributions are licensed under the [MIT License](LICENSE).
