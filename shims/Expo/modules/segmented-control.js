import { forwardRef, useRef, useState } from 'react'
import { Image, View, useColorScheme } from 'react-native'
import { Segments } from '../kit/controls'
import { cssColor, look } from '../kit/style'

const textOf = style => style && { fontSize: style.fontSize, fontFamily: style.fontFamily, fontWeight: style.fontWeight, fontStyle: style.fontStyle, color: cssColor(style.color) }
/** UISegmentedControl. */
export default forwardRef(function SegmentedControl({ values = [], selectedIndex, onChange, onValueChange, enabled = true, momentary, tintColor, backgroundColor, appearance, fontStyle, activeFontStyle, tabStyle, sliderStyle, testIDS, style, ...props }, ref) {
  const own = useColorScheme(), [now, setNow] = useState(selectedIndex ?? -1), given = useRef(selectedIndex)
  if (given.current !== selectedIndex) { given.current = selectedIndex; setNow(selectedIndex ?? -1) }
  const choose = index => {
    setNow(momentary ? -1 : index)
    onChange?.({ nativeEvent: { value: values[index], selectedSegmentIndex: index, target: 0 } })
    onValueChange?.(values[index])
  }
  return (
    <View {...props} ref={ref} style={[{ height: 32 }, style]}>
      <div className={look(appearance ?? own)} style={{ height: '100%', display: 'grid' }}>
        <Segments index={now} disabled={!enabled} onChange={choose} style={{ height: '100%', ...(tintColor && { '--pill': cssColor(tintColor) }), ...(backgroundColor && { '--segments': cssColor(backgroundColor) }) }}
          items={values.map((value, index) => (typeof value === 'object' || (typeof value === 'number' && Image.resolveAssetSource?.(value)) ? <Image source={value} style={{ width: 20, height: 20 }} resizeMode="contain" /> : <span style={{ ...textOf(fontStyle), ...(index === now && textOf(activeFontStyle)) }}>{String(value)}</span>))} />
      </div>
    </View>
  )
})
