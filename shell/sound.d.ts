interface Engine { start(): void, isRunning: boolean }
declare global { interface Window { mobileOnWebSound: { engine(): Engine } } }
export function stopSound(): void
export function installSound(sounds: Record<string, object>, folder: string, makeContext?: (sampleRate: number) => object): Promise<void>
