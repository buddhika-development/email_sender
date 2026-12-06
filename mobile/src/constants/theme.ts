import { useColorScheme } from 'react-native';

// Colours from the approved Figma design. The dark set follows the phone setting.
const light = {
  isDark: false,
  bg: '#f7f8fa',
  surface: '#ffffff',
  subtle: '#f1f3f7',
  border: '#e4e7ec',
  borderStrong: '#d0d5dd',
  text: '#101828',
  muted: '#5d6678',
  primary: '#4f46e5',
  primarySoft: '#eef0ff',
  primaryText: '#3730a3',
  accent: '#4f46e5',
  onPrimary: '#ffffff',
  success: '#067647',
  successSoft: '#ecfdf3',
  danger: '#b42318',
  dangerSoft: '#fef3f2',
  warning: '#92400e',
  warningSoft: '#fef3c7',
  // the colours given to a user's own categories
  tealSoft: '#ecfeff',
  teal: '#0e7490',
  blueSoft: '#eff6ff',
  blue: '#1d4ed8',
  violetSoft: '#f5f3ff',
  violet: '#6d28d9',
};

export type Theme = typeof light;

const dark: Theme = {
  isDark: true,
  bg: '#0b0f19',
  surface: '#121826',
  subtle: '#1c2434',
  border: '#2c374d',
  borderStrong: '#45526c',
  text: '#f3f5fa',
  muted: '#bac4d6',
  primary: '#5b54e8',
  primarySoft: '#1d2144',
  primaryText: '#dcdeff',
  accent: '#bcc2ff',
  onPrimary: '#ffffff',
  success: '#5fd695',
  successSoft: '#0f2a1e',
  danger: '#f99189',
  dangerSoft: '#321719',
  warning: '#fbbf24',
  warningSoft: '#3a2e12',
  tealSoft: '#0c2a30',
  teal: '#67e8f9',
  blueSoft: '#14233f',
  blue: '#93c5fd',
  violetSoft: '#241b3f',
  violet: '#c4b5fd',
};

export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
