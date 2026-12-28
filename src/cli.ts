#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { describe, inspect } from './inspect.ts'
import { setup } from './setup.ts'

const help = `Usage: mobile-on-web <command>

  setup                Install the Swift compiler and the browser frameworks
    --yes              Don’t ask first

  inspect [folder]     Say what an iOS app uses and what has no browser version yet
    --target <name>    The app to look at, if the project has more than one
    --json             Print the full report as JSON`

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { target: { type: 'string' }, json: { type: 'boolean' }, yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' } },
  })
  const [command, folder = '.'] = positionals
  if (values.help || !command) console.log(help)
  else if (command === 'setup') await setup({ yes: values.yes })
  else if (command === 'inspect') {
    const report = inspect(folder, values.target)
    console.log(values.json ? JSON.stringify(report, null, 2) : describe(report))
  } else throw new Error(`Unknown command: ${command}\n\n${help}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
