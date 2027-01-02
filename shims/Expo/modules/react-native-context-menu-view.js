import { useRef } from 'react'
import { cssColor } from '../kit/style'
import { Icon, symbolFor } from '../symbols'
import { MenuHost } from './menus'

/** UIContextMenuInteraction, or UIMenu with `dropdownMenuMode`. */
export default function ContextMenu({ actions, title, onPress, onPreviewPress, onCancel, previewBackgroundColor, preview, dropdownMenuMode, disabled, borderRadius, borderTopLeftRadius, borderTopRightRadius, borderBottomRightRadius, borderBottomLeftRadius, disableShadow, fontName, ...props }) {
  const isChosen = useRef(false)
  const lineOf = (path, { title, titleColor, subtitle, systemIcon, iconColor, destructive, selected, disabled, inlineChildren, actions }, index) => {
    const indexPath = [...path, index]
    return {
      title, subtitle, color: cssColor(titleColor), destructive, disabled, isOn: selected || undefined, icon: systemIcon && symbolFor(systemIcon) ? <Icon name={systemIcon} size={17} color={cssColor(iconColor)} /> : undefined,
      ...(actions?.length ? { items: actions.map((one, at) => lineOf(indexPath, one, at)), inline: inlineChildren } : { onPress: () => { isChosen.current = true; onPress?.({ nativeEvent: { index, indexPath, name: title, target: 0 } }) } }),
    }
  }
  return <MenuHost {...props} items={() => (actions ?? []).map((one, index) => lineOf([], one, index))} title={title} isLong={!dropdownMenuMode} disabled={disabled} radius={[borderRadius, borderTopLeftRadius].find(one => one >= 0)} preview={preview != null ? () => preview : undefined} onPreview={onPreviewPress} onOpen={() => { isChosen.current = false }} onClosed={() => setTimeout(() => isChosen.current || onCancel?.())} />
}
