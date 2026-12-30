import { spawn } from 'node:child_process'

export interface RunOptions {
  cwd?: string
  env?: Record<string, string>
  /** Called with each line of output as it comes. */
  onLine?: (line: string) => void
  /** Show the output as it is, for tools with a progress bar of their own. */
  show?: boolean
  /** What the program reads from its standard input. */
  input?: string
}

export class CommandError extends Error {
  readonly output: string
  constructor(message: string, output: string) {
    super(message)
    this.output = output
  }
}

/**
 * What git tells the programs it starts, such as a hook that builds a demo, about the repository it is working on. Any git
 * under them would take that for its own and change it, so nothing here gets to see these (`git rev-parse --local-env-vars`).
 */
const ofRepository = ['GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR', 'GIT_DIR', 'GIT_GRAFT_FILE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_NAMESPACE',
  'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_QUARANTINE_PATH', 'GIT_REPLACE_REF_BASE', 'GIT_SHALLOW_FILE', 'GIT_WORK_TREE']

/** Runs a program and returns what it printed. Fails with the end of that when the program does. */
export function run(command: string, args: string[], { cwd, env, onLine, show, input }: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd, env: { ...process.env, ...Object.fromEntries(ofRepository.map(name => [name, undefined])), ...env }, stdio: [input === undefined ? 'ignore' : 'pipe', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'],
    })
    // One that stops early says why itself.
    child.stdin?.on('error', () => {}).end(input)
    let output = '', rest = ''
    const read = (chunk: string) => {
      output += chunk
      if (!onLine) return
      const lines = (rest + chunk).split(/\r?\n|\r/)
      rest = lines.pop()!
      lines.forEach(onLine)
    }
    for (const stream of [child.stdout, child.stderr]) stream?.setEncoding('utf8').on('data', read)
    child.on('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'ENOENT' ? new CommandError(`${command} isn’t installed`, '') : error))
    child.on('close', code => {
      if (rest) onLine?.(rest)
      if (code === 0) return resolve(output)
      const end = output.trim().split('\n').slice(-15).join('\n')
      reject(new CommandError(`${command} failed${end ? `:\n${end}` : ''}`, output))
    })
  })
}
