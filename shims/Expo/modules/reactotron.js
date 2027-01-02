// Reactotron looks for the developer's computer. A demo has none near it, and a browser may refuse to look at all.
const Real = window.WebSocket, near = /^wss?:\/\/(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/
/** One that never opens. */
const never = url => ({ url, readyState: 0, send() {}, close() {}, addEventListener() {}, removeEventListener() {} })
window.WebSocket = new Proxy(Real, { construct: (target, [url, ...more]) => (near.test(url) ? never(String(url)) : new target(url, ...more)) })
