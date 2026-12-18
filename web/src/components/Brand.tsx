/** The kon-fig wordmark from the brand kit (logos/wordmark-*.svg), as paths. */
export function Wordmark({ onDark = false, width = 122 }: { onDark?: boolean; width?: number }) {
  const ink = onDark ? '#F8F5EF' : '#381747'
  const fig = onDark ? '#ECA8E0' : '#984592'
  const leaf = onDark ? '#C0D58B' : '#8AA06B'
  return (
    <svg role="img" aria-label="kon-fig" width={width} height={Math.round((width * 220) / 640)} viewBox="0 0 640 220">
      <g transform="translate(4 3)">
        <g fill="none" strokeWidth="29" strokeLinecap="round" strokeLinejoin="round" stroke={ink}>
          <path d="M19 29V145 M22 112L76 65 M44 95L83 145" />
          <ellipse cx="149" cy="105" rx="40" ry="43" />
          <path d="M230 66V145 M230 99C230 52 299 46 299 96V145" />
          <path stroke={leaf} strokeWidth="21" d="M339 108H372" />
          <path
            stroke={fig}
            d="M424 145V51Q424 20 455 25 M402 73H451 M493 73V145 M612 68V151C612 192 578 202 542 185"
          />
          <ellipse stroke={fig} cx="573" cy="105" rx="38" ry="42" />
        </g>
        <path fill={leaf} d="M478 48Q471 14 525 5Q522 46 487 48L508 22Z" />
      </g>
    </svg>
  )
}

/** The small fig mark with a leaf, used as a bullet in the draft badge. */
export function FigMark({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 96 100">
      <path fill="#8AA06B" d="M54 23Q55 2 82 3Q78 25 54 23" />
      <path fill="#4B2E83" d="M48 4C51 26 88 37 88 66C88 113 8 113 8 66C8 39 40 29 40 9Z" />
    </svg>
  )
}
