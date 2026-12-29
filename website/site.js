// The demo is a few megabytes, so only a big screen with no wish to save data starts it by itself.
const run = document.querySelector('#run'), caption = document.querySelector('#caption')

function start() {
  if (run.hidden) return
  run.hidden = true
  const frame = document.createElement('iframe')
  frame.title = 'The Todo sample app'
  frame.src = 'demo/index.html'
  document.querySelector('.phone').append(frame)
  caption.textContent = 'This is the app itself. Add a to-do or tap a switch.'
}

run.addEventListener('click', start)
if (matchMedia('(min-width: 861px)').matches && !navigator.connection?.saveData) addEventListener('load', start)

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy)
      button.textContent = 'Copied'
    } catch {
      // Without access to the clipboard, the command is selected to copy by hand.
      getSelection().selectAllChildren(button.previousElementSibling)
      button.textContent = 'Selected'
    }
    setTimeout(() => { button.textContent = 'Copy' }, 2000)
  })
}
