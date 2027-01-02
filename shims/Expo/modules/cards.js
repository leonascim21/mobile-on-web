// What a field for a payment card knows about what is typed into it.
const brands = [['Visa', /^4/], ['AmericanExpress', /^3[47]/, [4, 6, 5], 4], ['MasterCard', /^(?:5[1-5]|2(?:22[1-9]|2[3-9]|[3-6]|7[01]|720))/], ['Discover', /^(?:6011|64[4-9]|65)/], ['DinersClub', /^(?:30[0-5]|36|38|39)/, [4, 6, 4]], ['JCB', /^35/], ['UnionPay', /^62/]]

/** The brand of a card by the digits so far, how its digits are grouped, and how long its code is. */
export function brandOf(digits) {
  const [brand, , groups = [4, 4, 4, 4], code = 3] = brands.find(([, looks]) => looks.test(digits)) ?? ['Unknown']
  return { brand, groups, code, length: groups.reduce((sum, one) => sum + one) }
}
export const digitsOf = text => text.replace(/\D/g, '')
export function writeNumber(text) {
  const { groups, length } = brandOf(digitsOf(text))
  let rest = digitsOf(text).slice(0, length)
  return groups.map(size => { const part = rest.slice(0, size); rest = rest.slice(size); return part }).filter(Boolean).join(' ')
}
/** `12/34`, where a first digit over 1 is a month already. */
export function writeDate(text) {
  let digits = digitsOf(text).slice(0, 4)
  if (/^[2-9]/.test(digits)) digits = `0${digits}`.slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}
const isRight = digits => [...digits].reverse().reduce((sum, one, index) => { const value = Number(one) * (index % 2 + 1); return sum + (value > 9 ? value - 9 : value) }, 0) % 10 === 0

/** What a card field tells the app about what is in it. */
export function readCard({ number, date, code, zip }, { needsZip, now = new Date() } = {}) {
  const digits = digitsOf(number), { brand, code: codeLength, length } = brandOf(digits), [month, year] = date.split('/').map(Number)
  const state = (isEmpty, isWhole, isValid) => (isEmpty || !isWhole ? 'Incomplete' : isValid ? 'Valid' : 'Invalid')
  const validNumber = state(!digits, digits.length === length, isRight(digits)), isWholeDate = date.length === 5
  const validExpiryDate = month > 12 || date === '00' ? 'Invalid' : state(!date, isWholeDate, month > 0 && (2000 + year) * 12 + month > now.getFullYear() * 12 + now.getMonth()), validCVC = state(!code, code.length === codeLength, true)
  return {
    brand, last4: digits.length === length ? digits.slice(-4) : null, expiryMonth: month || null, expiryYear: isWholeDate ? year : null, validNumber, validExpiryDate, validCVC,
    complete: [validNumber, validExpiryDate, validCVC].every(one => one === 'Valid') && (!needsZip || zip.length >= 5),
  }
}
