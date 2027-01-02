/** Some packages put methods of their own on a view, by the names of what they tell it to do. Then `told` has what it does itself. */
export default ({ supportedCommands }) => Object.fromEntries(supportedCommands.map(name => [name, (view, ...values) => (view?.told ?? view)?.[name]?.(...values)]))
