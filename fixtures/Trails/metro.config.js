const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

module.exports = mergeConfig(getDefaultConfig(__dirname), {
  // So that the test sees that the app's own settings count.
  resolver: { resolveRequest: (context, name, platform) => context.resolveRequest(context, name === 'greeting' ? `${__dirname}/src/greeting` : name, platform) },
})
