import NativeDynamicAppIcon from './NativeDynamicAppIcon';

export class IconManager {
  static async changeIcon(iconName: string): Promise<boolean> {
    return NativeDynamicAppIcon.changeIcon(iconName);
  }

  static async restoreDefaultIcon(): Promise<boolean> {
    return NativeDynamicAppIcon.restoreDefaultIcon();
  }

  static async getCurrentIcon(): Promise<string> {
    return NativeDynamicAppIcon.getCurrentIcon();
  }
}
