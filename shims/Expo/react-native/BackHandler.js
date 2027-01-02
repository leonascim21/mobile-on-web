// An iPhone has no such button, and these do nothing there.
export default { exitApp() {}, addEventListener: () => ({ remove() {} }), removeEventListener() {} }
