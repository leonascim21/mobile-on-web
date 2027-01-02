import { useEffect, useRef, useState } from 'react'
import { Platform, View, useColorScheme } from 'react-native'
import { DatePicker } from '../kit/dates'
import { inZone, startOf } from '../kit/days'
import { cssColor, look } from '../kit/style'

export const MIN_MS = 60000
export const EVENT_TYPE_SET = 'set', EVENT_TYPE_DISMISSED = 'dismissed'

/** UIDatePicker. It shows what was chosen until it is told otherwise. */
export default function DateTimePicker({ value, mode = 'date', display = 'default', onChange, onValueChange, onDismiss, minimumDate, maximumDate, minuteInterval, locale, timeZoneName, timeZoneOffsetInMinutes, textColor, accentColor, themeVariant, disabled, style, testID, accessibilityLabel, nativeID }) {
  if (!value) throw new Error('A date or time must be specified as `value` prop.')
  const [now, setNow] = useState(value), given = useRef(+value), own = useColorScheme(), scheme = themeVariant ?? own
  useEffect(() => { if (given.current !== +value) { given.current = +value; setNow(value) } }, [+value])
  const shown = given.current === +value ? now : value, zone = timeZoneName || timeZoneOffsetInMinutes
  const nativeEvent = date => ({ timestamp: +date, utcOffset: timeZoneOffsetInMinutes ?? Math.round((inZone(date, zone) - date) / 60000) - date.getTimezoneOffset(), target: 0 })
  const choose = date => {
    setNow(date)
    if (onValueChange) onValueChange({ nativeEvent: nativeEvent(date) }, date)
    else onChange?.({ type: EVENT_TYPE_SET, nativeEvent: nativeEvent(date) }, date)
  }
  const isCount = mode === 'countdown', clock = isCount && inZone(shown, zone), accent = cssColor(accentColor)
  return (
    <View testID={testID} accessibilityLabel={accessibilityLabel} nativeID={nativeID} style={style}>
      <div className={look(scheme)} style={accent && { '--tint': accent }}>
        <DatePicker value={isCount ? clock.getHours() * 3600 + clock.getMinutes() * 60 : shown} mode={mode} kind={display === 'spinner' ? 'wheels' : display === 'inline' ? 'inline' : 'compact'} min={minimumDate ?? undefined} max={maximumDate ?? undefined} every={minuteInterval} locale={locale || undefined} zone={zone}
          disabled={disabled} color={cssColor(textColor)} accent={accent} scheme={scheme} onChange={isCount ? seconds => choose(inZone(new Date(+startOf(clock) + seconds * 1000), zone, true)) : choose}
          onClose={() => (onDismiss ? onDismiss() : onChange?.({ type: EVENT_TYPE_DISMISSED, nativeEvent: { timestamp: +value, utcOffset: 0 } }, value))} />
      </div>
    </View>
  )
}

const event = type => (date, utcOffset) => [{ type, nativeEvent: { timestamp: date.getTime(), utcOffset } }, date]
export const createDateTimeSetEvtParams = event(EVENT_TYPE_SET), createDismissEvtParams = event(EVENT_TYPE_DISMISSED), createNeutralEvtParams = event('neutralButtonPressed')
const warn = () => console.warn(`DateTimePickerAndroid is not supported on: ${Platform.OS}`)
export const DateTimePickerAndroid = { open: warn, dismiss: warn }
