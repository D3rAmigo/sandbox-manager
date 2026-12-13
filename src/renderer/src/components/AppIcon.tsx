import { useId } from 'react'

/** The app icon (same drawing as build/icon.svg), for the title bar. */
export function AppIcon({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3aa8ff" />
          <stop offset="1" stopColor="#0a4fa8" />
        </linearGradient>
        <linearGradient id={`${id}cube`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dbeeff" />
        </linearGradient>
      </defs>
      <rect x="12" y="12" width="232" height="232" rx="56" fill={`url(#${id}bg)`} />
      <rect x="12" y="12" width="232" height="232" rx="56" fill="none" stroke="#ffffff" strokeOpacity=".18" strokeWidth="3" />
      <g strokeLinejoin="round">
        <path d="M128 52 L196 90 L128 128 L60 90 Z" fill={`url(#${id}cube)`} />
        <path d="M60 90 L128 128 L128 206 L60 168 Z" fill="#cfe6ff" opacity=".92" />
        <path d="M196 90 L128 128 L128 206 L196 168 Z" fill="#9ccbff" opacity=".95" />
      </g>
      <g transform="translate(-1 -6)" fill="none" stroke="#0a4fa8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M146 142 L166 154 L146 166" />
        <path d="M152 184 L180 168" />
      </g>
    </svg>
  )
}
