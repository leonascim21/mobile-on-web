#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { existsSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { build } from './build.ts'
import { describe, inspect } from './inspect.ts'
import { serve } from './preview.ts'
import { setup } from './setup.ts'

const help = `Usage: mobile-on-web <command>

  setup                Install the Swift compiler and the browser frameworks
    --yes              Don’t ask first

  inspect [folder]     Say what an iOS app uses and what has no browser version yet
    --target <name>    The app to look at, if the project has more than one
    --json             Print the full report as JSON

  build [folder]       Make the demo, in <folder>-web next to the project
    --out <folder>     Put it somewhere else
    --config <file>    Settings, if not mobile-on-web.json in the project
    --target <name>    The app to build, if the project has more than one
    --fast             Skip the optimizer, for trying things out

  preview [folder]     Open a demo on this computer
    --port <number>    8080 unless you say otherwise`

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { target: { type: 'string' }, json: { type: 'boolean' }, yes: { type: 'boolean', short: 'y' },
      out: { type: 'string' }, config: { type: 'string' }, fast: { type: 'boolean' }, port: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  })
  const [command, folder = '.'] = positionals
  if (values.help || !command) console.log(help)
  else if (command === 'setup') await setup({ yes: values.yes })
  else if (command === 'inspect') {
    const report = inspect(folder, values.target)
    console.log(values.json ? JSON.stringify(report, null, 2) : describe(report))
  } else if (command === 'build') {
    const { check } = await build(folder, values)
    // The files are there to look into, but a script shouldn't publish them.
    if (check && check.state !== 'ready') process.exitCode = 1
  } else if (command === 'preview') {
    // Takes the demo itself, or the project it was made from.
    const demo = [folder, join(resolve(folder), '..', `${basename(resolve(folder))}-web`)].map(path => join(path, 'site')).find(path => existsSync(path))
    if (!demo) throw new Error('There is no demo here yet. Run: mobile-on-web build')
    const { url } = await serve(demo, Number(values.port ?? 8080))
    console.log(`Open ${url}\nPress Ctrl+C to stop.`)
  } else throw new Error(`Unknown command: ${command}\n\n${help}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
