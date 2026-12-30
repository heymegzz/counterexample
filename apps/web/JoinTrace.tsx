import { useState } from 'react'
import { Pause, Play, MousePointerClick } from 'lucide-react'

type Props = { linked: boolean; onSelect: () => void; customer: string }
const ink = '#121719'
const mint = '#a2f2d6'
const orange = '#ff643c'

function RecordBlock({
  level,
  letter,
  color,
  ghost = false,
}: {
  level: number
  letter: string
  color: string
  ghost?: boolean
}) {
  const rowY = level * 52
  const side = color === orange ? '#a32e0a' : color === mint ? '#267c66' : '#48575f'
  const front = color === orange ? '#f04b21' : color === mint ? '#5bc8ac' : '#a0adb2'
  return (
    <g transform={'translate(0 ' + rowY + ')'}>
      <g className={ghost ? 'outline' : ''}>
        <path
          d="M0 0 265 108 390 52 125 -56Z"
          fill={ghost ? 'url(#ghostlines)' : color}
          stroke={ghost ? orange : ink}
        />
        {!ghost && (
          <>
            <path d="M0 0v30l265 109v-31Z" fill={front} stroke={ink} />
            <path d="M265 108v31l125-57V52Z" fill={side} stroke={ink} />
            <path d="M0 3 265 111 390 55" fill="none" stroke="#fff" opacity=".48" />
            <path
              d="M19 19v-2m11 6v-2m11 6v-2"
              strokeWidth="5"
              stroke={ink}
              strokeLinecap="round"
            />
            {Array.from({ length: 15 }, (_, k) => (
              <path
                key={k}
                d={'M' + (282 + k * 6) + ' ' + (107 - k * 2.75) + 'v16'}
                stroke={ink}
                strokeWidth={k % 3 === 0 ? 3 : 1}
                opacity=".64"
              />
            ))}
          </>
        )}
        <g transform="matrix(1 .407 -1 .448 125 -56)" fill={ghost ? orange : ink}>
          <path
            d="M0 41H265M0 83H265M65 0V125M181 0V125"
            stroke={ghost ? orange : ink}
            strokeWidth="1.2"
            opacity=".56"
          />
          <g fontFamily="var(--mono)" fontSize="16" fontWeight="bold" letterSpacing="1">
            <text x="14" y="28">
              ID
            </text>
            <text x="79" y="28">
              CUSTOMER
            </text>
            <text x="191" y="28">
              AMOUNT
            </text>
          </g>
          {[0, 1].map((i) => (
            <g key={i} transform={'translate(0 ' + i * 42 + ')'}>
              <text x="14" y="71" fontSize="22">
                0{letter === 'A' || i === 0 ? 1 : 2}
              </text>
              <text x="79" y="71" fontSize="23" fontWeight="bold">
                {i === 0 ? 'A' : letter}
              </text>
              <text x="197" y="71" fontSize="22" fontWeight="bold">
                ₹500
              </text>
            </g>
          ))}
        </g>
      </g>
    </g>
  )
}

export function JoinTrace({ linked, onSelect, customer }: Props) {
  const [paused, stop] = useState(false)
  const ok = linked
  return (
    <figure className={'trace ' + (paused ? 'paused' : '')}>
      <button
        className="tracebutton"
        onClick={onSelect}
        aria-label="Change which customer owns the second payment"
      >
        <svg
          viewBox="0 0 610 446"
          role="img"
          aria-label={
            ok ? 'Two orders, one row each' : 'A appears twice in the join. B is missing.'
          }
        >
          <defs>
            <pattern
              id="ghostlines"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(28)"
            >
              <path d="M0 0 V7" stroke="#fc653d" strokeWidth="2" opacity=".38" />
            </pattern>
            <pattern id="dots" width="19" height="19" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r=".94" fill="#94a8af" opacity=".5" />
            </pattern>
            <radialGradient id="fade">
              <stop offset=".34" stopColor="white" />
              <stop offset="1" stopColor="white" stopOpacity="0" />
            </radialGradient>
            <mask id="soft">
              <ellipse cx="303" cy="213" rx="315" ry="224" fill="url(#fade)" />
            </mask>
            <linearGradient id="focus" x2="0" y2="1">
              <stop stopColor="#f95321" stopOpacity="0" />
              <stop offset=".5" stopColor="#f95321" stopOpacity=".16" />
              <stop offset="1" stopColor="#f95321" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="610" height="446" fill="url(#dots)" mask="url(#soft)" />
          <path
            d="M7 121l453 185M95 36l490 200M24 277l477-215M104 387l479-216"
            fill="none"
            stroke="#81909a"
            strokeWidth=".65"
            opacity=".34"
            strokeDasharray="4 6"
          />
          <g transform="translate(90 84)">
            <path
              d="M0 0V178L265 286V108L390 52V230L265 286"
              fill="url(#focus)"
              stroke="#718084"
              strokeWidth=".9"
              strokeDasharray="3 6"
            />
            <g className="baseLayer">
              <RecordBlock level={3.5} letter="B" color={ok ? mint : orange} ghost={!ok} />
            </g>
            <g className="outputLayer" key={customer}>
              <RecordBlock level={2.1} letter={customer} color={ok ? mint : orange} />
            </g>
            <g className="sourceLayer">
              <RecordBlock level={0} letter="B" color="#d8e3e6" />
            </g>
          </g>
          <g fontSize="12" fontFamily="var(--mono)" fill="#e0e7e6" letterSpacing="1">
            <path d="M234 68L305 33H401" stroke="#93a5a7" strokeWidth="1" fill="none" />
            <circle cx="234" cy="68" r="4" fill="#1e2c31" stroke="#e9efed" strokeWidth="2" />
            <text x="313" y="25">
              REFERENCE
            </text>
            <path d="M456 188l53-26h80" stroke={ok ? mint : orange} fill="none" strokeWidth="1.2" />
            <text x="512" y="154" fill={ok ? mint : orange}>
              JOINED
            </text>
            <circle cx="456" cy="188" r="4" stroke="#141814" fill={ok ? mint : orange} />
            <path
              d="M255 351l-83 39H53"
              fill="none"
              stroke={ok ? mint : orange}
              strokeWidth="1.1"
            />
            <circle cx="255" cy="351" r="4" fill={ok ? mint : orange} />
            <text x="55" y="380" fill={ok ? mint : orange}>
              {ok ? 'B · RETAINED' : 'B · MISSING'}
            </text>
          </g>
          <g transform="translate(46 159)" fill="none" stroke={ok ? mint : orange}>
            <path
              d="M42 -54L5 -36Q0 -34 0 -25v76q0 8 8 12l34 14"
              strokeDasharray="4 5"
              className="route"
            />
            <path d="m35 68 8 9-11 2" />
            <g transform="translate(-17 0)">
              <rect width="34" height="34" rx="7" fill="#151c20" />
              <path d="M8 12h18M8 21h18" strokeWidth="2.8" />
              {!ok && <path d="m21 6-8 21" strokeWidth="3" />}
            </g>
          </g>
        </svg>
      </button>
      <figcaption>
        <MousePointerClick />
        Click the stack to reassign payment #2
        <button
          aria-label={paused ? 'Resume motion' : 'Pause motion'}
          onClick={() => stop(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </figcaption>
    </figure>
  )
}
