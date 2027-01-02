#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { build } from './build.ts'
import { readConfig } from './config.ts'
import { pageOf } from './demo.ts'
import { asJson, describe, inspect, kindOf } from './inspect.ts'
import { describeExpo, inspectExpo } from './expo/inspect.ts'
import { readProject } from './expo/project.ts'
import { serve } from './preview.ts'
import { setup } from './setup.ts'

const help = `Usage: mobile-on-web <command>

  setup                Install the Swift compiler and the browser frameworks.
                       Only needed for native iOS apps
    --yes              Don’t ask first

  inspect [folder]     Say what an app uses and what has no browser version yet
    --target <name>    The app to look at, if the project has more than one.
                       For React Native without Expo, a scheme too
    --config <file>    Settings, if not mobile-on-web.json in the project
    --json             Print the full report as JSON

  build [folder]       Make the demo, in <folder>-web next to the project
    --out <folder>     Put it somewhere else
    --config <file>    Settings, if not mobile-on-web.json in the project
    --target <name>    The app to build, if the project has more than one.
                       For React Native without Expo, a scheme too
    --fast             Don’t make it small, for trying things out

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
    const config = readConfig(folder, values.config)
    if (['expo', 'react-native'].includes(kindOf(folder)!)) {
      const report = inspectExpo(readProject(folder), values.target ?? config.target, config)
      console.log(values.json ? JSON.stringify(report, null, 2) : describeExpo(report))
    } else {
      const report = inspect(folder, values.target ?? config.target)
      console.log(values.json ? asJson(report) : describe(report))
    }
  } else if (command === 'build') {
    const { check } = await build(folder, values)
    // The files are there to look into, but a script shouldn't publish them.
    if (check && check.state !== 'ready') process.exitCode = 1
  } else if (command === 'preview') {
    const { url } = await serve(pageOf(folder), Number(values.port ?? 8080))
    console.log(`Open ${url}\nPress Ctrl+C to stop.`)
  } else throw new Error(`Unknown command: ${command}\n\n${help}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
