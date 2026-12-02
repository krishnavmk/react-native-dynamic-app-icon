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
exports.withDynamicIconIOS = void 0;
const config_plugins_1 = require("@expo/config-plugins");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const withDynamicIconIOS = (config, props = {}) => {
    const rawIcons = Array.isArray(props?.icons) ? props.icons : [];
    const icons = Array.from(new Set(rawIcons
        .map((icon) => icon.trim())
        .filter((icon) => icon.length > 0 && icon.toLowerCase() !== 'default')));
    // 1. Update Info.plist - merge alternate icons into CFBundleIcons & CFBundleIcons~ipad
    config = (0, config_plugins_1.withInfoPlist)(config, (modConfig) => {
        const newAlternateIcons = {};
        for (const icon of icons) {
            newAlternateIcons[icon] = {
                CFBundleIconFiles: [icon],
                UIPrerenderedIcon: false,
            };
        }
        const mergeBundleIcons = (existingKey) => {
            const existing = modConfig.modResults[existingKey] || {};
            const primaryIcon = existing.CFBundlePrimaryIcon || {
                CFBundleIconFiles: ['AppIcon'],
                UIPrerenderedIcon: false,
            };
            const existingAlternates = existing.CFBundleAlternateIcons || {};
            modConfig.modResults[existingKey] = {
                ...existing,
                CFBundlePrimaryIcon: primaryIcon,
                CFBundleAlternateIcons: {
                    ...existingAlternates,
                    ...newAlternateIcons,
                },
            };
        };
        mergeBundleIcons('CFBundleIcons');
        mergeBundleIcons('CFBundleIcons~ipad');
        return modConfig;
    });
    // 2. Copy image files to ios project directory
    config = (0, config_plugins_1.withDangerousMod)(config, [
        'ios',
        async (modConfig) => {
            const projectRoot = modConfig.modRequest.projectRoot;
            let iosRoot;
            try {
                iosRoot = config_plugins_1.IOSConfig.Paths.getSourceRoot(projectRoot);
            }
            catch {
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
    config = (0, config_plugins_1.withXcodeProject)(config, (modConfig) => {
        const projectName = modConfig.modRequest.projectName ||
            config_plugins_1.IOSConfig.XcodeUtils.getProjectName(modConfig.modRequest.projectRoot) ||
            modConfig.name;
        const project = modConfig.modResults;
        const fileRefs = project.pbxFileReferenceSection() || {};
        const existingPaths = new Set(Object.values(fileRefs)
            .filter((ref) => typeof ref === 'object' && ref !== null)
            .map((ref) => (ref.path ? ref.path.replace(/^"|"$/g, '') : '')));
        for (const icon of icons) {
            for (const suffix of ['', '@2x', '@3x']) {
                const fileName = `${icon}${suffix}.png`;
                const iconPath = path.join(projectName, fileName);
                if (!existingPaths.has(iconPath) && !existingPaths.has(fileName)) {
                    config_plugins_1.IOSConfig.XcodeUtils.addResourceFileToGroup({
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
exports.withDynamicIconIOS = withDynamicIconIOS;
