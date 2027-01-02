import { expect, it } from 'vitest'
// @ts-expect-error It is plain JavaScript, for a demo.
import { isListed, pageWith, viewportOf, widthFor } from '../shims/Expo/modules/web-page.js'

it('leaves addresses for other apps to them', () => {
  const web = ['http://*', 'https://*']
  expect(isListed(web, 'https://example.com/a?b')).toBe(true)
  expect(isListed(web, 'mailto:me@example.com')).toBe(false)
  expect(isListed(['https://*.example.com'], 'https://docs.example.com/x')).toBe(true)
  expect(isListed(['https://*.example.com'], 'https://docsxexample.com/')).toBe(false)
  expect(isListed(['*'], 'tel:123')).toBe(true)
  expect(isListed([], 'about:blank')).toBe(true)
})
it('lays a page out as wide as its tag says', () => {
  expect(widthFor(viewportOf('<META content="width=device-width, initial-scale=1" name=viewport>'), 400)).toBe(400)
  expect(widthFor(viewportOf("<meta name='viewport' content='initial-scale=0.5'>"), 400)).toBe(800)
  expect(widthFor(viewportOf('<meta name="viewport" content="width=600">'), 400)).toBe(600)
  expect(widthFor(viewportOf('<!-- <meta name="viewport" content="width=600"> --><p>'), 400)).toBe(980)
})
it('keeps the type of a page first, and a script in one piece', () => {
  const page = pageWith({ html: '<!DOCTYPE html><p>Hi', base: 'https://a.b/"c', id: 3, before: 'x="</script>"', isStill: false })
  expect(page.startsWith('<!DOCTYPE html><script>')).toBe(true)
  expect(page.match(/<\/script>/g)).toHaveLength(2)
  expect(page).toContain('<base href="https://a.b/&quot;c">')
  expect(page.endsWith('<p>Hi')).toBe(true)
  expect(pageWith({ html: '<!-- a --> <!-- b -->\n<!doctype html><p>', id: 3 }).startsWith('<!-- a --> <!-- b -->\n<!doctype html><script>')).toBe(true)
})
it('reads many comments in a row at once', () => {
  const start = Date.now()
  expect(pageWith({ html: '<!-- a -->'.repeat(40) + '<p>', id: 3 }).startsWith('<script>')).toBe(true)
  expect(Date.now() - start).toBeLessThan(1000)
})
