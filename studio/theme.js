import { buildLegacyTheme } from 'sanity'

/** JPrunier colours (same palette as the site, see src/styles/global.css). */
export const BRAND = {
  navy: '#0B1926',
  navyLight: '#0F1D2E',
  surface: '#142535',
  violet: '#7456F1',
  violetLight: '#9B7DFF',
  orange: '#E8833A',
  gray: '#8B9AAA',
  grayDark: '#4D5D6D',
  offWhite: '#F8F9FA',
}

export const theme = buildLegacyTheme({
  '--font-family-base':
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  '--black': BRAND.navy,
  '--white': BRAND.offWhite,
  '--gray': BRAND.gray,
  '--gray-base': BRAND.grayDark,
  // Dark editor, like the site (the legacy theme builds both schemes from these)
  '--component-bg': BRAND.navy,
  '--component-text-color': BRAND.offWhite,
  '--brand-primary': BRAND.violet,
  '--default-button-color': BRAND.grayDark,
  '--default-button-primary-color': BRAND.violet,
  '--default-button-success-color': '#2BB673',
  '--default-button-warning-color': BRAND.orange,
  '--default-button-danger-color': '#E5484D',
  '--state-info-color': BRAND.violet,
  '--state-success-color': '#2BB673',
  '--state-warning-color': BRAND.orange,
  '--state-danger-color': '#E5484D',
  '--main-navigation-color': BRAND.navy,
  '--main-navigation-color--inverted': BRAND.offWhite,
  '--focus-color': BRAND.violetLight,
})
