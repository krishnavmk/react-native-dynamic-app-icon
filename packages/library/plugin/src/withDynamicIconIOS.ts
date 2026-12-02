import {
  ConfigPlugin,
  withInfoPlist,
  withDangerousMod,
  withXcodeProject,
  IOSConfig,
} from '@expo/config-plugins';
import * as fs from 'fs';
import * as path from 'path';

export const withDynamicIconIOS: ConfigPlugin<{ icons?: string[] }> = (
  config,
  props = {}
) => {
  const rawIcons = Array.isArray(props?.icons) ? props.icons : [];
  const icons = Array.from(
    new Set(
      rawIcons
        .map((icon) => icon.trim())
        .filter((icon) => icon.length > 0 && icon.toLowerCase() !== 'default')
    )
  );

  // 1. Update Info.plist - merge alternate icons into CFBundleIcons & CFBundleIcons~ipad
  config = withInfoPlist(config, (modConfig) => {
    const newAlternateIcons: Record<string, unknown> = {};
    for (const icon of icons) {
      newAlternateIcons[icon] = {
        CFBundleIconFiles: [icon],
        UIPrerenderedIcon: false,
      };
    }

    const mergeBundleIcons = (existingKey: 'CFBundleIcons' | 'CFBundleIcons~ipad') => {
      const existing = (modConfig.modResults[existingKey] as Record<string, unknown>) || {};
      const primaryIcon = existing.CFBundlePrimaryIcon || {
        CFBundleIconFiles: ['AppIcon'],
        UIPrerenderedIcon: false,
      };
      const existingAlternates =
        (existing.CFBundleAlternateIcons as Record<string, unknown>) || {};

      modConfig.modResults[existingKey] = {
        ...existing,
        CFBundlePrimaryIcon: primaryIcon,
        CFBundleAlternateIcons: {
          ...existingAlternates,
          ...newAlternateIcons,
        },
      } as any;
    };

    mergeBundleIcons('CFBundleIcons');
    mergeBundleIcons('CFBundleIcons~ipad');

    return modConfig;
  });

  // 2. Copy image files to ios project directory
  config = withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      let iosRoot: string;
      try {
        iosRoot = IOSConfig.Paths.getSourceRoot(projectRoot);
      } catch {
        const projectName = modConfig.modRequest.projectName || modConfig.name || 'App';
        iosRoot = path.join(projectRoot, 'ios', projectName);
      }

      if (!fs.existsSync(iosRoot)) {
        fs.mkdirSync(iosRoot, { recursive: true });
      }

      const assetsDir = path.join(projectRoot, 'assets');
      for (const icon of icons) {
        const pngPath = path.join(assetsDir, `${icon}.png`);
        if (fs.existsSync(pngPath)) {
          fs.copyFileSync(pngPath, path.join(iosRoot, `${icon}.png`));
          fs.copyFileSync(pngPath, path.join(iosRoot, `${icon}@2x.png`));
          fs.copyFileSync(pngPath, path.join(iosRoot, `${icon}@3x.png`));
        }
      }
      return modConfig;
    },
  ]);

  // 3. Add to Xcode project so they are bundled (deduplicated for repeated prebuilds)
  config = withXcodeProject(config, (modConfig) => {
    const projectName =
      modConfig.modRequest.projectName ||
      IOSConfig.XcodeUtils.getProjectName(modConfig.modRequest.projectRoot) ||
      modConfig.name;
    const project = modConfig.modResults;
    const fileRefs = project.pbxFileReferenceSection() || {};
    const existingPaths = new Set(
      Object.values(fileRefs)
        .filter((ref): ref is { path?: string } => typeof ref === 'object' && ref !== null)
        .map((ref) => (ref.path ? ref.path.replace(/^"|"$/g, '') : ''))
    );

    for (const icon of icons) {
      for (const suffix of ['', '@2x', '@3x']) {
        const fileName = `${icon}${suffix}.png`;
        const iconPath = path.join(projectName, fileName);
        if (!existingPaths.has(iconPath) && !existingPaths.has(fileName)) {
          IOSConfig.XcodeUtils.addResourceFileToGroup({
            filepath: iconPath,
            groupName: projectName,
            project,
            isBuildFile: true,
          });
        }
      }
    }

    return modConfig;
  });

  return config;
};
