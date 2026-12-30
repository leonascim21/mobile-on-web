// A page in a page, with files of its own.
addEventListener('load', async () => {
  const counted = await new Promise(done => { new Worker('count.js').onmessage = event => done(event.data) })
  const text = await fetch('shelf.css').then(answer => answer.text())
  console.log('shelf', getComputedStyle(document.body).color, document.images[0].naturalWidth, counted, text.length)
})
