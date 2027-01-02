// What a package asks for native views whose codegen ran before it was published.
import requireNativeComponent from './requireNativeComponent'

export const get = name => requireNativeComponent(name), getWithFallback_DEPRECATED = get
export const setRuntimeConfigProvider = () => {}, unstable_hasStaticViewConfig = () => true
export default { get, getWithFallback_DEPRECATED: get, setRuntimeConfigProvider, unstable_hasStaticViewConfig }
