import { Image } from '../../react-native'
import { Icon as Symbol } from '../../symbols'
import { cssColor } from '../../kit/style'

const sized = source => (typeof source === 'object' && !Array.isArray(source) && source.width ? { width: source.width, height: source.height } : undefined)

/** An icon as react-native-screens takes them: an SF Symbol, a picture, or a picture of which only the shape counts. */
export function Icon({ icon, size = 17, weight, color, box }) {
  if (!icon) return null
  const name = icon.sfSymbolName ?? (icon.type === 'sfSymbol' || icon.type === 'xcasset' ? icon.name : undefined)
  if (name) return <Symbol name={name} size={size} weight={weight} scale="large" type={icon.renderingMode === 'original' ? 'multicolor' : undefined} color={cssColor(color) ?? 'currentColor'} />
  const source = icon.templateSource ?? icon.imageSource, isShape = !!icon.templateSource || icon.renderingMode === 'template', own = sized(source)
  if (!source) return null
  const fits = own && box && (own.width > box || own.height > box) ? box / Math.max(own.width, own.height) : 1
  return <Image source={source} resizeMode="contain" style={[own ? { width: own.width * fits, height: own.height * fits } : { maxWidth: box, maxHeight: box, width: box, height: box }, isShape && { tintColor: cssColor(color) }]} />
}
