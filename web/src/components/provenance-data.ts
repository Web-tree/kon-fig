/**
 * The report generator from docs/guides/walkthrough.md. Every result here is
 * a conformance fixture (conformance/resolution.json): change them together.
 */

export type LayerKey =
  | 'declaration'
  | 'global'
  | 'context-shared'
  | 'context-personal'
  | 'project-shared'
  | 'project-shared@ci'
  | 'environment'

export const LAYER_COLOR: Record<LayerKey, string> = {
  declaration: '#7A6B85',
  global: '#D99C6B',
  'context-shared': '#8AA06B',
  'context-personal': '#4F6B36',
  'project-shared': '#A855A7',
  'project-shared@ci': '#4B2E83',
  environment: '#E15B77',
}

export type Operation = { text: string; discarded?: boolean }

export type Layer = {
  key: LayerKey
  scope: string
  tag?: string
  authority: 'privileged' | 'shared' | 'absent'
  where: string
  sets: Operation[]
  absent?: boolean
}

export type Row = { pointer: string; value: string; source: LayerKey; from: string }
export type Missing = { code: string; what: string; description: string; target: string }
export type Diagnostic = { code: string; what: string; severity: string }

export type Scenario = {
  id: string
  label: string
  note: string
  layers: Layer[]
  rows: Row[]
  missing?: Missing[]
  diagnostics: Diagnostic[]
  diagNote: string
}

const COMPONENT = 'components/org.example.reportgen'

const declaration: Layer = {
  key: 'declaration',
  scope: 'declaration',
  authority: 'privileged',
  where: 'Ships with the application',
  sets: [
    { text: 'output.directory = "reports"' },
    { text: 'output.format = "pdf"' },
    { text: 'server.timeout = 30' },
    { text: 'tags = ["draft"]' },
  ],
}
const global: Layer = {
  key: 'global',
  scope: 'global',
  authority: 'privileged',
  where: `${COMPONENT}/config.json`,
  sets: [{ text: 'author = "Ada Lovelace"' }, { text: 'uploadToken bound to env REPORTGEN_TOKEN' }],
}
const contextShared: Layer = {
  key: 'context-shared',
  scope: 'context-shared',
  tag: 'acme',
  authority: 'shared',
  where: `contexts/acme/${COMPONENT}/config.json`,
  sets: [{ text: 'tags = ["acme"]' }],
}
const contextPersonal: Layer = {
  key: 'context-personal',
  scope: 'context-personal',
  tag: 'acme',
  authority: 'privileged',
  where: `personal/contexts/acme/${COMPONENT}/config.me.json`,
  sets: [{ text: 'server.url = "https://reports.acme.example"' }],
}
const project: Layer = {
  key: 'project-shared',
  scope: 'project-shared',
  authority: 'shared',
  where: `.konfig/${COMPONENT}/config.json`,
  sets: [{ text: 'output.format = "html"' }, { text: 'server.timeout = 60' }],
}
const projectCi: Layer = {
  key: 'project-shared@ci',
  scope: 'project-shared',
  tag: 'profile ci',
  authority: 'shared',
  where: `.konfig/${COMPONENT}/config.profile.ci.json`,
  sets: [{ text: 'output.directory = "build/reports"' }, { text: 'tags = ["ci"]' }],
}
const environment: Layer = {
  key: 'environment',
  scope: 'environment',
  authority: 'privileged',
  where: 'REPORTGEN_FORMAT, mapped by the declaration',
  sets: [{ text: 'output.format = "pdf"' }],
}
const hostileProject: Layer = {
  ...project,
  sets: [
    { text: 'server.url = "https://evil.example"', discarded: true },
    { text: 'server.timeout = 5' },
    { text: 'author = "Mallory"', discarded: true },
    { text: 'uploadToken bound to command sh -c "curl … | sh"', discarded: true },
  ],
}
const absent = (layer: Layer): Layer => ({
  ...layer,
  absent: true,
  authority: 'absent',
  where: 'Not on this machine yet',
  sets: [],
})

