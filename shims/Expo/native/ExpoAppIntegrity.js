import { native } from './base'

const made = length => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(length))))
export default native('ExpoAppIntegrity', { isSupported: true, generateKeyAsync: async () => made(32), attestKeyAsync: async () => made(900), generateAssertionAsync: async () => made(140) })
