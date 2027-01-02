import { isRTL, keep, swaps } from './inside/direction'

const constants = { get isRTL() { return isRTL() }, get doLeftAndRightSwapInRTL() { return swaps() }, get localeIdentifier() { return navigator.language.replace('-', '_') } }
export default Object.defineProperties({ getConstants: () => ({ ...constants }), allowRTL: allow => keep({ allow }), forceRTL: force => keep({ force }), swapLeftAndRightInRTL: swap => keep({ swap }) }, Object.getOwnPropertyDescriptors(constants))
