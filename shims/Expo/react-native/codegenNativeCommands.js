export default ({ supportedCommands }) => Object.fromEntries(supportedCommands.map(name => [name, (view, ...values) => view?.[name]?.(...values)]))
