// The fonts of iOS by the names apps use for them, each with what comes closest in a browser that doesn't have it.
export const system = '-apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif'
// Without quotes, because src/expo/build.ts looks for apps that name this font, and this here isn't one.
const rounded = `ui-rounded, SF Pro Rounded, Demo Rounded, ${system}`
const mono = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace'
const serif = 'ui-serif, "New York", Georgia, "Times New Roman", "Liberation Serif", serif'
const courier = '"Courier New", Courier, "Liberation Mono", monospace'
const grotesk = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif'
const geometric = '"Avenir Next", Avenir, "Century Gothic", Montserrat, "Nunito Sans", "Segoe UI", sans-serif'
const old = '"Times New Roman", Times, "Liberation Serif", serif'

/** By name, without spaces and in lower case. */
const families = {
  system, 'system-ui': system, systemfont: system, '-apple-system': system, blinkmacsystemfont: system, '.sfui': system, '.sfuitext': system, '.sfuidisplay': system, '.applesystemuifont': system, '.sfns': system,
  'ui-sans-serif': system, sfpro: system, sfprotext: system, sfprodisplay: system, sanfrancisco: system, 'sans-serif': system, normal: system,
  'ui-rounded': rounded, sfprorounded: rounded, '.sfuirounded': rounded, '.applesystemuifontrounded': rounded,
  'ui-monospace': mono, sfmono: mono, '.sfuimono': mono, menlo: `Menlo, ${mono}`, monospace: mono,
  'ui-serif': serif, newyork: serif, '.newyork': serif, serif,
  courier: `Courier, ${courier}`, couriernew: courier, americantypewriter: '"American Typewriter", "Courier New", "Liberation Serif", serif',
  helvetica: `Helvetica, ${grotesk}`, helveticaneue: grotesk, arial: 'Arial, "Liberation Sans", sans-serif', arialhebrew: 'Arial, sans-serif', arialroundedmtbold: `"Arial Rounded MT Bold", ${rounded}`,
  avenir: `Avenir, ${geometric}`, avenirnext: geometric, avenirnextcondensed: '"Avenir Next Condensed", "Arial Narrow", sans-serif-condensed, sans-serif',
  futura: 'Futura, "Century Gothic", "Trebuchet MS", sans-serif', gillsans: '"Gill Sans", "Gill Sans MT", Calibri, sans-serif', optima: 'Optima, Candara, "Segoe UI", sans-serif',
  verdana: 'Verdana, "DejaVu Sans", sans-serif', trebuchetms: '"Trebuchet MS", "DejaVu Sans", sans-serif', kailasa: system, thonburi: system, pingfangsc: `"PingFang SC", ${system}`, pingfangtc: `"PingFang TC", ${system}`, pingfanghk: `"PingFang HK", ${system}`,
  georgia: 'Georgia, Gelasio, "DejaVu Serif", serif', times: old, timesnewroman: old, timesnewromanps: old, palatino: 'Palatino, "Palatino Linotype", "Book Antiqua", serif', baskerville: 'Baskerville, "Baskerville Old Face", Garamond, serif',
  hoeflertext: '"Hoefler Text", Garamond, serif', cochin: 'Cochin, Garamond, serif', didot: 'Didot, "Bodoni MT", "Playfair Display", serif', bodoniseventytwo: '"Bodoni 72", "Bodoni MT", Didot, serif', charter: 'Charter, Georgia, serif', rockwell: 'Rockwell, "Rockwell Nova", serif', copperplate: 'Copperplate, "Copperplate Gothic Light", serif',
  markerfelt: '"Marker Felt", "Comic Sans MS", cursive', noteworthy: 'Noteworthy, "Comic Sans MS", cursive', chalkboardse: '"Chalkboard SE", "Comic Sans MS", cursive', chalkduster: 'Chalkduster, "Comic Sans MS", cursive', bradleyhand: '"Bradley Hand", "Segoe Print", cursive',
  snellroundhand: '"Snell Roundhand", "Segoe Script", cursive', zapfino: 'Zapfino, "Segoe Script", cursive', savoyelet: '"Savoye LET", "Segoe Script", cursive', partylet: '"Party LET", cursive', papyrus: 'Papyrus, fantasy', impact: 'Impact, sans-serif',
}

const weights = { ultralight: 100, thin: 200, light: 300, book: 400, roman: 400, regular: 400, medium: 500, demibold: 600, semibold: 600, condensedbold: 700, bold: 700, condensedblack: 900, heavy: 800, extrabold: 800, black: 900 }

const known = new Map()
/**
 * What a `fontFamily` of iOS is in CSS. `isSystem` is Apple's own, which has every weight and lines of its own height.
 * The name can have a weight in it, such as `AvenirNext-DemiBoldItalic`. An app's own font stays what it is: iOS makes no
 * bold or slanted letters up where such a font has none.
 */
export function fontFor(name) {
  if (!known.has(name)) known.set(name, find(name))
  return known.get(name)
}
function find(name) {
  const plain = name.replace(/^["']|["']$/g, ''), key = plain.replace(/\s/g, '').toLowerCase()
  if (families[key]) return { family: families[key], isSystem: [system, rounded].includes(families[key]), isKnown: true }
  const [, family, rest] = /^(\.?[^-]+)-(.+)$/.exec(key) ?? []
  if (family && families[family]) {
    const style = /^(.*?)(?:mt|ps|psmt)?(italic|oblique)?(?:mt)?$/.exec(rest), weight = weights[style[1]]
    if (weight || !style[1] || style[1] === 'italic') return { family: families[family], isSystem: [system, rounded].includes(families[family]), isKnown: true, ...weight && { weight: String(weight) }, ...style[2] && { style: 'italic' } }
  }
  // A list is from code for browsers. Without the font, iOS takes its own.
  return { family: plain.includes(',') || /^var\(/.test(plain) ? `${name}, ${system}` : `"${plain}", ${system}`, isSystem: false, isKnown: false }
}

/** React Native also takes the names of Apple's weights. */
export const weightFor = weight => (typeof weight === 'string' ? String(weights[weight.toLowerCase()] ?? weight) : weight)
