import { useEffect, useRef, useState } from 'react'
import { View, useColorScheme } from 'react-native'
import { DatePicker } from '../kit/dates'
import { Alert, useClose } from '../kit/popup'
import { look } from '../kit/style'
import { glass } from '../made-for'

const Button = ({ onPress, children, ...rest }) => { const close = useClose(); return <button type="button" onClick={() => (onPress ? onPress() : close())} {...rest}>{children}</button> }
/** The wheels of iOS, in the app or over it with a button to confirm. */
export default function DateWheels({ date, onDateChange, onStateChange, mode = 'datetime', locale, minimumDate, maximumDate, minuteInterval = 1, timeZoneOffsetInMinutes, theme, modal, open, onConfirm, onCancel, confirmText = 'Confirm', cancelText = 'Cancel', title, style, testID, is24hourSource, dividerColor, buttonColor, ...props }) {
  const own = useColorScheme(), scheme = theme && theme !== 'auto' ? theme : own, [now, setNow] = useState(date), given = useRef(+date), wasOpen = useRef(false)
  // The other buttons close it before the app says so, as on a phone.
  const [isOpen, setOpen] = useState(!!open)
  useEffect(() => { setOpen(!!open); if (open && !wasOpen.current) setNow(date); wasOpen.current = !!open }, [open])
  if (given.current !== +date) { given.current = +date; setNow(date) }
  const wheels = <DatePicker kind="wheels" value={now} mode={mode} locale={locale || undefined} min={minimumDate} max={maximumDate} every={minuteInterval} zone={timeZoneOffsetInMinutes} onChange={next => { setNow(next); if (!modal) onDateChange?.(next) }} />
  if (!modal) return <View {...props} testID={testID} style={[{ width: 310, height: 216 }, style]}><div className={look(scheme)}>{wheels}</div></View>
  const cancel = () => { setOpen(false); onCancel?.() }
  const no = <Button className="cancel">{cancelText}</Button>
  return (
    <Alert dialog open={isOpen} onClose={cancel} scheme={scheme} title={title === null ? undefined : title || (mode === 'time' ? 'Select time' : 'Select date')} message={<div style={{ margin: glass ? '8px -24px -12px' : '8px -16px -12px' }}>{wheels}</div>} count={2} cancel={no}>
      <Button onPress={() => { setOpen(false); onConfirm?.(now) }}>{confirmText}</Button>
      {glass ? no : null}
    </Alert>
  )
}
