/** What a package does to styles itself before it hands them over. Here they stay as they are. */
export default new Proxy({}, { get: () => ({ process: value => value }) })
