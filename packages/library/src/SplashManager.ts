import { SplashConfig } from './types';
import NativeDynamicAppIcon from './NativeDynamicAppIcon';

/**
 * @deprecated Native splash APIs are no-op compatibility placeholders.
 * Use the <DynamicSplashScreen /> React component for in-app animated splash overlays.
 */
export class SplashManager {
  static async showSplash(config: SplashConfig): Promise<void> {
    return NativeDynamicAppIcon.showSplash(JSON.stringify(config));
  }

  static async hideSplash(): Promise<void> {
    return NativeDynamicAppIcon.hideSplash();
  }
}
