import { useStore } from '../store'

// Colours for the 3D office.
export const PALETTE = {
  bg: '#F3F3F4',
  floor: '#ffffff',
  zone: '#EDEAE4',
  wall: '#F4EFE7',
  accentWall: '#C9D4C3',
  trim: '#8A6646',
  ink: '#1C1C1F',
  text: '#2A2A2E',
  muted: '#9A9AA1',
}

export const CHARCOAL = '#2A2A2E'

// The brand accent colour from Settings, so the office follows the product theme.
export const useAccent = () => useStore((s) => s.settings.accent)
