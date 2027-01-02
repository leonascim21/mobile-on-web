// Which field has the focus, as React Native keeps it. Packages take its functions out and put their own around them.
import state from 'react-native-web/dist/modules/TextInputState'

for (const name of ['currentlyFocusedField', 'focusTextInput', 'blurTextInput']) state[name] = state[name].bind(state)
export const currentlyFocusedField = () => state.currentlyFocusedField(), currentlyFocusedInput = currentlyFocusedField
export const focusTextInput = field => state.focusTextInput(field), blurTextInput = field => state.blurTextInput(field)
export const focusInput = field => { if (field) state._currentlyFocusedNode = field }, blurInput = field => { if (field === state._currentlyFocusedNode) state._currentlyFocusedNode = null }
export const registerInput = () => {}, unregisterInput = () => {}, isTextInput = field => /^(?:INPUT|TEXTAREA)$/.test(field?.nodeName)
export default Object.assign(state, { currentlyFocusedInput, focusInput, blurInput, registerInput, unregisterInput, isTextInput })
