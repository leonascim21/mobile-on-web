/** The element of a view or a component. What is given such a handle is ours, and measures and moves elements. */
export default one => {
  if (one == null || one instanceof Element || typeof one === 'number') return one ?? null
  const inner = one.getScrollableNode?.() ?? one.getNativeScrollRef?.()
  if (inner instanceof Element) return inner
  let fiber = one._reactInternals
  while (fiber && !(fiber.stateNode instanceof Element)) fiber = fiber.child
  return fiber?.stateNode ?? null
}
