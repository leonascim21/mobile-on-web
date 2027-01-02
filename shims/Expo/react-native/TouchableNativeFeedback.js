import { forwardRef } from 'react'
import TouchableWithoutFeedback from './TouchableWithoutFeedback'

// On iOS it is pressed like the others and shows nothing.
const TouchableNativeFeedback = forwardRef(({ background, useForeground, ...props }, ref) => <TouchableWithoutFeedback {...props} ref={ref} />)
TouchableNativeFeedback.displayName = 'TouchableNativeFeedback'
TouchableNativeFeedback.SelectableBackground = rippleRadius => ({ type: 'ThemeAttrAndroid', attribute: 'selectableItemBackground', rippleRadius })
TouchableNativeFeedback.SelectableBackgroundBorderless = rippleRadius => ({ type: 'ThemeAttrAndroid', attribute: 'selectableItemBackgroundBorderless', rippleRadius })
TouchableNativeFeedback.Ripple = (color, borderless, rippleRadius) => ({ type: 'RippleAndroid', color, borderless, rippleRadius })
TouchableNativeFeedback.canUseNativeForeground = () => false
export default TouchableNativeFeedback
