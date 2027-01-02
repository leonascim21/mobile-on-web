import Appearance, { onScheme } from '../Appearance'

// Style sheets ask the browser whether it is dark. The app can have chosen something else.
const asked = new Map(), query = /\(prefers-color-scheme:\s*(dark|light)\)/g
function answer(rules, now) {
  for (const rule of rules) {
    const text = asked.get(rule) ?? rule.media?.mediaText
    if (text && text.search(query) >= 0) {
      asked.set(rule, text)
      rule.media.mediaText = text.replace(query, (all, one) => (one === now ? '(min-width: 0px)' : '(max-width: 0px)'))
    }
    if (rule.cssRules) answer(rule.cssRules, now)
  }
}
const update = () => { for (const sheet of document.styleSheets) answer(sheet.cssRules, Appearance.getColorScheme()) }
update()
onScheme(update)
