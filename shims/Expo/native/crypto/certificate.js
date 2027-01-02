// Certificates (X.509), read and checked.
import { fromBase64, hex, textOf, view } from './bytes'
import { hash } from './hash'
import { certified, nameFrom, parse, pem, readKey, toJwk } from './keys'
import { isWhole, verify, verifyWhole } from './sign'

const titles = { '2.5.4.3': 'CN', '2.5.4.4': 'SN', '2.5.4.5': 'serialNumber', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.9': 'street', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.12': 'title', '2.5.4.42': 'GN', '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC', '0.9.2342.19200300.100.1.1': 'UID' }
const signatures = {
  '1.2.840.113549.1.1.4': ['md5WithRSAEncryption', 'md5'], '1.2.840.113549.1.1.5': ['sha1WithRSAEncryption', 'sha1'], '1.2.840.113549.1.1.14': ['sha224WithRSAEncryption', 'sha224'], '1.2.840.113549.1.1.11': ['sha256WithRSAEncryption', 'sha256'], '1.2.840.113549.1.1.12': ['sha384WithRSAEncryption', 'sha384'], '1.2.840.113549.1.1.13': ['sha512WithRSAEncryption', 'sha512'],
  '1.2.840.10045.4.1': ['ecdsa-with-SHA1', 'sha1'], '1.2.840.10045.4.3.1': ['ecdsa-with-SHA224', 'sha224'], '1.2.840.10045.4.3.2': ['ecdsa-with-SHA256', 'sha256'], '1.2.840.10045.4.3.3': ['ecdsa-with-SHA384', 'sha384'], '1.2.840.10045.4.3.4': ['ecdsa-with-SHA512', 'sha512'], '1.3.101.112': ['ED25519'], '1.3.101.113': ['ED448'],
}
const written = ({ tag, value }) => (tag === 30 ? new TextDecoder('utf-16be').decode(value) : textOf(value))
const namesIn = ({ parts }) => parts.flatMap(set => set.parts.map(({ parts: [id, text] }) => [titles[nameFrom(id)] ?? nameFrom(id), written(text)]))
const inLines = names => names.map(([name, text]) => `${name}=${text}`).join('\n')
function dateIn({ tag, value }) {
  const text = textOf(value), [year, month, day, hour, minute, second] = (tag === 23 ? `${text.slice(0, 2) < '50' ? 20 : 19}${text}` : text).match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/).slice(1)
  return Date.UTC(year, month - 1, day, hour, minute, second)
}
const asOpenSsl = time => { const [, day, month, year, clock] = new Date(time).toUTCString().split(' '); return `${month} ${String(Number(day)).padStart(2)} ${clock} ${year} GMT` }
const addressIn = bytes => (bytes.length === 4 ? [...bytes].join('.') : hex(bytes).match(/.{4}/g).map(part => Number.parseInt(part, 16).toString(16).toUpperCase()).join(':'))
const colons = bytes => hex(bytes).toUpperCase().match(/../g).join(':')
const isLike = (pattern, name) => { const a = pattern.toLowerCase(), b = name.toLowerCase().replace(/\.$/, ''); return a === b || (a.startsWith('*.') && b.includes('.') && b.slice(b.indexOf('.')) === a.slice(1)) }

/** `data` is a certificate in DER or PEM. */
export function certificate(data) {
  let bytes = view(data)
  const text = textOf(bytes), [, body] = /-----BEGIN (?:X509 |TRUSTED )?CERTIFICATE-----([^]*?)-----END/.exec(text) ?? []
  if (body) bytes = fromBase64(body)
  const all = parse(bytes), [info, about, signed] = all.parts, rest = info.parts.filter(one => one.tag !== 160), [serial, , from, dates, to] = rest, [start, end] = dates.parts.map(dateIn), id = nameFrom(about.parts[0]), [title, hashName] = signatures[id] ?? [id]
  const extensions = new Map((info.parts.find(one => one.tag === 163)?.parts[0].parts ?? []).map(({ parts }) => [nameFrom(parts[0]), parse(parts.at(-1).value)]))
  const others = (extensions.get('2.5.29.17')?.parts ?? []).map(({ tag, value }) => [tag & 31, (tag & 31) === 7 ? addressIn(value) : textOf(value)]).filter(([kind]) => [1, 2, 6, 7].includes(kind))
  const named = kind => others.filter(([one]) => one === kind).map(([, text]) => text), subject = namesIn(to), issuer = namesIn(from), common = name => subject.filter(([one]) => one === name).map(([, text]) => text), key = readKey(certified(all).all)
  return {
    raw: bytes, pem: pem('CERTIFICATE', bytes), subject: inLines(subject), issuer: inLines(issuer), subjectAltName: others.map(([kind, text]) => `${{ 1: 'email', 2: 'DNS', 6: 'URI', 7: 'IP Address' }[kind]}:${text}`).join(', '),
    infoAccess: (extensions.get('1.3.6.1.5.5.7.1.1')?.parts ?? []).map(({ parts: [way, { value }] }) => `${{ '1.3.6.1.5.5.7.48.1': 'OCSP', '1.3.6.1.5.5.7.48.2': 'CA Issuers' }[nameFrom(way)] ?? nameFrom(way)} - URI:${textOf(value)}\n`).join(''),
    start, end, validFrom: asOpenSsl(start), validTo: asOpenSsl(end), signature: title, signatureId: id, serial: hex(serial.value).replace(/^(?:00)+(?=.)/, '').toUpperCase(), key, uses: (extensions.get('2.5.29.37')?.parts ?? []).map(nameFrom), isAuthority: !!extensions.get('2.5.29.19')?.parts.some(one => one.tag === 1 && one.value[0]),
    print: name => colons(hash(name, bytes)),
    isFrom: other => inLines(issuer) === other.subject, isFor: other => JSON.stringify(Object.values(toJwk({ ...other, isPrivate: false }))) === JSON.stringify(Object.values(toJwk(key))),
    isSignedBy: other => { const signature = signed.value.slice(1); return isWhole(other) ? verifyWhole(other, info.all, signature) : !!hashName && verify(other, hashName, hash(hashName, info.all), signature) },
    /** The name in the certificate that is meant, or nothing. Without others the common name counts. */
    hostFor: name => (named(2).length ? named(2) : common('CN')).find(one => isLike(one, name)), mailFor: address => [...named(1), ...common('emailAddress')].find(one => one.toLowerCase() === address.toLowerCase()), addressFor: address => named(7).find(one => one === address),
  }
}
