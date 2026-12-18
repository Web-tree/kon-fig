import { createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { FigMark, Wordmark } from '../components/Brand'
import { ProvenanceDemo } from '../components/ProvenanceDemo'
import mascotHug from '../assets/mascot-hug.webp'
import mascotGuard from '../assets/mascot-guard.webp'
import { LINKS } from '../site'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <div id="top" className="page">
      <Header />
      <main>
        <Hero />
        <Provenance />
        <Secrets />
        <Integrate />
        <Status />
        <Closing />
      </main>
      <Footer />
    </div>
  )
}

function Header() {
  return (
    <header className="wrap site-header">
      <a href="#top" aria-label="Kon-Fig home" className="home-link">
        <Wordmark />
      </a>
      <nav className="site-nav" aria-label="Main">
        <a href="#provenance">How it works</a>
        <a href="#secrets">Secrets</a>
        <a href="#integrate">Integrate</a>
        <a href="#status">Status</a>
        <a href={LINKS.repo}>GitHub</a>
      </nav>
    </header>
  )
}

function Hero() {
  return (
    <section className="wrap hero">
      <div className="hero-copy">
        <div className="draft-badge">
          <FigMark />
          <span>Working draft 0.1.0-draft</span>
        </div>
        <h1 className="display">
          <span>One configuration standard.</span> <span>Any tool.</span>
        </h1>
        <p className="lede">
          Kon-Fig is an open, local-first specification for discovering, composing, validating and securely resolving
          software configuration. A command-line tool, a service, a desktop app, a CI job and an agent all read their
          settings the same way.
        </p>
        <div className="actions">
          <a className="btn btn-primary" href={LINKS.spec}>
            Read the specification
          </a>
          <a className="btn btn-outline" href={LINKS.walkthrough}>
            Follow the walkthrough
          </a>
        </div>
        <p className="small muted">
          There is no installable tool yet. The repository holds the specification, JSON Schemas, conformance fixtures
          and a small reference resolver that runs them.
        </p>
      </div>

      <div className="hero-art">
        <div className="hero-stage">
          <svg aria-hidden="true" viewBox="0 0 260 220" className="hero-window">
            <rect x="6" y="6" width="248" height="208" rx="18" fill="#F1ECE2" />
            <path d="M6 46H254" />
            <circle cx="30" cy="26" r="3" />
            <circle cx="50" cy="26" r="3" />
            <path d="M58 84C44 84 50 106 38 110C50 114 44 136 58 136" />
            <path d="M84 92H150 M84 110H132 M84 128H150" />
          </svg>
          <svg aria-hidden="true" viewBox="0 0 60 60" className="hero-spark">
            <path d="M10 34L22 8" />
            <path d="M30 48L54 34" />
          </svg>
          <img
            className="hero-mascot"
            src={mascotHug}
            alt="Kon-Fig, a smiling horse hugging a sliced fig."
            width={1000}
            height={889}
            fetchPriority="high"
          />
        </div>
        <p className="name-note small muted">
          <span lang="pl" className="strong ink">
            Koń
          </span>{' '}
          is Polish for horse. Add a fig, say it out loud, and you get config.
        </p>
      </div>
    </section>
  )
}

function Provenance() {
  return (
    <section id="provenance" className="band band-dark">
      <div className="wrap stack-40">
        <div className="section-intro">
          <h2 className="display">Every value knows where it came from</h2>
          <p>
            An application declares its settings once. You, your organization and your project each add a layer. The
            resolver merges them, validates the result and reports the source of every value. This is the report
            generator from the walkthrough, and each result below is a conformance fixture.
          </p>
        </div>
        <ProvenanceDemo />
      </div>
    </section>
  )
}

