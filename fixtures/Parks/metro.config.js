const { getDefaultConfig } = require('expo/metro-config')
const config = getDefaultConfig(__dirname)
config.resolver.assetExts.push('tree')
const before = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, name, platform) => name === 'virtual-greeting' ? { type: 'sourceFile', filePath: require.resolve('./src/greeting.ts') } : (before ?? context.resolveRequest)(context, name, platform)
module.exports = config
