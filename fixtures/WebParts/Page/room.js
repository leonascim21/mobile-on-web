const app = webkit.messageHandlers.room, door = document.getElementById('door')
door.addEventListener('pointerdown', event => door.setPointerCapture(event.pointerId))
door.addEventListener('click', event => app.postMessage({ type: 'tapped', x: Math.round(event.clientX), half: 0.5, open: true, list: [1, 'two'] }))
window.paint = color => { door.style.background = color; return { color, count: 2 } }
app.postMessage({ type: 'built' })
