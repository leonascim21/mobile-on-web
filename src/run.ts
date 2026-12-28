import { spawn } from 'node:child_process'

export interface RunOptions {
  cwd?: string
  env?: Record<string, string>
  /** Called with each line of output as it comes. */
  onLine?: (line: string) => void
  /** Show the output as it is, for tools with a progress bar of their own. */
  show?: boolean
}

export class CommandError extends Error {
  readonly output: string
  constructor(message: string, output: string) {
    super(message)
    this.output = output
  }
}

/** Runs a program and returns what it printed. Fails with the end of that when the program does. */
export function run(command: string, args: string[], { cwd, env, onLine, show }: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd, env: { ...process.env, ...env }, stdio: ['ignore', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'],
    })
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
