import { Children, forwardRef, useImperativeHandle } from 'react'
import { View, useColorScheme } from 'react-native'
import { cssColor, look } from '../kit/style'
import { Wheel, Wheels } from '../kit/wheel'

/** UIPickerView with one wheel. */
function PickerIOS({ children, selectedValue, selectionColor, themeVariant, testID, itemStyle, numberOfLines, onChange, onValueChange, style, enabled, accessibilityLabel }, ref) {
  const own = useColorScheme(), items = Children.toArray(children).map(one => one.props), { height = 216, backgroundColor, color, ...text } = Object.assign({}, ...[itemStyle].flat(9).filter(Boolean))
  useImperativeHandle(ref, () => ({ focus() {}, blur() {} }))
  const choose = index => {
    onChange?.({ nativeEvent: { newValue: items[index].value, newIndex: index } })
    onValueChange?.(items[index].value, index)
  }
  return (
    <View style={style} testID={testID}>
      <div className={look(themeVariant || own)}>
        <Wheels height={height} band={cssColor(selectionColor)} style={{ backgroundColor: cssColor(backgroundColor) }}>
          <Wheel label={accessibilityLabel} align={text.textAlign} disabled={enabled === false} index={Math.max(items.findIndex(one => one.value === selectedValue), 0)} onChange={choose} itemStyle={{ fontSize: 21, color: cssColor(color), fontFamily: text.fontFamily, fontWeight: text.fontWeight, fontStyle: text.fontStyle, ...(text.fontSize && { fontSize: text.fontSize }) }}
            items={items.map(one => (one.color ? <span style={{ color: cssColor(one.color) }}>{one.label}</span> : String(one.label ?? '')))} />
        </Wheels>
      </div>
    </View>
  )
}
const Item = () => null
const Wheeled = Object.assign(forwardRef(PickerIOS), { Item })
export const Picker = Object.assign(forwardRef((props, ref) => <Wheeled {...props} ref={ref} />), { Item, MODE_DIALOG: 'dialog', MODE_DROPDOWN: 'dropdown' })
export { Wheeled as PickerIOS }
