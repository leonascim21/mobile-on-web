/** Where a picture or a font is in the demo. For a package that is the way from the build's folder to the project, with the names of its folders, and many hosts leave out a folder called `node_modules`. */
const placed = location => {
  const from = location.search(/(?:\.\.|\bnode_modules)\//), name = 'node_modules/', at = location.lastIndexOf(name)
  return from < 0 ? location : `${location.slice(0, from)}packages/${location.slice(at < 0 ? location.lastIndexOf('/') + 1 : at + name.length)}`
}

module.exports = asset => {
  const { scales, files } = asset
  // These have a meaning in an address.
  const name = asset.name.replace(/[#?%]/g, '_'), own = { ...asset, name, httpServerLocation: placed(asset.httpServerLocation).replace(/[#%]/g, '_') }
  if (scales.length === 1 && scales[0] === 1) return own
  // A picture that comes in several sizes, such as name@2x.png: an iPhone takes the one for its screen, and only that is in the demo.
  const large = scales.findIndex(scale => scale >= 3), at = large < 0 ? scales.length - 1 : large
  return { ...own, name: scales[at] === 1 ? name : `${name}@${scales[at]}x`, scales: [1], files: [files[at]] }
}
