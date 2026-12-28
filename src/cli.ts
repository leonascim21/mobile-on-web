#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { describe, inspect } from './inspect.ts'

const help = `Usage: mobile-on-web inspect [folder] [--target <name>] [--json]

  inspect   Say what an iOS app uses and what has no browser version yet

  --target  The app to look at, if the project has more than one
  --json    Print the full report as JSON`

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { target: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  })
  const [command, folder = '.'] = positionals
  if (values.help || !command) console.log(help)
  else if (command === 'inspect') {
    const report = inspect(folder, values.target)
    console.log(values.json ? JSON.stringify(report, null, 2) : describe(report))
  } else throw new Error(`Unknown command: ${command}\n\n${help}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
