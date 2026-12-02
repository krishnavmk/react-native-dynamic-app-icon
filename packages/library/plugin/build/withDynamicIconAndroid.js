"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.withDynamicIconAndroid = void 0;
const config_plugins_1 = require("@expo/config-plugins");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const META_ICON_NAME = 'com.dynamicappicon.ICON_NAME';
const hasAction = (intentFilter, actionName) => intentFilter.action?.some((entry) => entry.$?.['android:name'] === actionName) ?? false;
const hasCategory = (intentFilter, categoryName) => intentFilter.category?.some((entry) => entry.$?.['android:name'] === categoryName) ?? false;
function ensureDefaultMainIntentFilter(activity) {
    const intentFilters = activity['intent-filter'] ?? [];
    const hasMainDefaultFilter = intentFilters.some((intentFilter) => hasAction(intentFilter, 'android.intent.action.MAIN') &&
        hasCategory(intentFilter, 'android.intent.category.DEFAULT'));
    if (!hasMainDefaultFilter) {
        intentFilters.push({
            action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
            category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        });
    }
    activity['intent-filter'] = intentFilters;
}
function removeLauncherCategoryFromMainActivity(activity) {
    const intentFilters = activity['intent-filter'] ?? [];
    activity['intent-filter'] = intentFilters
        .map((intentFilter) => {
        const isMainLauncherFilter = hasAction(intentFilter, 'android.intent.action.MAIN') &&
            hasCategory(intentFilter, 'android.intent.category.LAUNCHER');
        if (!isMainLauncherFilter) {
            return intentFilter;
        }
        const remainingCategories = intentFilter.category?.filter((entry) => entry.$?.['android:name'] !== 'android.intent.category.LAUNCHER') ?? [];
        return {
            ...intentFilter,
            category: remainingCategories,
        };
    })
        .filter((intentFilter) => (intentFilter.category?.length ?? 0) > 0);
}
function isManagedAlias(alias, managedNames) {
    const name = alias.$?.['android:name'] ?? '';
    if (managedNames.has(name)) {
        return true;
    }
    const metaData = alias['meta-data'] ?? [];
    return metaData.some((entry) => entry.$?.['android:name'] === META_ICON_NAME);
}
const withDynamicIconAndroid = (config, props = {}) => {
    const rawIcons = Array.isArray(props?.icons) ? props.icons : [];
    const icons = Array.from(new Set(rawIcons
        .map((icon) => icon.trim())
        .filter((icon) => icon.length > 0 && icon.toLowerCase() !== 'default')));
    config = (0, config_plugins_1.withDangerousMod)(config, [
        'android',
        async (modConfig) => {
            const projectRoot = modConfig.modRequest.projectRoot;
            const drawableDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', 'drawable');
            if (!fs.existsSync(drawableDir)) {
                fs.mkdirSync(drawableDir, { recursive: true });
            }
            const assetsDir = path.join(projectRoot, 'assets');
            for (const icon of icons) {
                const pngPath = path.join(assetsDir, `${icon}.png`);
                const targetPath = path.join(drawableDir, `${icon}.png`);
                if (fs.existsSync(pngPath)) {
                    fs.copyFileSync(pngPath, targetPath);
                }
                else {
                    const jpgPath = path.join(assetsDir, `${icon}.jpg`);
                    if (fs.existsSync(jpgPath)) {
                        console.warn(`[withDynamicIconAndroid] Found "${icon}.jpg" in assets/, but Android drawable resources require PNG or WebP. Please convert "${icon}.jpg" to "${icon}.png".`);
                    }
                }
            }
            return modConfig;
        },
    ]);
    return (0, config_plugins_1.withAndroidManifest)(config, async (modConfig) => {
        const mainApplication = modConfig.modResults.manifest.application?.[0];
        if (!mainApplication) {
            return modConfig;
        }
        const packageName = modConfig.modResults.manifest.$?.package || modConfig.android?.package;
        if (!packageName) {
            return modConfig;
        }
        const activities = (mainApplication.activity || []);
        const targetActivityName = props?.mainActivity || '.MainActivity';
        const mainActivity = activities.find((act) => act.$?.['android:name'] === targetActivityName ||
            act.$?.['android:name'] === `${packageName}.${targetActivityName.replace(/^\./, '')}`) ||
            activities.find((act) => act['intent-filter']?.some((f) => hasAction(f, 'android.intent.action.MAIN') &&
                hasCategory(f, 'android.intent.category.LAUNCHER')));
        if (mainActivity) {
            removeLauncherCategoryFromMainActivity(mainActivity);
            ensureDefaultMainIntentFilter(mainActivity);
        }
        const resolvedTargetActivity = mainActivity?.$?.['android:name'] || targetActivityName;
        const defaultIconRef = mainApplication.$?.['android:icon'] || '@mipmap/ic_launcher';
        const defaultRoundIconRef = mainApplication.$?.['android:roundIcon'] || defaultIconRef;
        const defaultAlias = {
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
        const aliases = icons.map((icon) => ({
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
        const managedNames = new Set([
            `${packageName}.MainActivityDefault`,
            ...icons.map((icon) => `${packageName}.MainActivity${icon}`),
        ]);
        const existingAliases = (mainApplication['activity-alias'] ||
            []);
        const preservedAliases = existingAliases.filter((alias) => !isManagedAlias(alias, managedNames));
        mainApplication['activity-alias'] = [
            ...preservedAliases,
            defaultAlias,
            ...aliases,
        ];
        return modConfig;
    });
};
exports.withDynamicIconAndroid = withDynamicIconAndroid;
