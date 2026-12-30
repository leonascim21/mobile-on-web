// The page's side of AVAudioEngine and AVAudioFile, over Web Audio. The Swift side is in the patch
// to swiftui-web's AVFAudio.

/** Seconds of the app's own sound made ahead of time, so that a slow frame isn't heard. */
const ahead = 0.25
const chunk = 2048

/** The engines that are on. A browser keeps them silent until the visitor touches the page. */
const running = new Set()
const wakeUp = () => { for (const engine of running) if (engine.context.state !== 'running') engine.context.resume() }

let isOver = false
/** Silences the engines for good, for when the app has crashed. */
export function stopSound() {
  isOver = true
  for (const engine of running) engine.pause()
}

class Node {
  #volume = 1
  #inputVolume = 1
  #pan = 0
  #rate = 1
  engine = null
  next = null

  /** Makes the browser's own nodes, once there is an engine to make them for. */
  build() {
    const context = this.engine?.context
    if (!context || this.input) return
    this.input = context.createGain()
    this.input.gain.value = this.#inputVolume
    this.panner = context.createStereoPanner?.()
    if (this.panner) this.panner.pan.value = this.#pan
    this.output = context.createGain()
    this.output.gain.value = this.#volume
    // A panner turns mono into stereo and makes it quieter, so it is only there when it is used.
    this.route()
  }
  route() {
    if (!this.input) return
    this.input.disconnect()
    this.panner?.disconnect()
    if (this.#pan && this.panner) this.input.connect(this.panner).connect(this.output)
    else this.input.connect(this.output)
  }
  wire() {
    this.build()
    if (!this.output || this.wired === this.next) return
    this.output.disconnect()
    this.next?.build()
    if (this.next?.input) { this.output.connect(this.next.input); this.wired = this.next }
  }
  connect(next) { this.next = next; if (this.engine?.context) this.wire(); this.engine?.speedChanged() }
  disconnect() { this.next = this.wired = null; this.output?.disconnect() }
  forget() { this.disconnect(); this.input = this.output = this.panner = undefined }

  #set(gain, value) {
    if (!gain) return
    // A jump would click.
    gain.setTargetAtTime(value, this.engine.context.currentTime, 0.005)
  }
  set volume(value) { this.#volume = value; this.#set(this.output?.gain, value) }
  set inputVolume(value) { this.#inputVolume = value; this.#set(this.input?.gain, value) }
  set pan(value) {
    const isNew = !this.#pan !== !value
    this.#pan = value
    if (this.panner) this.panner.pan.value = value
    if (isNew) this.route()
  }
  set rate(value) { this.#rate = value; this.engine?.speedChanged() }
  /** How fast everything upstream plays. */
  get speed() { return this.#rate * (this.next?.speed ?? 1) }

  time() { return this.engine?.isRunning ? [this.engine.now, this.engine.now - (this.zero ?? 0)] : null }
}

class Player extends Node {
  isPlaying = false
  /** When it started, on the engine's clock. */
  zero = 0
  queue = []

  play() {
    if (this.isPlaying) return
    this.isPlaying = true
    this.zero = this.engine?.now ?? 0
    this.place()
  }
  pause() {
    this.isPlaying = false
    for (const item of this.queue) this.halt(item)
  }
  stop() {
    this.isPlaying = false
    this.clear()
  }
  clear() {
    const old = this.queue
    this.queue = []
    for (const item of old) { this.halt(item); item.done?.() }
  }

  /** Takes a place in the queue for sound that may still have to load. */
  reserve(loops, interrupts, inSeconds, atSeconds, done) {
    if (interrupts) this.clear()
    const item = { loops, done, atSeconds, asked: performance.now() / 1000, inSeconds, played: 0 }
    this.queue.push(item)
    return item
  }
  fill(item, channels, rate) {
    if (!this.queue.includes(item)) return
    Object.assign(item, { channels, rate, duration: channels[0].length / rate })
    const { context } = this.engine ?? {}
    // Before the first touch the engine's clock stands still. What would have been heard by then is over.
    if (!item.loops && context && context.state !== 'running' && !navigator.userActivation?.hasBeenActive) {
      this.queue.splice(this.queue.indexOf(item), 1)
      if (item.done) setTimeout(item.done, item.duration * 1000)
      return
    }
    this.place()
  }

  halt(item) {
    if (!item.source) return
    const now = this.engine.now
    if (now > item.from) item.played += (now - item.from) * item.speed
    item.source.onended = null
    item.source.stop()
    item.source.disconnect()
    item.source = null
  }

  /** Gives everything in the queue its time. What is already heard goes on, at the speed of this moment. */
  place() {
    const { context, now } = this.engine ?? {}
    if (!this.isPlaying || !context) return
    this.wire()
    const speed = this.speed
    let at = now
    for (const item of this.queue) {
      if (!item.channels || at === Infinity) break
      if (item.source && item.from <= now) {
        if (item.speed !== speed) {
          item.played += (now - item.from) * item.speed
          item.from = now
          item.speed = speed
          item.source.playbackRate.value = speed
        }
      } else {
        this.halt(item)
        if (!item.buffer) {
          item.buffer = context.createBuffer(item.channels.length, item.channels[0].length, item.rate)
          item.channels.forEach((samples, index) => item.buffer.copyToChannel(samples, index))
        }
        const wanted = item.atSeconds !== null ? this.zero + item.atSeconds : item.inSeconds !== null ? now + item.asked + item.inSeconds - performance.now() / 1000 : 0
        const source = context.createBufferSource()
        Object.assign(source, { buffer: item.buffer, loop: item.loops })
        source.playbackRate.value = speed
        source.connect(this.input)
        source.onended = () => {
          this.queue.splice(this.queue.indexOf(item), 1)
          item.done?.()
        }
        Object.assign(item, { source, speed, from: Math.max(at, wanted) })
        source.start(item.from, item.played % item.duration)
      }
      at = item.loops ? Infinity : item.from + (item.duration - item.played) / speed
    }
  }
  forget() { for (const item of this.queue) { this.halt(item); item.buffer = null } super.forget() }
}

class Source extends Node {
  at = 0
  /** Asks the app for its sound up to a moment from now. */
  pump() {
    const { context, now } = this.engine
    if (context.state !== 'running') return
    this.wire()
    if (this.at < now) this.at = now + 0.02
    while (this.at < now + ahead) {
      const channels = this.render(chunk)
      if (channels) {
        const buffer = context.createBuffer(channels.length, chunk, this.sampleRate)
        channels.forEach((samples, index) => buffer.copyToChannel(samples, index))
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(this.input)
        source.start(this.at)
      }
      this.at += chunk / this.sampleRate
    }
  }
}

class Engine {
  nodes = new Set()
  output = new Node()
  context = null
  isRunning = false
  #rate = 0
  #timer = 0

  constructor(makeContext) {
    this.makeContext = makeContext
    this.attach(this.output)
  }
  get now() { return this.context?.currentTime ?? 0 }

  /** The first sound's own rate, which spares resampling it. */
  prefer(rate) { this.#rate ||= rate }
  attach(node) { node.engine = this; this.nodes.add(node); if (this.context) node.wire() }
  detach(node) { node.forget(); node.engine = null; this.nodes.delete(node) }
  disconnectInputs(node) { for (const one of this.nodes) if (one.next === node) one.disconnect() }
  speedChanged() { for (const node of this.nodes) if (node instanceof Player) node.place() }

  start() {
    if (isOver) return
    if (!this.context) {
      this.context = this.makeContext(this.#rate || 48_000)
      this.output.build()
      this.output.output.connect(this.context.destination)
    }
    this.isRunning = true
    running.add(this)
    this.context.resume()
    for (const node of this.nodes) if (node !== this.output) node.wire()
    this.speedChanged()
    this.#timer = setInterval(() => this.pump(), 50)
  }
  pump() { for (const node of this.nodes) if (node instanceof Source) node.pump() }
  pause() {
    clearInterval(this.#timer)
    this.isRunning = false
    running.delete(this)
    this.context?.suspend()
  }
  stop() { for (const node of this.nodes) if (node instanceof Player) node.stop() }
  close() { this.pause(); this.context?.close() }
}

/** Decodes at the sound's own rate, and leaves out what an encoder put in front of it. */
async function decode(url, { rate, channels, frames, skip = 0 }) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} didn’t load (${response.status})`)
  const buffer = await new OfflineAudioContext(channels, 1, rate).decodeAudioData(await response.arrayBuffer())
  // Some browsers leave it out themselves.
  const from = buffer.length >= skip + frames ? skip : 0
  return Array.from({ length: channels }, (_, index) => {
    const samples = buffer.getChannelData(Math.min(index, buffer.numberOfChannels - 1)).subarray(from, from + frames)
    if (samples.length === frames) return samples
    const whole = new Float32Array(frames)
    whole.set(samples)
    return whole
  })
}

/**
 * Installs what the app's audio framework looks for. Resolves when the short sounds are decoded,
 * because an app reads those in one go.
 */
export async function installSound(sounds, folder, makeContext = sampleRate => new AudioContext({ sampleRate })) {
  // With the folder of its language, if it is in one.
  const nameOf = url => /(?:[^/]*\.lproj\/)?[^/]*$/.exec(decodeURIComponent(new URL(url, document.baseURI).pathname))[0]
  const ready = new Map()
  const load = name => decode(folder + name.split('/').map(encodeURIComponent).join('/'), sounds[name])
  window.mobileOnWebSound = {
    about: url => sounds[nameOf(url)],
    samples: url => ready.get(nameOf(url)) ?? null,
    load: url => load(nameOf(url)).catch(error => { console.error(error); throw error }),
    engine: () => new Engine(makeContext),
    /** Seconds from an engine's clock to the ear, as far as the browser knows. */
    latency: () => Math.max(0, ...[...running].map(engine => engine.context.outputLatency || 0)),
    node: kind => new ({ player: Player, source: Source }[kind] ?? Node)(),
  }
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(event, wakeUp, { capture: true, passive: true })
  await Promise.all(Object.keys(sounds).filter(name => sounds[name].frames < 10 * sounds[name].rate).map(async name => {
    // One broken sound shouldn't stop the demo.
    try { ready.set(name, await load(name)) } catch (error) { console.error(error) }
  }))
}
