import { forwardRef, useImperativeHandle, useRef } from 'react'
import { cssColor } from '../kit/style'
import { Icon, symbolFor } from '../symbols'
import { MenuHost } from './menus'

/** UIMenu, as `@react-native-menu/menu` describes one. */
export const MenuView = forwardRef(function MenuView({ actions = [], onPressAction, onOpenMenu, onCloseMenu, shouldOpenOnLongPress, themeVariant, isAnchoredToRight, preferredMenuElementOrder, hitSlop, ...props }, ref) {
  const box = useRef()
  useImperativeHandle(ref, () => Object.assign(box.current, { show: () => console.warn('MenuView: show() is only supported on Android and does nothing on iOS.') }))
  const lineOf = ({ id, title, titleColor, subtitle, attributes = {}, state, image, imageColor, subactions, displayInline, preferredElementSize }) => (attributes.hidden ? null : {
    title, subtitle, color: cssColor(titleColor), destructive: attributes.destructive, disabled: attributes.disabled, keepsOpen: attributes.keepsMenuPresented, isOn: state === 'on' ? true : state === 'mixed' ? 'mixed' : undefined,
    icon: image && symbolFor(image) ? <Icon name={image} size={17} color={cssColor(imageColor)} /> : undefined,
    ...(subactions?.length ? { items: subactions.map(lineOf), inline: displayInline, strip: /small|medium/.test(preferredElementSize) } : { onPress: () => onPressAction?.({ nativeEvent: { event: id ?? title, target: 0 } }) }),
  })
  return <MenuHost {...props} ref={box} items={() => actions.map(lineOf)} waits={shouldOpenOnLongPress} scheme={themeVariant || undefined} onOpen={onOpenMenu} onClose={onCloseMenu} />
})
