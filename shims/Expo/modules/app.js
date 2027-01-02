import { config } from '../about'

/** What an app can ask about itself. */
export const app = { name: config.name ?? config.slug, version: config.ios.version ?? config.version ?? '1.0.0', build: config.ios.buildNumber ?? '1', id: config.ios.bundleIdentifier ?? `com.example.${config.slug ?? 'app'}` }
