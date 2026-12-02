import type { TurboModule } from 'react-native';
import { TurboModuleRegistry, NativeModules } from 'react-native';

/**
 * TurboModule spec for @krishnavm/react-native-dynamic-app-icon.
 */
export interface Spec extends TurboModule {
  changeIcon(iconName: string): Promise<boolean>;
  restoreDefaultIcon(): Promise<boolean>;
  getCurrentIcon(): Promise<string>;
  showSplash(configStr: string): Promise<void>;
  hideSplash(): Promise<void>;
}

const TurboModuleInstance = TurboModuleRegistry.get<Spec>('DynamicAppIcon');

let cachedModule: Spec | null | undefined;

const getNativeModule = (): Spec | null => {
  if (cachedModule !== undefined) {
    return cachedModule;
  }

  if (TurboModuleInstance) {
    cachedModule = TurboModuleInstance;
    return cachedModule;
  }

  const candidateNames = ['DynamicAppIcon', 'RNDynamicAppIcon'];

  for (const name of candidateNames) {
    try {
      if (NativeModules && NativeModules[name]) {
        cachedModule = NativeModules[name] as Spec;
        return cachedModule;
      }
    } catch {}
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn('[NativeDynamicAppIcon] Native module DynamicAppIcon could not be resolved.');
  }
  cachedModule = null;
  return null;
};

const safeDynamicAppIcon: Spec = {
  changeIcon: async (iconName: string) => {
    const mod = getNativeModule();
    if (mod && typeof mod.changeIcon === 'function') {
      return mod.changeIcon(iconName);
    }
    return false;
  },
  restoreDefaultIcon: async () => {
    const mod = getNativeModule();
    if (mod && typeof mod.restoreDefaultIcon === 'function') {
      return mod.restoreDefaultIcon();
    }
    return false;
  },
  getCurrentIcon: async () => {
    const mod = getNativeModule();
    if (mod && typeof mod.getCurrentIcon === 'function') {
      return mod.getCurrentIcon();
    }
    return 'Default';
  },
  showSplash: async (configStr: string) => {
    const mod = getNativeModule();
    if (mod && typeof mod.showSplash === 'function') {
      return mod.showSplash(configStr);
    }
  },
  hideSplash: async () => {
    const mod = getNativeModule();
    if (mod && typeof mod.hideSplash === 'function') {
      return mod.hideSplash();
    }
  },
};

export default safeDynamicAppIcon;
