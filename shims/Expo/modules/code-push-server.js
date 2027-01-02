// What CodePush's server would say: the app is the newest there is.
const body = JSON.stringify({ update_info: { is_available: false, should_run_binary_version: false }, updateInfo: { isAvailable: false } })
export default { request(_verb, _url, more, done = more) { setTimeout(done, 100, null, { statusCode: 200, body }) } }
