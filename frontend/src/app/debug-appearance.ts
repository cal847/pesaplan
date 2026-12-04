import NativeAppearance from 'react-native/Libraries/Utilities/NativeAppearance';
import { logger } from '@/lib/logging/logger';

const native: any = NativeAppearance;
const orig = native.setColorScheme.bind(native);
native.setColorScheme = (style: any) => {
  logger.debug('appearance.native_color_scheme.changed', { theme: style });
  return orig(style);
};