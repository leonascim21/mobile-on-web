// The web version of Nitro Fetch is the browser's own fetch. It complains about what only helps on a phone, such as fetching ahead
// of time, which a demo can do without.
export * from 'real:react-native-nitro-fetch'
export const prefetch = async () => {}
export const prefetchOnAppStart = async () => {}
export const removeFromAutoPrefetch = async () => {}
export const removeAllFromAutoprefetch = async () => {}
