import type { ConfigContext, ExpoConfig } from 'expo/config'
const title: string = 'City Parks'

export default ({ config }: ConfigContext): ExpoConfig => ({ ...config, name: title, slug: 'parks', orientation: 'portrait', userInterfaceStyle: 'automatic', extra: { city: process.env.EXPO_PUBLIC_CITY ?? 'Recife' } })
