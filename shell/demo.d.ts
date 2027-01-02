export interface Answer { url: string, method: string, status: number, file: string }
export interface Live { host: string, cookies: boolean }
export function argumentValues(list: string[]): Record<string, { string: { _0: string } } | { array: { _0: { string: { _0: string } }[] } }>
export function languageFor(asked: string, languages: string[]): string | undefined
export function speak(language: string, page?: object): void
export function demoStorage(real: Storage | null, prefix: string, launch: string[]): Storage
export function withKeys(storage: Storage): Storage
export function answerFor(requests: Answer[], url: string, method: string): Answer | undefined
export function liveHosts(live: Live[], page: { search: string, host: string }): Live[]
export function pagePolicy(live: Live[], base: string): string
/** The script that goes in front of every web page of the app. */
export const pageStart: string
export function demoFetch(real: typeof fetch, requests: Answer[], base: string, version?: string, live?: Live[], pages?: string[]): typeof fetch
export function demoSources(prototype: object, requests: Answer[], base: string, version?: string, live?: Live[], real?: typeof fetch): void
export function demoFrames(prototype: object, window: object, policy: string): void
export function demoXHR(prototype: object, requests: Answer[], base: string, version?: string, live?: Live[], pages?: string[]): void
export function demoSocket(Real: unknown, requests: Answer[], base: string, live?: Live[]): new (address: string, protocols?: string[]) => any
export function demoCalls(Real: unknown, live: Live[]): new (options?: unknown) => any
export function demoPlayback(prototype: object, page: EventTarget): () => void
export function install(setup: { launch: string[], requests: Answer[], version: string, language?: string, live?: Live[], pages?: string[], calls?: boolean }): { args: string[], silence: () => void }