function Secrets() {
  return (
    <section id="secrets" className="wrap secrets">
      <div className="secrets-art">
        <img
          src={mascotGuard}
          alt="The Kon-Fig horse wearing a key, resting a hoof on a padlocked fig."
          width={820}
          height={789}
          loading="lazy"
        />
      </div>
      <div className="secrets-copy">
        <h2 className="display">Secrets stay out of the file</h2>
        <p className="lede-sm">
          A configuration document never contains a secret. It holds a reference saying where to fetch one, and the
          resolver fetches it only when the application asks.
        </p>
        <pre className="code" aria-label="A secret binding">
          <code>
            <K>"bindings"</K>
            <P>{': {'}</P>
            {'\n  '}
            <K>"uploadToken"</K>
            <P>{': {'}</P>
            {'\n    '}
            <K>"provider"</K>
            <P>: </P>
            <V>"env"</V>
            <P>,</P>
            {'\n    '}
            <K>"parameters"</K>
            <P>{': { '}</P>
            <K>"name"</K>
            <P>: </P>
            <V>"REPORTGEN_TOKEN"</V>
            <P>{' }'}</P>
            {'\n  '}
            <P>{'}'}</P>
            {'\n'}
            <P>{'}'}</P>
          </code>
        </pre>
        <div className="facts">
          <div>
            <h3>Asked for by name</h3>
            <p>
              The application requests <span className="mono">uploadToken</span> when it is about to upload. Loading
              and inspecting never touch a provider.
            </p>
          </div>
          <div>
            <h3>Delivered separately</h3>
            <p>
              The value travels on a channel apart from the configuration. With a password manager it never sits in an
              environment variable at all.
            </p>
          </div>
          <div>
            <h3>Bound only by you</h3>
            <p>
              A project file cannot bind a secret or change where one is sent. Those come from privileged layers, and
              every discarded attempt is reported.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

const K = ({ children }: { children: ReactNode }) => <span className="tok-key">{children}</span>
const V = ({ children }: { children: ReactNode }) => <span className="tok-str">{children}</span>
const P = ({ children }: { children: ReactNode }) => <span className="tok-punct">{children}</span>

const WAYS = [
  {
    title: 'Library',
    who: 'For programs that can link a resolver.',
    how: 'Call load and the secret request as functions. Secrets are return values.',
    icon: (
      <>
        <path d="M10 5H24L31 12V35H10Z" />
        <path d="M24 5V12H31" />
        <path d="M18 18C15 18 17 23 14 24C17 25 15 30 18 30" />
        <path d="M23 18C26 18 24 23 27 24C24 25 26 30 23 30" />
      </>
    ),
  },
  {
    title: 'CLI',
    who: 'For scripts, and languages with no library.',
    how: 'Run a resolver that follows the CLI binding: JSON on standard output, secrets on a separate descriptor, documented exit statuses.',
    icon: (
      <>
        <rect x="4" y="7" width="32" height="26" rx="4" />
        <path d="M4 14H36" />
        <path d="M11 20L16 24L11 28" />
        <path d="M20 28H28" />
      </>
    ),
  },
  {
    title: 'Wrapper',
    who: 'For programs that cannot be changed.',
    how: "A launcher loads the configuration and starts the program with selected values and secrets in that child's environment only.",
    icon: (
      <>
        <rect x="4" y="4" width="32" height="32" rx="6" />
        <rect x="13" y="13" width="14" height="14" rx="3" />
        <path d="M20 4V13 M20 27V36" />
      </>
    ),
  },
]

const KINDS: { title: string; body: ReactNode }[] = [
  {
    title: 'Command-line tools',
    body: (
      <>
        Global settings for the person, project settings in the repository and a checkout layer for one working copy.
        A <span className="mono">--set</span> style flag is the invocation scope.
      </>
    ),
  },
  {
    title: 'Services and containers',
    body: "Usually no workspace at all. The system scope holds the deployment's settings, declared environment bindings carry per-instance overrides and a profile selects the environment.",
  },
  {
    title: 'CI jobs',
    body: (
      <>
        The project layer and a <span className="mono">ci</span> profile overlay hold the job's settings. The job's own
        environment supplies the secrets. Nothing prompts.
      </>
    ),
  },
  {
    title: 'Desktop applications',
    body: "The global scope is the person's preferences, and contexts separate work for different organizations. A settings screen is inspect plus edit.",
  },
  {
    title: 'Agents and their tools',
    body: 'The same, plus what is particular to agents: onboarding instructions, verification steps and dependencies on other skills, carried in a declaration extension.',
  },
]

function Integrate() {
  return (
    <section id="integrate" className="band band-sand">
      <div className="wrap stack-56">
        <div className="section-intro">
          <h2 className="display">Three ways in, one result</h2>
          <p>
            Any program that reads settings can use the standard. Link a resolver, shell out to one, or wrap a program
            you cannot change. All three give the same result for the same inputs. That is the point of a standard.
          </p>
        </div>
        <div className="ways">
          {WAYS.map((w) => (
            <div key={w.title} className="way">
              <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40" className="way-icon">
                {w.icon}
              </svg>
              <h3 className="display">{w.title}</h3>
              <p className="strong">{w.who}</p>
              <p className="soft">{w.how}</p>
            </div>
          ))}
        </div>
        <div className="kinds">
          {KINDS.map((k) => (
            <div key={k.title} className="kind">
              <h3 className="display">{k.title}</h3>
              <p>{k.body}</p>
            </div>
          ))}
        </div>
        <a className="text-link" href={LINKS.integration}>
          Read the integration guide
        </a>
      </div>
    </section>
  )
}

// Counts as of the 0.1.0 draft; update with the specification.
const TODAY = [
  'The specification, in 15 normative chapters',
  '9 JSON Schemas for its documents',
  '383 conformance cases in 16 language-neutral fixture files',
  'A reference resolver that runs every one of them',
]
const NOT_YET: ReactNode[] = [
  'The filesystem profile: discovery, storage and ownership checks',
  'The remaining secret providers',
  'Management operations',
  <>
    The <span className="mono">konfig</span> CLI that follows the binding
  </>,
  'The ACS adapter and migration tool',
]
const ROADMAP = [
  { title: 'Draft', body: 'Review the normative decisions and the threat model. Complete the schemas and fixtures.' },
  {
    title: 'Reference implementation',
    body: 'The filesystem profile, the remaining providers, management operations and a CLI.',
  },
  {
    title: 'Adoption',
    body: 'Validate with ACS consumers, a non-agent CLI, a CI job and a no-code-change adapter, on Linux, macOS and Windows.',
  },
  {
    title: 'Stable release',
    body: 'Security review, independent implementations passing the conformance vectors, versioned documentation. No date is committed.',
  },
]

function Status() {
  return (
    <section id="status" className="wrap section stack-56">
      <div className="section-intro">
        <h2 className="display">A draft, and honest about it</h2>
        <p>
          Kon-Fig generalizes the <a href={LINKS.acsParity}>Agent Config Standard</a> beyond AI agents. The
          specification is the source of truth, so you need no CLI or SDK to understand it or to implement it yourself.
          No stable release or certified implementation is claimed.
        </p>
      </div>
      <div className="status-lists">
        <div>
          <h3 className="display">In the repository today</h3>
          <ul className="checklist">
            {TODAY.map((t) => (
              <li key={t}>
                <svg aria-hidden="true" width="16" height="14" viewBox="0 0 16 14" className="tick">
                  <path d="M2 7.5L6 11.5L14 2.5" />
                </svg>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="display">Not built yet</h3>
          <ul className="checklist">
            {NOT_YET.map((t, i) => (
              <li key={i}>
                <svg aria-hidden="true" width="16" height="14" viewBox="0 0 16 14" className="ring">
                  <circle cx="8" cy="7" r="5" />
                </svg>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <ol className="roadmap">
        {ROADMAP.map((step, i) => (
          <li key={step.title} className={i === 0 ? 'current' : undefined}>
            <span className="roadmap-head">
              <span className="display roadmap-num">{i + 1}</span>
              {i === 0 && <span className="here">We are here</span>}
            </span>
            <h3 className="display">{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Closing() {
  return (
    <section className="band band-dark">
      <div className="wrap closing">
        <div className="closing-copy">
          <h2 className="display">Read it, run it, poke holes in it</h2>
          <p>
            The draft gets better every time someone finds an ambiguity. Clone the repository, run the fixtures and
            tell us where the standard is unclear.
          </p>
          <div className="actions">
            <a className="btn btn-light" href={LINKS.spec}>
              Read the specification
            </a>
            <a className="btn btn-outline-light" href={LINKS.repo}>
              Open the repository
            </a>
          </div>
        </div>
        <pre className="code terminal" aria-label="Run the conformance fixtures">
          <code>
            <Cmd>git clone https://github.com/Web-tree/kon-fig</Cmd>
            <Cmd>cd kon-fig</Cmd>
            <Cmd>bun install</Cmd>
            <Cmd comment="conformance fixtures">bun test</Cmd>
            <Cmd comment="documentation links">bun run check</Cmd>
          </code>
        </pre>
      </div>
    </section>
  )
}

function Cmd({ children, comment }: { children: ReactNode; comment?: string }) {
  return (
    <span className="cmd">
      <span aria-hidden="true" className="prompt">
        ${' '}
      </span>
      {children}
      {comment && <span className="tok-punct"> # {comment}</span>}
      {'\n'}
    </span>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <Wordmark onDark width={104} />
          <span>Configuration made simple.</span>
        </div>
        <nav aria-label="Footer" className="footer-nav">
          <a href={LINKS.spec}>Specification</a>
          <a href={LINKS.walkthrough}>Walkthrough</a>
          <a href={LINKS.conformance}>Conformance</a>
          <a href={LINKS.roadmap}>Roadmap</a>
          <a href={LINKS.contributing}>Contributing</a>
          <a href={LINKS.license}>MIT license</a>
        </nav>
      </div>
    </footer>
  )
}
