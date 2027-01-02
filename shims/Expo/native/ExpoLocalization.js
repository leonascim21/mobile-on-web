import { native } from './base'

const currencies = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', IN: 'INR', BR: 'BRL', MX: 'MXN', CH: 'CHF', LI: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'EUR', TR: 'TRY', UA: 'UAH', RU: 'RUB', IL: 'ILS', KR: 'KRW', TW: 'TWD', HK: 'HKD', SG: 'SGD', TH: 'THB', ID: 'IDR', MY: 'MYR', PH: 'PHP', VN: 'VND', ZA: 'ZAR', EG: 'EGP', NG: 'NGN', KE: 'KES', AE: 'AED', SA: 'SAR', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', PK: 'PKR', BD: 'BDT', MA: 'MAD', IS: 'ISK', RS: 'RSD' }
const fahrenheit = ['US', 'BS', 'BZ', 'KY', 'PW', 'PR', 'GU', 'LR'], twelve = /^h1[12]$/
/** `?lang=de` in the page's address is the phone's language, then. */
const asked = new URLSearchParams(window.location.search).get('lang')
const languages = [...new Set([...asked ? [asked] : [], ...navigator.languages?.length ? navigator.languages : [navigator.language || 'en-US']])]

function locale(tag) {
  const { language, script, region } = new Intl.Locale(tag), country = region ?? new Intl.Locale(tag).maximize().region ?? 'US', full = [language, script, country].filter(Boolean).join('-')
  const parts = new Intl.NumberFormat(full, { useGrouping: 'always' }).formatToParts(1234567.5), part = type => parts.find(one => one.type === type)?.value ?? null
  const currency = currencies[country] ?? 'EUR', symbol = new Intl.NumberFormat(full, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(1).find(one => one.type === 'currency').value
  return {
    languageTag: full, languageCode: language, languageScriptCode: script ?? null, regionCode: country, languageRegionCode: country, currencyCode: currency, currencySymbol: symbol, languageCurrencyCode: currency, languageCurrencySymbol: symbol,
    decimalSeparator: part('decimal') ?? '.', digitGroupingSeparator: part('group') ?? ',', textDirection: /^(?:ar|he|fa|ur|yi|ps|sd|ckb|dv)$/.test(language) ? 'rtl' : 'ltr',
    measurementSystem: country === 'GB' ? 'uk' : ['US', 'LR', 'MM'].includes(country) ? 'us' : 'metric', temperatureUnit: fahrenheit.includes(country) ? 'fahrenheit' : 'celsius',
  }
}
const known = languages.flatMap(tag => { try { return [locale(tag)] } catch { return [] } }), all = known.length ? known : [locale('en-US')], [first] = all
function calendars() {
  const { calendar, timeZone, hourCycle } = new Intl.DateTimeFormat(first.languageTag, { hour: 'numeric' }).resolvedOptions(), sunday = ['US', 'CA', 'MX', 'BR', 'JP', 'IN', 'IL', 'ZA', 'KR', 'TW', 'HK', 'PH', 'TH', 'ID', 'CO', 'PE', 'AR', 'SA', 'AU']
  return [{ calendar: calendar === 'gregorian' ? 'gregory' : calendar, timeZone, uses24hourClock: !twelve.test(hourCycle), firstWeekday: sunday.includes(first.regionCode) ? 1 : ['EG', 'AE'].includes(first.regionCode) ? 7 : 2 }]
}
const older = {
  currency: first.currencyCode, decimalSeparator: first.decimalSeparator, digitGroupingSeparator: first.digitGroupingSeparator, isoCurrencyCodes: [...new Set([...Object.values(currencies), 'EUR'])].sort(), isMetric: first.measurementSystem === 'metric', isRTL: first.textDirection === 'rtl',
  locale: first.languageTag, locales: all.map(one => one.languageTag), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, region: first.regionCode,
}
export default native('ExpoLocalization', { ...older, getLocalizationAsync: async () => older, getLocales: () => all, getCalendars: calendars })
