// Before version 15.6 what reads the text of an SVG is only there for phones, where it makes other elements than in a browser.
import * as real from 'real:react-native-svg'
import * as xml from 'real:react-native-svg/lib/module/xml'
import { cloneElement, Component, useEffect, useMemo, useState } from 'react'
import { Image as Picture } from 'react-native'
export * from 'real:react-native-svg'
export * from 'real:react-native-svg/lib/module/deprecated'
export { default } from 'real:react-native-svg'

const { parse, err = console.error } = xml
for (const tag of Object.keys(xml.tags)) xml.tags[tag] = real[tag === 'svg' ? 'default' : tag[0].toUpperCase() + tag.slice(1)] ?? xml.tags[tag]

export { parse, err }
export const { camelCase } = xml
// Nor do the older ones tell a shape that it was pressed.
const shape = Object.getPrototypeOf(real.Rect).prototype, { render } = shape
shape.render = function () {
  const element = render.call(this), { onPress } = this.props
  return onPress && !element.props.onClick ? cloneElement(element, { onClick: onPress }) : element
}
// They give the browser what an app's picture is called in its code.
export class Image extends real.Image {
  prepareProps({ xlinkHref, href = xlinkHref, ...props }) { return { ...props, href: typeof href === 'string' ? href : Picture.resolveAssetSource(href)?.uri } }
}
/** Of a file in the app or on a server. */
export const fetchText = async uri => {
  const response = await fetch(uri)
  if (!response.ok) throw new Error(`Fetching ${uri} failed with status ${response.status}`)
  return response.text()
}
export const SvgAst = ({ ast, override }) => ast && <real.Svg {...ast.props} {...override}>{ast.children}</real.Svg>
export function SvgXml({ xml, override, onError = err, fallback = null, ...props }) {
  const [ast, error] = useMemo(() => { try { return [xml ? parse(xml) : null] } catch (error) { return [null, error] } }, [xml])
  useEffect(() => { if (error) onError(error) }, [error])
  return error ? fallback : <SvgAst ast={ast} override={override ?? props} />
}
export function SvgUri({ uri, onError = err, onLoad, ...props }) {
  const [found, setFound] = useState({})
  useEffect(() => {
    let isGone = false
    setFound({})
    if (uri) fetchText(uri).then(xml => { if (!isGone) { setFound({ xml }); onLoad?.() } }, error => { if (!isGone) { setFound({ error }); onError(error) } })
    return () => { isGone = true }
  }, [uri])
  return found.error ? props.fallback ?? null : <SvgXml {...props} xml={found.xml} />
}
// Classes, so that Animated can change them.
export class SvgFromXml extends Component { render() { return <SvgXml {...this.props} /> } }
export class SvgFromUri extends Component { render() { return <SvgUri {...this.props} /> } }
