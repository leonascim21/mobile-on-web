export interface Answer { url: string, method: string, status: number, file: string }
export function argumentValues(list: string[]): Record<string, { string: { _0: string } } | { array: { _0: { string: { _0: string } }[] } }>
export function languageFor(asked: string, languages: string[]): string | undefined
export function demoStorage(real: Storage | null, prefix: string, launch: string[]): Storage
export function answerFor(requests: Answer[], url: string, method: string): Answer | undefined
export function demoFetch(real: typeof fetch, requests: Answer[], base: string, version?: string): typeof fetch
export function demoSources(prototype: object, requests: Answer[], base: string, version?: string): void
export function demoPlayback(prototype: object, page: EventTarget): () => void
export function install(setup: { launch: string[], requests: Answer[], version: string, language?: string }): { args: string[], silence: () => void }
