import { withDynamicIconAndroid } from '../../plugin/src/withDynamicIconAndroid';
import { withDynamicIconIOS } from '../../plugin/src/withDynamicIconIOS';

jest.mock('../../plugin/node_modules/@expo/config-plugins', () => {
  const actual = jest.requireActual('../../plugin/node_modules/@expo/config-plugins');
  return {
    ...actual,
    withAndroidManifest: jest.fn((config, action) => {
      return { ...config, __androidAction: action };
    }),
    withInfoPlist: jest.fn((config, action) => {
      return { ...config, __iosPlistAction: action };
    }),
    withDangerousMod: jest.fn((config) => config),
    withXcodeProject: jest.fn((config) => config),
  };
});

describe('Expo Config Plugin', () => {
  it('preserves unrelated activity-alias entries and @mipmap/ic_launcher default icon on Android', async () => {
    const baseConfig: any = {
      name: 'Example',
      slug: 'example',
      android: { package: 'com.example.app' },
    };

    const result: any = withDynamicIconAndroid(baseConfig, { icons: ['apple', 'orange'] });
    const manifestConfig: any = {
      ...result,
      modResults: {
        manifest: {
          $: { package: 'com.example.app' },
          application: [
            {
              $: {
                'android:icon': '@mipmap/ic_launcher',
                'android:roundIcon': '@mipmap/ic_launcher_round',
              },
              activity: [
                {
                  $: { 'android:name': '.MainActivity' },
                  'intent-filter': [
                    {
                      action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                      category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                    },
                  ],
                },
              ],
              'activity-alias': [
                {
                  $: { 'android:name': 'com.example.app.ShareAlias', 'android:targetActivity': '.MainActivity' },
                },
              ],
            },
          ],
        },
      },
    };

    const modified = await result.__androidAction(manifestConfig);
    const aliases = modified.modResults.manifest.application[0]['activity-alias'];

    expect(aliases.some((a: any) => a.$['android:name'] === 'com.example.app.ShareAlias')).toBe(true);
    const defaultAlias = aliases.find((a: any) => a.$['android:name'] === 'com.example.app.MainActivityDefault');
    expect(defaultAlias.$['android:icon']).toBe('@mipmap/ic_launcher');
    expect(defaultAlias['meta-data'][0].$['android:value']).toBe('Default');

    const orangeAlias = aliases.find((a: any) => a.$['android:name'] === 'com.example.app.MainActivityorange');
    expect(orangeAlias.$['android:enabled']).toBe('false');
    expect(orangeAlias['meta-data'][0].$['android:value']).toBe('orange');
  });

  it('handles missing props safely and populates CFBundleIcons~ipad on iOS', () => {
    const baseConfig: any = { name: 'Example', slug: 'example' };
    expect(() => withDynamicIconAndroid(baseConfig, {})).not.toThrow();

    const iosResult: any = withDynamicIconIOS(baseConfig, { icons: ['apple'] });
    const plistResult = iosResult.__iosPlistAction({
      ...iosResult,
      modResults: {
        CFBundleIcons: {
          CFBundleAlternateIcons: { existing: { CFBundleIconFiles: ['existing'] } },
        },
      },
    });

    expect(plistResult.modResults.CFBundleIcons.CFBundleAlternateIcons.existing).toBeDefined();
    expect(plistResult.modResults.CFBundleIcons.CFBundleAlternateIcons.apple).toBeDefined();
    expect(plistResult.modResults['CFBundleIcons~ipad'].CFBundleAlternateIcons.apple).toBeDefined();
  });
});
