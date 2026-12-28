export interface Answer { url: string, method: string, status: number, file: string }
export function argumentValues(list: string[]): Record<string, { string: { _0: string } }>
export function demoStorage(real: Storage | null, prefix: string, launch: string[]): Storage
export function answerFor(requests: Answer[], url: string, method: string): Answer | undefined
export function demoFetch(real: typeof fetch, requests: Answer[], origin: string, base: string): typeof fetch
