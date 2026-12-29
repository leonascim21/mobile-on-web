// Text looks like an iPhone's where Apple's fonts can't be used: with fonts of our own that are close to them, made by
// scripts/fonts.py. The names are the ones the browser frameworks ask for, after Apple's.

const fonts = {
  text: { name: 'Demo Sans', apple: '-apple-system, BlinkMacSystemFont', files: { 'inter.woff2': '100 900' } },
  rounded: {
    name: 'Demo Rounded', apple: 'ui-rounded, "SF Pro Rounded"',
    files: { 'open-runde-400.woff2': '400', 'open-runde-500.woff2': '500', 'open-runde-600.woff2': '600', 'open-runde-700.woff2': '700' },
  },
}

/** Whether the browser has any of these fonts. If not, the text is as wide as in the font after them. */
export function hasFont(context, names) {
  const width = font => { context.font = `72px ${font}`; return context.measureText('Swimming in lilies').width }
  return width(`${names}, monospace`) !== width('monospace')
}

/**
 * Starts to load what the browser lacks. Apps measure their text when they start, so wait for what this gives back before that.
 * A font that hasn't come by then isn't used at all: text that changes its width later no longer fits.
 */
export function loadFonts(rounded, folder, version, context = document.createElement('canvas').getContext('2d')) {
  const needed = [fonts.text, ...rounded ? [fonts.rounded] : []].filter(({ apple }) => !hasFont(context, apple))
  const faces = needed.flatMap(({ name, files }) => Object.entries(files).map(([file, weight]) => {
    const face = new FontFace(name, `url("${folder}${file}?v=${version}")`, { weight })
    return face.load().catch(() => console.warn(`[demo] The font ${file} didn’t load`))
  }))
  return async (patience = 3000) => {
    const late = new Promise(done => setTimeout(done, patience))
    for (const face of await Promise.all(faces.map(face => Promise.race([face, late])))) if (face) document.fonts.add(face)
  }
}
