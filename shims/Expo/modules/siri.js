// react-native-siri-shortcut: the button, and the page where one says what to call it. Nobody listens for it afterwards.
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { kept, newId } from '../native/base'
import { scheme } from '../phone'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { Icon } from '../native/system/app'
import { Bar, bottom, Sheet, show } from '../native/system/ui'

const all = () => kept.get('siri', []), keep = next => kept.set('siri', next)
function Page({ leave, options, before }) {
  const [phrase, set] = useState(before?.phrase ?? options.suggestedInvocationPhrase ?? options.title ?? '')
  return (
    <>
      <Bar title={before ? 'Edit Shortcut' : 'Add to Siri'} onCancel={() => leave(null)} done={before ? 'Done' : 'Add'} onDone={() => leave(phrase)} disabled={!phrase} />
      <div className="body" style={{ padding: `24px 0 ${bottom}` }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: '0 24px 24px', textAlign: 'center' }}><Icon size={64} /><b style={{ fontSize: 20 }}>{options.title}</b><span className="second">When I say:</span></div>
        <div className="group"><label className="row"><input aria-label="Phrase" value={phrase} onChange={({ target }) => set(target.value)} style={{ width: '100%', userSelect: 'text' }} /></label></div>
        {before && <div className="group"><button className="row" onClick={() => leave(false)} style={{ color: 'var(--red)', justifyContent: 'center' }}>Delete Shortcut</button></div>}
      </div>
    </>
  )
}
async function presentShortcut(options, tell) {
  const isIt = one => one.options.activityType === options.activityType, before = all().find(isIt), others = all().filter(one => !isIt(one))
  const phrase = await show(close => <Sheet close={close} grouped otherwise={null}>{leave => <Page {...{ leave, options, before }} />}</Sheet>)
  if (phrase === null) return tell({ status: 'cancelled', phrase: null })
  if (phrase === false) { keep(others); return tell({ status: 'deleted', phrase: null }) }
  keep([...others, { identifier: before?.identifier ?? newId(), phrase, options }])
  tell({ status: before ? 'updated' : 'added', phrase })
}
provide({ RNSiriShortcuts: silent({ presentShortcut, getShortcuts: async () => all(), getInitialShortcut: async () => null, clearAllShortcuts: async () => {}, clearShortcutsWithIdentifiers: async () => {} }) })

const styles = { white: 0, whiteOutline: 1, black: 2, blackOutline: 3, automatic: 4, automaticOutline: 5 }
function Siri({ buttonStyle = 0, style, onPress }) {
  const isDark = buttonStyle > 3 ? scheme() === 'dark' : buttonStyle > 1, line = buttonStyle % 2 && { borderWidth: 1, borderColor: isDark ? '#fff' : '#000' }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Add to Siri" onPress={() => onPress?.({ nativeEvent: {} })} style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 10, backgroundColor: isDark ? '#000' : '#fff' }, line, style]}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundImage: 'radial-gradient(circle at 35% 40%, #7de2fc, #5b6cff 45%, #e34bd0 75%, #1b1b3a)' }} />
      <Text style={{ color: isDark ? '#fff' : '#000', fontSize: 16, fontWeight: '500' }}>Add to Siri</Text>
    </Pressable>
  )
}
Siri.Constants = { AvailableStyles: styles, ComponentHeight: 52, ComponentWidth: 148 }
provideViews({ RNSSAddToSiriButton: Siri })
