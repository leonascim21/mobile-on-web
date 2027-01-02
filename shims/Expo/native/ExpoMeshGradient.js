import { useLayoutEffect, useRef } from 'react'
import { View } from 'react-native'
import { useMask } from '../kit/mask'
import { meshOf } from './mesh'

let board
/** One drawing board for all, as a page can only have a few. */
function boardOf() {
  if (board) return board
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec4 c;varying vec4 v;void main(){v=c;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);}'], [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec4 v;void main(){gl_FragColor=vec4(v.rgb*v.a,v.a);}']]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  for (const [name, size, offset] of [['p', 2, 0], ['c', 4, 8]]) { const place = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, size, gl.FLOAT, false, 24, offset) }
  return board = { canvas, gl }
}
function paint(canvas, mesh) {
  const width = Math.min(Math.round(canvas.offsetWidth * devicePixelRatio), 1600), height = Math.min(Math.round(canvas.offsetHeight * devicePixelRatio), 1600), { canvas: from, gl } = boardOf() ?? {}
  if (!width || !height || !gl) return
  Object.assign(canvas, { width, height })
  Object.assign(from, { width, height })
  gl.viewport(0, 0, width, height)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STREAM_DRAW)
  gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6)
  canvas.getContext('2d').drawImage(from, 0, 0)
}
const partsOf = color => (typeof color === 'number' ? [color >>> 16 & 255, color >>> 8 & 255, color & 255, color >>> 24].map(one => one / 255) : [0, 0, 0, 0])

function MeshGradient({ columns = 0, rows = 0, points = [], colors = [], smoothsColors = true, ignoresSafeArea, mask, resolution, children, ...props }) {
  const canvas = useRef(), cover = useRef(), key = JSON.stringify([columns, rows, points, colors, smoothsColors])
  useLayoutEffect(() => {
    // SwiftUI draws nothing if there are too few of them.
    const isWhole = columns > 1 && rows > 1 && points.length === columns * rows && colors.length === columns * rows, mesh = isWhole ? meshOf({ columns, rows, points, colors: colors.map(partsOf), smoothsColors }) : []
    const draw = () => paint(canvas.current, mesh), observer = new ResizeObserver(draw)
    draw()
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [key])
  useMask(canvas, cover, !!mask)
  return (
    <View {...props}>
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', visibility: mask ? 'hidden' : undefined }} />
      {mask ? <div ref={cover} style={{ display: 'flex', flexDirection: 'column', opacity: 0 }}>{children}</div> : children}
    </View>
  )
}
export const views = { default: MeshGradient }
export default {}
