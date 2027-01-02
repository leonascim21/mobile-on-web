// Draws the pictures of react-native-fast-image before version 10, which has a browser version, and of its copies.
import { forwardRef, memo } from 'react'
import { View } from 'react-native'
import Image from '../react-native/Image'

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }
const names = (...all) => Object.fromEntries(all.map(name => [name, name]))

const FastImage = memo(forwardRef(function FastImage({ source, defaultSource, tintColor, blurRadius, resizeMode = 'cover', onLoadStart, onProgress, onLoad, onError, onLoadEnd, style, children, fallback, transition, ...props }, ref) {
  return (
    <View {...props} ref={ref} style={[{ overflow: 'hidden' }, style]}>
      <Image source={Array.isArray(source) ? source[0] : source} defaultSource={defaultSource} resizeMode={resizeMode} blurRadius={blurRadius} style={[fill, { width: '100%', height: '100%' }, tintColor && { tintColor }]} onLoadStart={() => onLoadStart?.()} onLoadEnd={() => onLoadEnd?.()} onError={onError} onLoad={({ nativeEvent: { source: { width, height } } }) => {
        onProgress?.({ nativeEvent: { loaded: 1, total: 1 } })
        onLoad?.({ nativeEvent: { width, height } })
      }} />
      {children}
    </View>
  )
}))
Object.assign(FastImage, {
  resizeMode: names('contain', 'cover', 'stretch', 'center'), cacheControl: names('immutable', 'web', 'cacheOnly'), priority: names('low', 'normal', 'high'), transition: names('fade', 'none'),
  preload: sources => { for (const { uri } of sources) if (uri) Image.prefetch(uri).catch(() => {}) }, clearMemoryCache: async () => {}, clearDiskCache: async () => {},
})
export default FastImage
