// React Native for the app's own code, which sees an iPhone.
const all = require('./index')
// Older code imports it as a whole.
Object.defineProperties(exports, { __esModule: { value: true }, default: { value: exports } })
for (const name of Object.keys(all)) if (name !== 'Platform') Object.defineProperty(exports, name, { enumerable: true, get: () => all[name] })
Object.defineProperty(exports, 'Platform', { enumerable: true, get: () => require('../platform').Platform })
