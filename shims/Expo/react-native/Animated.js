import Animated from 'real:react-native-web/dist/exports/Animated'

// All of it runs in JavaScript here. Asked for anything else, react-native-web complains, and ends a loop after its first round.
const here = make => (what, config) => make(what, { ...config, useNativeDriver: false })
const Value = new Proxy(Animated.Value, { construct: (Own, [value], target) => Reflect.construct(Own, [value], target) })
export default { ...Animated, Value, timing: here(Animated.timing), spring: here(Animated.spring), decay: here(Animated.decay), event: here(Animated.event) }
