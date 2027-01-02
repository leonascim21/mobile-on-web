import { createContext } from 'react'

/**
 * For what is drawn above the content of a scroll view and goes by how far it is pulled down, which is its `refreshControl`.
 * That is rendered inside of the scroll view, in front of its content, and gets this:
 * - `watch(listener)` calls `listener({ pulled, isHeld })` whenever the content moves, and once more when it is let go.
 *   `pulled` is in points, and `isHeld` says whether the visitor still has hold of it. Returns what ends it.
 * - `hold(points)` keeps the content that far down, until `hold(0)`.
 */
export const Pull = createContext(null)
