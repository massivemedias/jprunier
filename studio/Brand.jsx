import { BRAND } from './theme.js'

/** "JP" monogram used as the editor's icon (top-left, login screen). */
export function JPIcon() {
  return (
    <svg viewBox="0 0 32 32" width="100%" height="100%" aria-label="JPrunier" role="img">
      <defs>
        <linearGradient id="jp-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={BRAND.violetLight} />
          <stop offset="1" stopColor={BRAND.violet} />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#jp-grad)" />
      <text
        x="16"
        y="21.5"
        textAnchor="middle"
        fontFamily="Nunito, -apple-system, 'Segoe UI', sans-serif"
        fontWeight="700"
        fontSize="14"
        fill="#fff"
        letterSpacing="-0.5"
      >
        JP
      </text>
    </svg>
  )
}
