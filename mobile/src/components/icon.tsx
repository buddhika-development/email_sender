import Svg, { Circle, Path, Rect } from 'react-native-svg';

// the same line icons as the web app
const PATHS = {
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="m20 20-3.5-3.5" />
    </>
  ),
  sparkles: (
    <>
      <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <Path d="M19 15v4M17 17h4" />
    </>
  ),
  send: (
    <>
      <Path d="M22 2 11 13" />
      <Path d="M22 2l-7 20-4-9-9-4z" />
    </>
  ),
  reply: (
    <>
      <Path d="M9 17l-5-5 5-5" />
      <Path d="M4 12h11a5 5 0 0 1 5 5v2" />
    </>
  ),
  undo: (
    <>
      <Path d="M3 7v6h6" />
      <Path d="M3.5 13A9 9 0 1 0 6 6.3L3 9" />
    </>
  ),
  stop: <Rect x="6" y="6" width="12" height="12" rx="2" />,
  paperclip: (
    <Path d="M21 11.5 12.5 20a5.5 5.5 0 0 1-7.8-7.8l8.8-8.8a3.7 3.7 0 0 1 5.2 5.2l-8.8 8.8a1.8 1.8 0 0 1-2.6-2.6L15 7" />
  ),
  back: (
    <>
      <Path d="M19 12H5" />
      <Path d="m12 19-7-7 7-7" />
    </>
  ),
  pencil: <Path d="M17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5z" />,
  mail: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="m3 7 9 6 9-6" />
    </>
  ),
  check: <Path d="M20 6 9 17l-5-5" />,
  alert: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 8v5M12 16.5v.5" />
    </>
  ),
  x: <Path d="M18 6 6 18M6 6l12 12" />,
  chevron: <Path d="m6 9 6 6 6-6" />,
  filter: <Path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  inbox: (
    <>
      <Path d="M3 13l3-8h12l3 8v6H3z" />
      <Path d="M3 13h5l1 3h6l1-3h5" />
    </>
  ),
  mic: (
    <>
      <Rect x="9" y="2" width="6" height="13" rx="3" />
      <Path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <Path d="M12 19v3" />
    </>
  ),
  logout: (
    <>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, color, size = 18 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round">
      {PATHS[name]}
    </Svg>
  );
}
