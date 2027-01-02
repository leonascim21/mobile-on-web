/** A phone follows no link by itself. The page would leave the app for it, so what a package for the web links to opens next to it. */
export function keepPage(event) {
  const link = event.target?.closest?.('a[href]')
  if (!link || event.defaultPrevented) return
  // A call or a mail has no page to show.
  if (link.origin === location.origin || !/^https?:$/.test(link.protocol)) event.preventDefault()
  else Object.assign(link, { target: '_blank', rel: 'noopener' })
}
