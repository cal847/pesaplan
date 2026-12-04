import Svg, { Path } from 'react-native-svg';

export function Needle({ color }: { color: string }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
    >
      <Path d="M0 2 Q50 -2 100 2 Q50 6 0 2 Z" fill={color} />
    </Svg>
  );
}