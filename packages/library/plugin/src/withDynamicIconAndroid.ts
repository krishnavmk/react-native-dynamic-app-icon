import { ConfigPlugin, withAndroidManifest, withDangerousMod } from '@expo/config-plugins';
import * as fs from 'fs';
import * as path from 'path';

const META_ICON_NAME = 'com.dynamicappicon.ICON_NAME';

type ManifestIntentFilter = {
  action?: Array<{ $?: Record<string, string> }>;
  category?: Array<{ $?: Record<string, string> }>;
};

type ManifestMetaData = {
  $?: Record<string, string>;
};

type ManifestActivity = {
  $?: Record<string, string>;
  'intent-filter'?: ManifestIntentFilter[];
  'meta-data'?: ManifestMetaData[];
};

const hasAction = (intentFilter: ManifestIntentFilter, actionName: string) =>
  intentFilter.action?.some((entry) => entry.$?.['android:name'] === actionName) ?? false;

const hasCategory = (intentFilter: ManifestIntentFilter, categoryName: string) =>
  intentFilter.category?.some((entry) => entry.$?.['android:name'] === categoryName) ?? false;

function ensureDefaultMainIntentFilter(activity: ManifestActivity) {
  const intentFilters = activity['intent-filter'] ?? [];
  const hasMainDefaultFilter = intentFilters.some(
    (intentFilter) =>
      hasAction(intentFilter, 'android.intent.action.MAIN') &&
      hasCategory(intentFilter, 'android.intent.category.DEFAULT')
  );

  if (!hasMainDefaultFilter) {
    intentFilters.push({
      action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
    });
  }

  activity['intent-filter'] = intentFilters;
}

function removeLauncherCategoryFromMainActivity(activity: ManifestActivity) {
  const intentFilters = activity['intent-filter'] ?? [];

  activity['intent-filter'] = intentFilters
    .map((intentFilter) => {
      const isMainLauncherFilter =
        hasAction(intentFilter, 'android.intent.action.MAIN') &&
        hasCategory(intentFilter, 'android.intent.category.LAUNCHER');

      if (!isMainLauncherFilter) {
        return intentFilter;
      }

      const remainingCategories =
        intentFilter.category?.filter(
          (entry) => entry.$?.['android:name'] !== 'android.intent.category.LAUNCHER'
        ) ?? [];

      return {
        ...intentFilter,
        category: remainingCategories,
      };
    })
    .filter((intentFilter) => (intentFilter.category?.length ?? 0) > 0);
}

function isManagedAlias(alias: ManifestActivity, managedNames: Set<string>): boolean {
  const name = alias.$?.['android:name'] ?? '';
  if (managedNames.has(name)) {
    return true;
  }
  const metaData = alias['meta-data'] ?? [];
  return metaData.some((entry) => entry.$?.['android:name'] === META_ICON_NAME);
}

export const withDynamicIconAndroid: ConfigPlugin<{
  icons?: string[];
  mainActivity?: string;
}> = (config, props = {}) => {
  const rawIcons = Array.isArray(props?.icons) ? props.icons : [];
  const icons = Array.from(
    new Set(
      rawIcons
        .map((icon) => icon.trim())
        .filter((icon) => icon.length > 0 && icon.toLowerCase() !== 'default')
    )
  );

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const drawableDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
        'drawable'
      );
      if (!fs.existsSync(drawableDir)) {
        fs.mkdirSync(drawableDir, { recursive: true });
      }

      const assetsDir = path.join(projectRoot, 'assets');
      for (const icon of icons) {
        const pngPath = path.join(assetsDir, `${icon}.png`);
        const targetPath = path.join(drawableDir, `${icon}.png`);

        if (fs.existsSync(pngPath)) {
          fs.copyFileSync(pngPath, targetPath);
        } else {
          const jpgPath = path.join(assetsDir, `${icon}.jpg`);
          if (fs.existsSync(jpgPath)) {
            console.warn(
              `[withDynamicIconAndroid] Found "${icon}.jpg" in assets/, but Android drawable resources require PNG or WebP. Please convert "${icon}.jpg" to "${icon}.png".`
            );
          }
        }
      }
      return modConfig;
    },
  ]);

  return withAndroidManifest(config, async (modConfig) => {
    const mainApplication = modConfig.modResults.manifest.application?.[0];
    if (!mainApplication) {
      return modConfig;
    }

    const packageName =
      modConfig.modResults.manifest.$?.package || modConfig.android?.package;
    if (!packageName) {
      return modConfig;
    }

    const activities = (mainApplication.activity || []) as ManifestActivity[];
    const targetActivityName = props?.mainActivity || '.MainActivity';
    const mainActivity =
      activities.find(
        (act) =>
          act.$?.['android:name'] === targetActivityName ||
          act.$?.['android:name'] === `${packageName}.${targetActivityName.replace(/^\./, '')}`
      ) ||
      activities.find((act) =>
        act['intent-filter']?.some(
          (f) =>
            hasAction(f, 'android.intent.action.MAIN') &&
            hasCategory(f, 'android.intent.category.LAUNCHER')
        )
      );

    if (mainActivity) {
      removeLauncherCategoryFromMainActivity(mainActivity);
      ensureDefaultMainIntentFilter(mainActivity);
    }

    const resolvedTargetActivity = mainActivity?.$?.['android:name'] || targetActivityName;
    const defaultIconRef = mainApplication.$?.['android:icon'] || '@mipmap/ic_launcher';
    const defaultRoundIconRef =
      mainApplication.$?.['android:roundIcon'] || defaultIconRef;

    const defaultAlias: ManifestActivity = {
      $: {
        'android:name': `${packageName}.MainActivityDefault`,
        'android:enabled': 'true',
        'android:exported': 'true',
        'android:icon': defaultIconRef,
        'android:roundIcon': defaultRoundIconRef,
        'android:targetActivity': resolvedTargetActivity,
      },
      'meta-data': [
        {
          $: {
            'android:name': META_ICON_NAME,
            'android:value': 'Default',
          },
        },
      ],
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
        },
      ],
    };

    const aliases: ManifestActivity[] = icons.map((icon) => ({
      $: {
        'android:name': `${packageName}.MainActivity${icon}`,
        'android:enabled': 'false',
        'android:exported': 'true',
        'android:icon': `@drawable/${icon}`,
        'android:roundIcon': `@drawable/${icon}`,
        'android:targetActivity': resolvedTargetActivity,
      },
      'meta-data': [
        {
          $: {
            'android:name': META_ICON_NAME,
            'android:value': icon,
          },
        },
      ],
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
        },
      ],
    }));

    const managedNames = new Set<string>([
      `${packageName}.MainActivityDefault`,
      ...icons.map((icon) => `${packageName}.MainActivity${icon}`),
    ]);

    const existingAliases = ((mainApplication as Record<string, unknown>)['activity-alias'] ||
      []) as ManifestActivity[];
    const preservedAliases = existingAliases.filter(
      (alias) => !isManagedAlias(alias, managedNames)
    );

    (mainApplication as Record<string, unknown>)['activity-alias'] = [
      ...preservedAliases,
      defaultAlias,
      ...aliases,
    ];

    return modConfig;
  });
};
