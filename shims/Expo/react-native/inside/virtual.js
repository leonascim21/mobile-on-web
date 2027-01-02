// React Native's newest lists, which are still called `unstable_`. All rows are there, and the browser leaves out the work for those that nobody sees.
import { Fragment } from 'react'
import View from '../View'
import { addRules, classed } from './sheet'

addRules('.rn-far { content-visibility: auto; contain-intrinsic-size: auto 100px }')
const far = classed('rn-far')

export const unstable_VirtualView = ({ hiddenStyle, onModeChange, removeClippedSubviews, style, ...others }) => <View {...others} style={[far, style]} />
const modes = { Visible: 0, Prerender: 1, Hidden: 2 }, names = Object.keys(modes)
export const VirtualViewMode = Object.defineProperties({ ...modes }, Object.fromEntries(Object.entries({ cast: one => (one in names ? one : undefined), isValid: one => one in names, members: () => Object.values(modes), getName: one => names[one] }).map(([name, value]) => [name, { value }])))
export class unstable_VirtualArray {
  constructor(input) {
    const all = [...input]
    this.size = all.length
    this.at = index => { if (index < 0 || index >= all.length) throw new RangeError(`Cannot get index ${index} from a collection of size ${all.length}`); return all[index] }
  }
}
const keyOf = item => { if (typeof item.key !== 'string') throw new TypeError(`Expected 'id' of item to be a string, got: ${typeof item.key}`); return item.key }
export const unstable_createVirtualCollectionView = Layout => ({ children, items, itemToKey = keyOf, removeClippedSubviews, testID, ...more }) => (
  <Layout {...more} spacer={null}>
    {Array.from({ length: items.size }, (_, index) => { const item = items.at(index), key = itemToKey(item); return <unstable_VirtualView key={key} nativeID={key}>{children(item, key)}</unstable_VirtualView> })}
  </Layout>
)
const Plain = ({ children, spacer }) => <Fragment>{children}{spacer}</Fragment>
export const unstable_VirtualColumn = unstable_createVirtualCollectionView(Plain), unstable_VirtualRow = unstable_createVirtualCollectionView(Plain)
export const unstable_DEFAULT_INITIAL_NUM_TO_RENDER = 7
export const unstable_VirtualColumnGenerator = { initial: { itemCount: 7, spacerStyle: () => ({}) }, next: () => ({ itemCount: 0, spacerStyle: () => ({}) }) }
