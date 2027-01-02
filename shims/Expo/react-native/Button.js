import { forwardRef } from 'react'
import { Text } from './index'
import TouchableOpacity from './TouchableOpacity'
import { isDisabled } from './press'

const Button = forwardRef(({ title, color, ...props }, ref) => {
  const disabled = isDisabled(props)
  return <TouchableOpacity accessibilityRole="button" {...props} disabled={disabled} ref={ref}>
    <Text style={[{ margin: 8, textAlign: 'center', fontSize: 18, color: color || '#007AFF' }, disabled && { color: '#cdcdcd' }]}>{title}</Text>
  </TouchableOpacity>
})
Button.displayName = 'Button'
export default Button