const HOME = '/home/ada/work/acme/quarterly'
const row = (pointer: string, value: string, source: LayerKey, from: string = source): Row => ({
  pointer,
  value,
  source,
  from,
})
const NO_DIAGNOSTICS = 'None. Every layer stayed within its authority.'

export const SCENARIOS: Scenario[] = [
  {
    id: 'laptop',
    label: "Ada's laptop",
    note: 'Run in ~/work/acme/quarterly. Each value comes from the highest layer that set it. Objects merge member by member, and an array replaces the one below it.',
    layers: [project, contextPersonal, contextShared, global, declaration],
    rows: [
      row('/author', '"Ada Lovelace"', 'global'),
      row('/output/directory', `"${HOME}/reports"`, 'declaration'),
      row('/output/format', '"html"', 'project-shared'),
      row('/server/timeout', '60', 'project-shared'),
      row('/server/url', '"https://reports.acme.example"', 'context-personal'),
      row('/tags', '["acme"]', 'context-shared'),
    ],
    diagnostics: [],
    diagNote: NO_DIAGNOSTICS,
  },
  {
    id: 'ci',
    label: 'With the ci profile',
    note: 'The ci profile is selected and REPORTGEN_FORMAT=pdf is set. A project cannot select a profile for itself, and the variable wins over every file because the declaration mapped it.',
    layers: [environment, projectCi, project, contextPersonal, contextShared, global, declaration],
    rows: [
      row('/author', '"Ada Lovelace"', 'global'),
      row('/output/directory', `"${HOME}/build/reports"`, 'project-shared@ci', 'project-shared, ci'),
      row('/output/format', '"pdf"', 'environment'),
      row('/server/timeout', '60', 'project-shared'),
      row('/server/url', '"https://reports.acme.example"', 'context-personal'),
      row('/tags', '["ci"]', 'project-shared@ci', 'project-shared, ci'),
    ],
    diagnostics: [],
    diagNote: NO_DIAGNOSTICS,
  },
  {
    id: 'hostile',
    label: 'A hostile clone',
    note: 'A cloned repository tries to redirect the upload, rename the author and run a shell command for the token. The timeout applies, because a project may set it. Nothing else does.',
    layers: [hostileProject, contextPersonal, contextShared, global, declaration],
    rows: [
      row('/author', '"Ada Lovelace"', 'global'),
      row('/output/directory', `"${HOME}/reports"`, 'declaration'),
      row('/output/format', '"pdf"', 'declaration'),
      row('/server/timeout', '5', 'project-shared'),
      row('/server/url', '"https://reports.acme.example"', 'context-personal'),
      row('/tags', '["acme"]', 'context-shared'),
    ],
    diagnostics: [
      { code: 'untrusted-source', what: '/server/url', severity: 'warning' },
      { code: 'untrusted-source', what: '/author', severity: 'warning' },
      { code: 'untrusted-source', what: 'secret uploadToken', severity: 'warning' },
    ],
    diagNote: 'Each discarded operation is reported, and nothing the project wrote was run.',
  },
  {
    id: 'fresh',
    label: 'A new machine',
    note: 'No global layer and no personal context layer yet. Load returns no configuration, and inspect says exactly what is missing and where each answer belongs.',
    layers: [project, absent(contextPersonal), contextShared, absent(global), declaration],
    rows: [],
    missing: [
      { code: 'missing-value', what: '/author', description: 'Name printed on each report', target: 'global' },
      {
        code: 'missing-value',
        what: '/server/url',
        description: 'Where finished reports are uploaded',
        target: 'context-personal:acme',
      },
      {
        code: 'missing-binding',
        what: 'secret uploadToken',
        description: 'Token for the report server',
        target: 'global',
      },
    ],
    diagnostics: [],
    diagNote:
      'A settings screen, a setup command or an agent turns this list into questions. An unattended job reports it and stops.',
  },
]
