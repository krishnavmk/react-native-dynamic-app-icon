import { ConfigPlugin, withPlugins } from '@expo/config-plugins';
import { withDynamicIconAndroid } from './withDynamicIconAndroid';
import { withDynamicIconIOS } from './withDynamicIconIOS';

export interface DynamicAppIconPluginProps {
  icons?: string[];
  mainActivity?: string;
}

export const withDynamicAppIcon: ConfigPlugin<DynamicAppIconPluginProps | void> = (
  config,
  props = {}
) => {
  const normalizedProps: DynamicAppIconPluginProps = props ?? {};
  return withPlugins(config, [
    [withDynamicIconAndroid, normalizedProps],
    [withDynamicIconIOS, normalizedProps],
  ]);
};

export const withDynamicBranding = withDynamicAppIcon;
export default withDynamicAppIcon;
