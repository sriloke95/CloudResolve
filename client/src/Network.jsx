import React from 'react'

// One isometric tile forms both the central server and its four endpoints.
function Stack({ x, y, levels = 1, main = false }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path d="M-78 10 0 49 78 10 0-29Z" fill="#061328" opacity=".6" />
      {Array.from({ length: levels }, (_, i) => (
        <g key={i} transform={'translate(0 ' + -i * 28 + ')'}>
          <path
            d="M-65 -5 0 27 65 -5V13L0 46 -65 13Z"
            fill="#193956"
            stroke="#5789a9"
          />
          <path d="M0 27 65-5V13L0 46Z" fill="#0c263f" stroke="#467998" />
          <path
            d="M-65-5 0-38 65-5 0 28Z"
            fill={main && i === levels - 1 ? 'url(#mint)' : 'url(#steel)'}
            stroke={main ? '#94f5e6' : '#75a9c0'}
          />
          <path
            d="M-54 7 -26 21"
            stroke="#8eefe2"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {[0, 1, 2].map((n) => (
            <circle
              key={n}
              cx={39 + n * 7}
              cy={17 - n * 3.5}
              r="1.8"
              fill="#72f1db"
            />
          ))}
          {i === levels - 1 && (
            <g
              transform="matrix(1 .5 -1 .5 0 -5)"
              stroke={main ? '#064b50' : '#96dedc'}
              fill="none"
              strokeWidth="3.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {main ? (
                <path d="M-24 0H-11L-5 -17 5 17 12 0H24" />
              ) : (
                <>
                  <rect x="-12" y="-12" width="24" height="24" rx="4" />
                  <path d="M-5 0H5M0-5V5" />
                </>
              )}
            </g>
          )}
        </g>
      ))}
    </g>
  )
}
export default function Network() {
  const paths = [
    'M73 157 182 212 279 163',
    'M486 157 377 212 279 163',
    'M160 282 160 242 280 182',
    'M400 282 400 242 280 182',
  ]
  return (
    <svg className="network" viewBox="0 0 560 355" aria-hidden="true">
      <defs>
        <linearGradient id="steel">
          <stop stopColor="#28567a" />
          <stop offset="1" stopColor="#153354" />
        </linearGradient>
        <linearGradient id="mint" x2="1" y2="1">
          <stop stopColor="#befff3" />
          <stop offset="1" stopColor="#32c7b4" />
        </linearGradient>
        <pattern
          id="diamond"
          patternUnits="userSpaceOnUse"
          width="84"
          height="42"
        >
          <path
            d="M0 21 42 0 84 21 42 42Z"
            stroke="#639abc"
            fill="none"
            opacity=".26"
          />
        </pattern>
        <radialGradient id="fade">
          <stop stopColor="white" />
          <stop offset="1" stopColor="black" />
        </radialGradient>
        <mask id="vignette">
          <ellipse cx="280" cy="175" rx="342" ry="181" fill="url(#fade)" />
        </mask>
      </defs>
      <rect
        width="560"
        height="355"
        fill="url(#diamond)"
        mask="url(#vignette)"
      />
      <g fill="none" stroke="#53caba">
        <path
          d="M38 196 280 317 522 196M39 102 218 13 257 33M503 95 344 15 300 37"
          strokeDasharray="4 6"
          opacity=".6"
        />
        {paths.map((d) => (
          <g key={d}>
            <path d={d} strokeWidth="7" opacity=".12" />
            <path d={d} strokeWidth="2" />
          </g>
        ))}
      </g>
      <Stack x={74} y={121} levels={2} />
      <Stack x={485} y={121} levels={2} />
      <Stack x={160} y={265} />
      <Stack x={400} y={265} />
      <Stack x={280} y={150} levels={4} main />
      {[
        [154, 198],
        [405, 198],
        [197, 223],
        [362, 223],
        [280, 317],
      ].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="9" fill="#5de2d5" opacity=".16" />
          <circle cx={x} cy={y} r="3.7" fill="#aefbed" />
        </g>
      ))}
    </svg>
  )
}
