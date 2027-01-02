import { forwardRef } from 'react'
import Image from './Image'
import StyleSheet from './StyleSheet'
import View from './View'

const ImageBackground = forwardRef(({ children, style, imageStyle, imageRef, importantForAccessibility, ...others }, ref) => {
  const { width, height } = StyleSheet.flatten(style)
  return (
    <View collapsable={false} style={style} ref={ref}>
      <Image {...others} style={[StyleSheet.absoluteFill, { width, height }, imageStyle]} ref={imageRef} />
      {children}
    </View>
  )
})
ImageBackground.displayName = 'ImageBackground'
export default ImageBackground
