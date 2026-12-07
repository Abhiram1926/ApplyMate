import { useId } from 'react'
import { cn } from '../../utils/cn'

/*
  Buddy, drawn in SVG so it stays sharp at any size and every part can move:

    mood     idle | thinking | happy | sleeping | waving | talking | listening
    look     { x, y } from -1 to 1: where the eyes point (the parent follows the mouse)

  Motion is all CSS (index.css: buddy-*), so reduced-motion users get a still Buddy.
*/
export default function BuddyCharacter({ mood = 'idle', look = { x: 0, y: 0 }, className }) {
  const id = useId().replace(/:/g, '')
  const eyesClosed = mood === 'sleeping'
  const happy = mood === 'happy' || mood === 'waving'
  const thinking = mood === 'thinking'
  const talking = mood === 'talking'
  const listening = mood === 'listening'
  const eyeX = thinking ? 3 : look.x * 4
  const eyeY = thinking ? -3 : look.y * 3

  return (
    <svg viewBox="0 0 120 130" className={cn('overflow-visible', className)} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7b6ff0" />
          <stop offset="0.55" stopColor="#5145cd" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="0.3" cy="0.2" r="0.6">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ground shadow: shrinks while Buddy floats up */}
      <ellipse cx="60" cy="124" rx="30" ry="4.5" fill="#171735" opacity="0.18" className="buddy-shadow" />

      <g className={cn('buddy-body', mood === 'sleeping' && 'buddy-body-slow')}>
        {/* antenna */}
        <line x1="60" y1="26" x2="60" y2="12" stroke="#7b6ff0" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="10" r="6" fill={thinking || listening ? '#f0abfc' : '#a5b4fc'} filter={`url(#${id}-glow)`} className={thinking || listening ? 'buddy-antenna-busy' : 'buddy-antenna'} />

        {/* arms (behind the body). Waving: both arms swing up from the shoulders and wave, mirrored. */}
        <g className={cn(mood === 'waving' && 'buddy-wave-left')} style={{ transformOrigin: '18px 66px' }}>
          <rect x="8" y="62" width="16" height="30" rx="8" fill="#6355dc" transform="rotate(18 16 64)" />
        </g>
        <g className={cn(mood === 'waving' && 'buddy-wave-right')} style={{ transformOrigin: '102px 66px' }}>
          <rect x="96" y="62" width="16" height="30" rx="8" fill="#6d4be6" transform="rotate(-18 104 64)" />
        </g>

        {/* head + body */}
        <rect x="18" y="24" width="84" height="80" rx="34" fill={`url(#${id}-body)`} />
        <rect x="18" y="24" width="84" height="80" rx="34" fill={`url(#${id}-shine)`} />

        {/* face screen */}
        <rect x="30" y="40" width="60" height="40" rx="19" fill="#171735" />
        <rect x="30" y="40" width="60" height="40" rx="19" fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="2" />

        {/* eyes: outer group moves with the mouse, inner group blinks */}
        <g transform={`translate(${eyeX} ${eyeY})`} style={{ transition: 'transform 180ms ease-out' }}>
          {eyesClosed ? (
            <g stroke="#a5f3fc" strokeWidth="3.5" strokeLinecap="round" fill="none">
              <path d="M41 60 q6 4 12 0" />
              <path d="M67 60 q6 4 12 0" />
            </g>
          ) : happy ? (
            <g stroke="#a5f3fc" strokeWidth="4" strokeLinecap="round" fill="none" filter={`url(#${id}-glow)`}>
              <path d="M41 62 q6 -8 12 0" />
              <path d="M67 62 q6 -8 12 0" />
            </g>
          ) : (
            <g className="buddy-blink" fill="#a5f3fc" filter={`url(#${id}-glow)`}>
              {listening ? (
                <>
                  <circle cx="46.5" cy="59" r="7.5" />
                  <circle cx="73.5" cy="59" r="7.5" />
                </>
              ) : (
                <>
                  <rect x="41" y="52" width="11" height="15" rx="5.5" />
                  <rect x="68" y="52" width="11" height="15" rx="5.5" />
                </>
              )}
            </g>
          )}
        </g>

        {/* mouth */}
        {talking ? (
          <ellipse cx="60" cy="72.5" rx="5" ry="3.5" fill="#a5f3fc" className="buddy-talk" />
        ) : happy ? (
          <path d="M53 71 q7 6 14 0" stroke="#a5f3fc" strokeWidth="3" strokeLinecap="round" fill="none" />
        ) : thinking ? (
          <circle cx="62" cy="72" r="2.5" fill="#a5f3fc" />
        ) : (
          <path d="M55 72 q5 2.5 10 0" stroke="#a5f3fc" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity={eyesClosed ? 0.6 : 1} />
        )}

        {/* cheeks */}
        <circle cx="34" cy="86" r="5" fill="#f472b6" opacity="0.35" />
        <circle cx="86" cy="86" r="5" fill="#f472b6" opacity="0.35" />
      </g>

      {/* listening: sound waves on both sides */}
      {listening && (
        <g stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M8 52 q-6 10 0 20" className="buddy-wave-ring" />
          <path d="M1 46 q-9 16 0 32" className="buddy-wave-ring [animation-delay:0.3s]" />
          <path d="M112 52 q6 10 0 20" className="buddy-wave-ring" />
          <path d="M119 46 q9 16 0 32" className="buddy-wave-ring [animation-delay:0.3s]" />
        </g>
      )}

      {/* sleeping: little z's drifting up */}
      {eyesClosed && (
        <g fill="#7c3aed" fontFamily="Plus Jakarta Sans, Inter, sans-serif" fontWeight="800">
          <text x="96" y="26" fontSize="12" className="buddy-z">z</text>
          <text x="104" y="16" fontSize="9" className="buddy-z [animation-delay:0.8s]">z</text>
          <text x="110" y="8" fontSize="7" className="buddy-z [animation-delay:1.6s]">z</text>
        </g>
      )}
    </svg>
  )
}
