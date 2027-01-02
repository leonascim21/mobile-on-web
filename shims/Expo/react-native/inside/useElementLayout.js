import useElementLayout from 'real:react-native-web/dist/modules/useElementLayout'

const keep = () => {}
/** On a phone a layout is an event like all others, and packages ask for it to be kept. */
export default (host, onLayout) => useElementLayout(host, onLayout && (event => onLayout(Object.assign(event, { target: host.current, currentTarget: host.current, persist: keep, stopPropagation: keep, preventDefault: keep }))))
