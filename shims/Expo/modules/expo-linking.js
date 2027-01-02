import { useEffect, useState } from 'react'
import { Linking } from 'react-native'
import { first, schemes } from '../react-native/Linking'
import { make, parse, validate } from '../react-native/links'

let initial = first
export const addEventListener = (type, handler) => Linking.addEventListener(type, handler)
export const getInitialURL = async () => first
export const getLinkingURL = () => initial
export const clearInitialURL = () => { initial = null }
export const openURL = async url => Linking.openURL(url)
export const canOpenURL = async url => Linking.canOpenURL(url)
export const openSettings = () => Linking.openSettings()
export const sendIntent = async () => { throw new Error("The method or property Linking.sendIntent is not available on ios, are you sure you've linked all the native dependencies properly?") }

export const hasCustomScheme = () => true
export const collectManifestSchemes = () => schemes
export const hasConstantsManifest = () => true
export const resolveScheme = ({ scheme } = {}) => scheme || schemes[0]

export const createURL = (path, { scheme, ...options } = {}) => make(resolveScheme({ scheme }), path ?? '', options)
export const makeUrl = (path, queryParams, scheme) => createURL(path, { queryParams, scheme })
const parseURL = url => { validate(url); return parse(url) }
export { parseURL as parse }
export const parseInitialURLAsync = async () => first ? parse(first) : { scheme: null, hostname: null, path: null, queryParams: null }
export const unwrapDevLaunchURL = url => url

/** The address the app was opened with, and then each that it gets. */
export function useLinkingURL() {
  const [url, setURL] = useState(getLinkingURL)
  useEffect(() => { const subscription = addEventListener('url', event => setURL(event.url)); return () => subscription.remove() }, [])
  return url
}
export function useURL() {
  const [url, setURL] = useState(null)
  useEffect(() => {
    getInitialURL().then(setURL)
    const subscription = addEventListener('url', event => setURL(event.url))
    return () => subscription.remove()
  }, [])
  return url
}
