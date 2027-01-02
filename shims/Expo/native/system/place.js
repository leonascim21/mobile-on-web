// Where the phone is: in San Francisco, with someone who walks slowly around a block.
const centre = { latitude: 37.7858, longitude: -122.4064 }, round = 90, speed = 1.2
const degree = 111320

export function position(time = Date.now()) {
  const turn = (time / 1000) * (speed / round), wide = degree * Math.cos(centre.latitude * Math.PI / 180)
  return {
    latitude: centre.latitude + Math.sin(turn) * round / degree, longitude: centre.longitude + Math.cos(turn) * round / wide,
    altitude: 16.4 + Math.sin(turn * 3) * 0.6, heading: ((360 - turn * 180 / Math.PI) % 360 + 360) % 360, speed,
  }
}
/** Metres between two places. */
export function distance(a, b) {
  const [x, y, z, w] = [a.latitude, a.longitude, b.latitude, b.longitude].map(one => one * Math.PI / 180), h = Math.sin((z - x) / 2) ** 2 + Math.cos(x) * Math.cos(z) * Math.sin((w - y) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}

const cities = `San Francisco|CA|United States|US|37.78|-122.41|94103|Market Street|America/Los_Angeles
New York|NY|United States|US|40.71|-74.01|10007|Broadway|America/New_York
Los Angeles|CA|United States|US|34.05|-118.24|90012|Spring Street|America/Los_Angeles
Chicago|IL|United States|US|41.88|-87.63|60602|State Street|America/Chicago
Miami|FL|United States|US|25.76|-80.19|33131|Brickell Avenue|America/New_York
Seattle|WA|United States|US|47.61|-122.33|98101|Pike Street|America/Los_Angeles
Austin|TX|United States|US|30.27|-97.74|78701|Congress Avenue|America/Chicago
Denver|CO|United States|US|39.74|-104.99|80202|Larimer Street|America/Denver
Cupertino|CA|United States|US|37.33|-122.01|95014|Infinite Loop|America/Los_Angeles
Toronto|ON|Canada|CA|43.65|-79.38|M5H 2N2|Queen Street West|America/Toronto
Vancouver|BC|Canada|CA|49.28|-123.12|V6B 1A1|Granville Street|America/Vancouver
Mexico City|CDMX|Mexico|MX|19.43|-99.13|06000|Avenida Juárez|America/Mexico_City
São Paulo|SP|Brazil|BR|-23.55|-46.63|01310-100|Avenida Paulista|America/Sao_Paulo
Rio de Janeiro|RJ|Brazil|BR|-22.91|-43.17|20040-002|Avenida Rio Branco|America/Sao_Paulo
Buenos Aires|CABA|Argentina|AR|-34.6|-58.38|C1043|Avenida Corrientes|America/Argentina/Buenos_Aires
London|England|United Kingdom|GB|51.51|-0.13|WC2N 5DU|The Strand|Europe/London
Edinburgh|Scotland|United Kingdom|GB|55.95|-3.19|EH1 1YZ|Royal Mile|Europe/London
Dublin|County Dublin|Ireland|IE|53.35|-6.26|D02|Grafton Street|Europe/Dublin
Paris|Île-de-France|France|FR|48.86|2.35|75001|Rue de Rivoli|Europe/Paris
Lyon|Auvergne-Rhône-Alpes|France|FR|45.76|4.84|69002|Rue de la République|Europe/Paris
Berlin|Berlin|Germany|DE|52.52|13.4|10117|Friedrichstraße|Europe/Berlin
Munich|Bavaria|Germany|DE|48.14|11.58|80331|Kaufingerstraße|Europe/Berlin
Hamburg|Hamburg|Germany|DE|53.55|9.99|20095|Mönckebergstraße|Europe/Berlin
Vienna|Vienna|Austria|AT|48.21|16.37|1010|Kärntner Straße|Europe/Vienna
Zurich|Zurich|Switzerland|CH|47.38|8.54|8001|Bahnhofstrasse|Europe/Zurich
Amsterdam|North Holland|Netherlands|NL|52.37|4.9|1012|Damrak|Europe/Amsterdam
Brussels|Brussels|Belgium|BE|50.85|4.35|1000|Rue Neuve|Europe/Brussels
Madrid|Community of Madrid|Spain|ES|40.42|-3.7|28013|Gran Vía|Europe/Madrid
Barcelona|Catalonia|Spain|ES|41.39|2.17|08002|La Rambla|Europe/Madrid
Lisbon|Lisbon|Portugal|PT|38.72|-9.14|1100-053|Rua Augusta|Europe/Lisbon
Rome|Lazio|Italy|IT|41.9|12.5|00186|Via del Corso|Europe/Rome
Milan|Lombardy|Italy|IT|45.46|9.19|20121|Via Dante|Europe/Rome
Copenhagen|Capital Region|Denmark|DK|55.68|12.57|1161|Strøget|Europe/Copenhagen
Stockholm|Stockholm|Sweden|SE|59.33|18.07|111 47|Drottninggatan|Europe/Stockholm
Oslo|Oslo|Norway|NO|59.91|10.75|0154|Karl Johans gate|Europe/Oslo
Helsinki|Uusimaa|Finland|FI|60.17|24.94|00100|Mannerheimintie|Europe/Helsinki
Warsaw|Masovia|Poland|PL|52.23|21.01|00-029|Nowy Świat|Europe/Warsaw
Prague|Prague|Czechia|CZ|50.08|14.44|110 00|Na Příkopě|Europe/Prague
Athens|Attica|Greece|GR|37.98|23.73|105 63|Ermou|Europe/Athens
Istanbul|Istanbul|Türkiye|TR|41.01|28.98|34430|İstiklal Caddesi|Europe/Istanbul
Kyiv|Kyiv|Ukraine|UA|50.45|30.52|01001|Khreshchatyk|Europe/Kyiv
Cairo|Cairo|Egypt|EG|30.04|31.24|11511|Talaat Harb|Africa/Cairo
Lagos|Lagos|Nigeria|NG|6.52|3.38|101241|Broad Street|Africa/Lagos
Nairobi|Nairobi|Kenya|KE|-1.29|36.82|00100|Moi Avenue|Africa/Nairobi
Cape Town|Western Cape|South Africa|ZA|-33.92|18.42|8001|Long Street|Africa/Johannesburg
Dubai|Dubai|United Arab Emirates|AE|25.2|55.27|00000|Sheikh Zayed Road|Asia/Dubai
Mumbai|MH|India|IN|19.08|72.88|400001|Marine Drive|Asia/Kolkata
Delhi|DL|India|IN|28.61|77.21|110001|Janpath|Asia/Kolkata
Bengaluru|KA|India|IN|12.97|77.59|560001|MG Road|Asia/Kolkata
Singapore|Singapore|Singapore|SG|1.35|103.82|238801|Orchard Road|Asia/Singapore
Bangkok|Bangkok|Thailand|TH|13.76|100.5|10330|Sukhumvit Road|Asia/Bangkok
Jakarta|Jakarta|Indonesia|ID|-6.21|106.85|10110|Jalan Thamrin|Asia/Jakarta
Hong Kong|Hong Kong|Hong Kong|HK|22.32|114.17|999077|Nathan Road|Asia/Hong_Kong
Shanghai|Shanghai|China|CN|31.23|121.47|200001|Nanjing Road|Asia/Shanghai
Beijing|Beijing|China|CN|39.9|116.41|100006|Wangfujing|Asia/Shanghai
Seoul|Seoul|South Korea|KR|37.57|126.98|04524|Sejong-daero|Asia/Seoul
Tokyo|Tokyo|Japan|JP|35.68|139.69|104-0061|Chuo-dori|Asia/Tokyo
Sydney|NSW|Australia|AU|-33.87|151.21|2000|George Street|Australia/Sydney
Melbourne|VIC|Australia|AU|-37.81|144.96|3000|Collins Street|Australia/Melbourne
Auckland|Auckland|New Zealand|NZ|-36.85|174.76|1010|Queen Street|Pacific/Auckland`.split('\n').map(line => { const [city, region, country, isoCountryCode, latitude, longitude, postalCode, street, timezone] = line.split('|'); return { city, region, country, isoCountryCode, latitude: +latitude, longitude: +longitude, postalCode, street, timezone } })

/** The address at a place: of the nearest city of a short list, with a number that goes by where exactly it is. */
export function addressAt({ latitude, longitude }) {
  const { latitude: _, longitude: __, ...city } = cities.reduce((best, one) => (distance(one, { latitude, longitude }) < distance(best, { latitude, longitude }) ? one : best))
  const streetNumber = String(1 + Math.abs(Math.round((latitude + longitude) * 5000)) % 900)
  return {
    ...city, streetNumber, name: `${streetNumber} ${city.street}`, district: null, subregion: city.region,
    formattedAddress: `${streetNumber} ${city.street}, ${city.city}, ${city.region} ${city.postalCode}, ${city.country}`,
  }
}

const plain = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Where an address is: in the city that it names, at a point that goes by the rest of it. Without one it is near the phone. */
export function find(address) {
  const text = plain(address).trim()
  if (!text) return []
  const city = cities.find(one => text.includes(plain(one.city))) ?? cities.find(one => text.includes(plain(one.country))), from = city ?? centre
  if (city && text === plain(city.city)) return [{ latitude: city.latitude, longitude: city.longitude }]
  let sum = 0
  for (const one of text) sum = (sum * 31 + one.codePointAt(0)) >>> 0
  return [{ latitude: from.latitude + ((sum % 1000) / 1000 - 0.5) * 0.03, longitude: from.longitude + ((sum >>> 12) % 1000 / 1000 - 0.5) * 0.04 }]
}
