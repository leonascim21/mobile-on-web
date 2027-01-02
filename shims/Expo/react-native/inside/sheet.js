import 'real:react-native-web/dist/exports/StyleSheet'
import { isLayered } from '../../made-for'

const sheet = document.createElement('style')
document.head.prepend(sheet)
/** Adds rules that every style of the app goes before. Later ones go before earlier ones. Classes that are in a layer only go before what is in an earlier one. */
export const addRules = text => { sheet.textContent += isLayered ? `@layer phone{${text}}` : text }

/** A class as a part of a `style`. */
export const classed = (...names) => ({ $$css: true, ...Object.fromEntries(names.map(name => [name, name])) })
