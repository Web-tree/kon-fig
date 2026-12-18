import { useState } from 'react'
import { LAYER_COLOR, SCENARIOS, type LayerKey } from './provenance-data'

/** The walkthrough's report generator: pick a scenario, trace a layer's values. */
export function ProvenanceDemo() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0]!.id)
  const [pinned, setPinned] = useState<LayerKey | null>(null)
  const [hovered, setHovered] = useState<LayerKey | null>(null)
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0]!
  const hot = hovered ?? pinned
  const notReady = !!scenario.missing

  return (
    <>
      <div className="demo-controls">
        <div role="group" aria-label="Scenario" className="demo-scenarios">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              aria-pressed={s.id === scenario.id}
              onClick={() => {
                setScenarioId(s.id)
                setPinned(null)
                setHovered(null)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="demo-note" aria-live="polite">
          {scenario.note}
        </p>
      </div>

      <div className="demo-grid">
        <div className="panel">
          <div className="panel-head">
            <h3>Layers</h3>
            <span className="muted">Highest first. Select one to trace its values.</span>
          </div>
          <div className="layers">
            {scenario.layers.map((layer) => (
              <button
                key={layer.key}
                type="button"
                className="layer"
                data-active={hot === layer.key && !layer.absent ? '' : undefined}
                data-absent={layer.absent ? '' : undefined}
                aria-pressed={layer.absent ? undefined : pinned === layer.key}
                disabled={layer.absent}
                onClick={() => setPinned(pinned === layer.key ? null : layer.key)}
                onMouseEnter={() => !layer.absent && setHovered(layer.key)}
                onMouseLeave={() => setHovered(null)}
              >
                <span className="layer-head">
                  <span
                    aria-hidden="true"
                    className="dot"
                    style={{ background: layer.absent ? '#D9CFDD' : LAYER_COLOR[layer.key] }}
                  />
                  <span className="mono layer-scope">{layer.scope}</span>
                  {layer.tag && <span className="tag">{layer.tag}</span>}
                  <span className="layer-authority">{layer.authority}</span>
                </span>
                <span className="mono layer-where">{layer.where}</span>
                {layer.sets.map((op) => (
                  <span key={op.text} className="mono layer-op">
                    {op.discarded ? <s>{op.text}</s> : <span>{op.text}</span>}
                    {op.discarded && <span className="badge-discarded">discarded</span>}
                  </span>
                ))}
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>{notReady ? 'What inspect reports' : 'What the application receives'}</h3>
            <span className={`mono status ${notReady ? 'status-bad' : 'status-ok'}`}>
              {notReady ? 'ready: false' : 'status: "ok"'}
            </span>
          </div>

          {notReady ? (
            <div className="missing-list">
              {scenario.missing!.map((m) => (
                <div key={m.what} className="missing">
                  <span className="mono missing-head">
                    <span className="strong">{m.code}</span>
                    <span>{m.what}</span>
                  </span>
                  <span>{m.description}</span>
                  <span className="muted">
                    Belongs in <span className="mono ink">{m.target}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rows">
              {scenario.rows.map((r) => (
                <div
                  key={r.pointer}
                  className="row"
                  data-hot={hot === r.source ? '' : undefined}
                  data-dim={hot && hot !== r.source ? '' : undefined}
                >
                  <div className="row-head">
                    <span className="mono muted">{r.pointer}</span>
                    <span className="row-from">
                      <span aria-hidden="true" className="dot small" style={{ background: LAYER_COLOR[r.source] }} />
                      <span>{r.from}</span>
                    </span>
                  </div>
                  <span className="mono row-value">{r.value}</span>
                </div>
              ))}
            </div>
          )}

          <div className="diagnostics">
            <span className="strong">{notReady ? 'What happens next' : 'Diagnostics'}</span>
            {scenario.diagnostics.map((d) => (
              <span key={d.what} className="mono diagnostic">
                <span className="diag-code">{d.code}</span>
                <span>{d.what}</span>
                <span className="muted">{d.severity}</span>
              </span>
            ))}
            <span className="muted">{scenario.diagNote}</span>
          </div>
        </div>
      </div>
    </>
  )
}
