/** @type {import('@bacons/apple-targets/config').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'SportHubWidget',
  displayName: 'Sport Hub',
  deploymentTarget: '16.2',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
  entitlements: {
    'com.apple.security.application-groups': ['group.com.camelbaggy.sporthub'],
  },
  colors: {
    $accent: '#22C55E',
    $widgetBackground: '#0B1120',
  },
  ...(config?.ios?.bundleIdentifier
    ? { bundleIdentifier: `${config.ios.bundleIdentifier}.widget` }
    : {}),
});
