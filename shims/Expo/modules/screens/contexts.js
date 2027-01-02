import { createContext } from 'react'

/** The stack and the key a screen has in it. */
export const SlotContext = createContext(null)
/** The screen that something is in. */
export const InScreen = createContext(null)
/** Whether there are tabs below the screen. */
export const InTabs = createContext(false)
export const TransitionProgressContext = createContext(undefined)
