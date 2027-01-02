// react-native-url-polyfill. A browser has real addresses, also for files that were made in the page, and what this would put in their place doesn't.
const { URL, URLSearchParams } = window
export { URL, URLSearchParams }
export const setupURLPolyfill = () => {}
