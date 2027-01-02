import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { Image, Text, View, useColorScheme } from 'react-native'
import { Slider as Track } from '../kit/controls'
import { cssColor, look, range } from '../kit/style'

/** UISlider. It stays where it is left until it is told otherwise. */
export default forwardRef(function Slider({ value, minimumValue = 0, maximumValue = 1, step = 0, lowerLimit, upperLimit, inverted, tapToSeek, disabled, minimumTrackTintColor, maximumTrackTintColor, thumbTintColor, thumbImage, thumbSize, trackImage, minimumTrackImage, maximumTrackImage, StepMarker, renderStepNumber, vertical, onValueChange, onSlidingStart, onSlidingComplete, accessibilityUnits, accessibilityIncrements, style, ...props }, ref) {
  const scheme = useColorScheme(), start = range(Number(value) || 0, minimumValue, maximumValue), [now, setNow] = useState(start), given = useRef(value), box = useRef()
  if (given.current !== value) { given.current = value; if (now !== start) setNow(start) }
  useImperativeHandle(ref, () => Object.assign(box.current, { updateValue: next => setNow(range(next, minimumValue, maximumValue)) }))
  const isOff = disabled ?? props.accessibilityState?.disabled, knob = thumbImage && !StepMarker
  const marks = StepMarker || renderStepNumber ? Array.from({ length: Math.floor((maximumValue - minimumValue) / (step || (maximumValue - minimumValue) / 10) + 1e-6) + 1 }, (_, index) => minimumValue + index * (step || (maximumValue - minimumValue) / 10)) : []
  const size = thumbSize || (knob && Image.resolveAssetSource?.(thumbImage)?.width) || 28
  return (
    <View {...props} ref={box} style={[{ height: 40, justifyContent: 'center' }, style]}>
      <div className={look(scheme)} style={{ position: 'relative', ...(inverted && { transform: 'scaleX(-1)' }) }}>
        {marks.length ? <div style={{ position: 'absolute', inset: '0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: StepMarker ? 1 : 0, pointerEvents: 'none' }}>{marks.map((mark, index) => (
          <div key={mark} style={{ width: 0, height: '100%', display: 'grid', placeItems: 'center', position: 'relative', ...(inverted && { transform: 'scaleX(-1)' }) }}>
            {StepMarker ? <StepMarker stepMarked={Math.abs(mark - now) < (step || 1e-6) / 2} currentValue={now} index={index} min={minimumValue} max={maximumValue} /> : null}
            {renderStepNumber ? <Text style={{ position: 'absolute', top: '100%', fontSize: marks.length > 9 ? 8 : 12, color: 'gray' }}>{+mark.toFixed(2)}</Text> : null}
          </div>))}</div> : null}
        <Track value={now} min={minimumValue} max={maximumValue} step={step} low={range(lowerLimit ?? minimumValue, minimumValue, maximumValue)} high={range(upperLimit ?? maximumValue, minimumValue, maximumValue)} disabled={isOff} jumps={tapToSeek} done={cssColor(minimumTrackTintColor)} rest={cssColor(maximumTrackTintColor)} knob={StepMarker && thumbImage ? 'transparent' : cssColor(thumbTintColor)}
          image={knob ? <Image source={thumbImage} style={{ width: size, height: size }} resizeMode="contain" /> : undefined} onChange={next => { setNow(next); onValueChange?.(next) }} onStart={onSlidingStart} onEnd={onSlidingComplete} />
      </div>
    </View>
  )
})
