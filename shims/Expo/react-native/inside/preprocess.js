// Every style goes through here in react-native-web, before it gets to the page.
import real from 'real:react-native-web/dist/exports/StyleSheet/preprocess'
import { turned } from './direction'
import { forBrowser, shadowOf } from './style'

export * from 'real:react-native-web/dist/exports/StyleSheet/preprocess'
export const createBoxShadowValue = shadowOf
// With `$$css` it is the names of classes.
export const preprocess = (style, options) => (style?.$$css ? style : real(forBrowser(turned(style)), options))
export default preprocess
