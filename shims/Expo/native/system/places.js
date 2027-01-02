// Where sound and films can play: only this phone, as a demo has no other speakers and screens around it.
import { Bar, bottom, Glyph, Sheet, show } from './ui'

export const choosePlace = (title, empty) => show(close => (
  <Sheet close={close} kind="low">{leave => (
    <>
      <Bar title={title} onCancel={() => leave()} cancel="Close" />
      <div style={{ paddingBottom: `calc(${bottom} + 16px)` }}>
        {empty ? <p className="second" style={{ margin: 0, padding: '12px 32px 24px', textAlign: 'center' }}>{empty}</p>
          : <div className="group" style={{ background: 'var(--fill)' }}><button className="row" onClick={() => leave()}><span style={{ flex: 1 }}>iPhone</span><span style={{ color: 'var(--blue)' }}><Glyph name="check" size={18} weight={2.6} /></span></button></div>}
      </div>
    </>
  )}</Sheet>
))
