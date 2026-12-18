# Kon-Fig

**One configuration standard. Any tool.**

Kon-Fig is an open, local-first, implementation-independent specification for discovering, composing, validating and securely resolving software configuration. It generalizes the [Agent Config Standard](https://github.com/Max-Levitskiy/skills/blob/main/standards/agent-config.md) concept (see [upstream project](https://github.com/Max-Levitskiy/skills)) beyond AI agents.

**Status: initial working draft (0.1.0-draft).** No stable release, certified implementation or published website is claimed. There is no installable tool yet: the repository holds the specification, schemas, conformance fixtures and a small reference resolver that runs them.

- [Documentation](docs/index.md)
- [Normative specification](docs/specification/index.md)
- [Getting started](docs/guides/getting-started.md) and a full [walkthrough](docs/guides/walkthrough.md)
- [Schemas](schemas/README.md), [conformance fixtures](conformance/README.md) and the [reference resolver](reference/README.md)
- [ACS parity](docs/project/acs-parity.md)
- [Conformance](docs/specification/conformance.md)
- [Roadmap](docs/project/roadmap.md)
- [Contributing](CONTRIBUTING.md)

The specification is the source of truth; machine-readable schemas and fixtures accompany it. A CLI or SDK is not required to understand or independently implement the standard.

```sh
bun install
bun test        # conformance fixtures against the reference resolver, plus repository checks
bun run check   # documentation navigation and links
```

## Website

`web/` is the [kon-fig.com](https://kon-fig.com) landing page, a TanStack Start app deployed by the Webtree release workflow (`.github/workflows/release.yml`, claim in `infra/k8s/`). Only changes under `web/` and the build files release it; the specification has no release tags of its own.

```sh
bun run --filter konfig-web dev   # http://localhost:3000
```

License: [MIT](LICENSE). See [governance](docs/project/governance.md) for details.
