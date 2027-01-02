import { createContext, forwardRef, useContext, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { cssColor } from '../kit/style'
import { Icon, symbolFor } from '../symbols'
import { Spinner } from '../kit/controls'
import { MenuHost } from './menus'

const same = names => Object.fromEntries(names.map(name => [name, name]))
export const IconTypes = same(['NONE', 'SYSTEM', 'ASSET', 'REQUIRE']), MenuOptions = same(['destructive', 'displayInline']), MenuElementAtrributes = same(['hidden', 'disabled', 'destructive']), MenuElementState = same(['on', 'off', 'mixed'])
export const PreviewType = same(['DEFAULT', 'CUSTOM']), PreviewSize = same(['INHERIT', 'STRETCH']), CommitStyle = same(['pop', 'dismiss']), IconConfigKeys = same(['iconType', 'iconValue', 'iconTint'])
export const PreviewConfigKeys = same(['previewType', 'previewSize', 'isResizeAnimated', 'borderRadius', 'backgroundColor', 'preferredCommitStyle']), MenuActionKeys = same(['actionKey', 'actionTitle', 'icon', 'menuState', 'menuAttributes', 'discoverabilityTitle']), MenuConfigKeys = same(['menuTitle', 'menuOptions', 'icon', 'menuItems'])
export const IOS_VERSION = 26, IS_PLATFORM_IOS = true, LIB_ENV = { isContextMenuButtonSupported: true, isContextMenuViewSupported: true, shouldEnableLogging: false, shouldEnableDetachedView: true }
export const ContextMenuViewContext = createContext({}), ContextMenuButtonContext = createContext({})
export const useMenuContext = () => useContext(ContextMenuViewContext), useMenuButtonContext = () => useContext(ContextMenuButtonContext)
export const WrapperView = View

/** An icon by any of the ways there are to describe one. */
function iconOf(icon) {
  const type = icon?.type ?? icon?.iconType, value = icon?.imageValue ?? icon?.iconValue, { tint, renderingMode, cornerRadius } = icon?.imageOptions ?? {}, color = cssColor(tint ?? icon?.iconTint)
  if (/SYSTEM$/.test(type)) {
    const { systemName = value, pointSize = 17, weight, scale, hierarchicalColor, paletteColors } = typeof value === 'object' ? value : {}
    return symbolFor(systemName) ? <Icon name={systemName} size={pointSize} weight={weight} scale={scale} type={paletteColors ? 'palette' : hierarchicalColor ? 'hierarchical' : undefined} colors={paletteColors?.map(one => cssColor(one))} color={cssColor(hierarchicalColor) ?? color} /> : undefined
  }
  const uri = /REQUIRE$|URL$/.test(type) && (value?.uri ?? value?.url)
  if (uri) return renderingMode === 'alwaysTemplate' || (color && renderingMode !== 'alwaysOriginal') ? <i style={{ width: 20, height: 20, background: color ?? 'currentColor', mask: `url("${uri}") center/contain no-repeat`, WebkitMask: `url("${uri}") center/contain no-repeat` }} /> : <img src={uri} alt="" style={{ borderRadius: cornerRadius }} />
  if (/RECT$|GRADIENT$/.test(type)) { const { width = 20, height = 20, borderRadius, fillColor, colors } = value; return <i style={{ width, height, borderRadius, maxWidth: 24, maxHeight: 24, background: colors ? `linear-gradient(${colors.map(one => cssColor(one)).join()})` : cssColor(fillColor) }} /> }
}

function useMenu({ menuConfig, onPressMenuItem, onRequestDeferredElement, isContextMenuEnabled = true, onMenuWillShow, onMenuWillHide, onMenuWillCancel, onMenuDidShow, onMenuDidHide, onMenuDidCancel, ...props }, ref) {
  const host = useRef(), [late, setLate] = useState({}), asked = useRef({}), isChosen = useRef(false), [isMenuVisible, setVisible] = useState(false), tell = (on, native = {}) => on?.({ nativeEvent: native, stopPropagation() {}, persist() {} })
  const provideDeferredElements = async (id, items) => setLate(now => ({ ...now, [id]: items }))
  const methods = useMemo(() => ({ dismissMenu: async () => host.current.hide(), presentMenu: async () => host.current.show(), provideDeferredElements, showAuxiliaryPreviewAsPopover: async () => {} }), [])
  useImperativeHandle(ref, () => Object.assign(host.current, methods))
  const linesOf = items => (items ?? []).flatMap(item => {
    if (item.type === 'deferred') {
      if (late[item.deferredID]) return linesOf(late[item.deferredID])
      if (!asked.current[item.deferredID]) { asked.current[item.deferredID] = true; setTimeout(() => onRequestDeferredElement?.(item.deferredID, items => provideDeferredElements(item.deferredID, items))) }
      return { title: 'Loading…', icon: <Spinner size={18} />, disabled: true }
    }
    const { menuAttributes = [], menuOptions = [], menuItems, menuPreferredElementSize } = item, icon = iconOf(item.icon)
    if (menuAttributes?.includes('hidden')) return []
    const line = { icon, disabled: menuAttributes.includes('disabled'), destructive: menuAttributes.includes('destructive') || menuOptions.includes('destructive') }
    if (menuItems || item.menuTitle !== undefined) return { ...line, title: item.menuTitle, subtitle: item.menuSubtitle, items: linesOf(menuItems), inline: menuOptions.includes('displayInline'), strip: /small|medium/.test(menuPreferredElementSize) }
    return { ...line, title: item.actionTitle, subtitle: item.actionSubtitle ?? item.discoverabilityTitle, isOn: item.menuState === 'on' ? true : item.menuState === 'mixed' ? 'mixed' : undefined, keepsOpen: menuAttributes.includes('keepsMenuPresented'), onPress: () => { isChosen.current = true; tell(onPressMenuItem, item) } }
  })
  return {
    isMenuVisible, methods, rest: {
      ...props, ref: host, items: () => linesOf(menuConfig?.menuItems), title: menuConfig?.menuTitle || undefined, disabled: !isContextMenuEnabled,
      onOpen: () => { isChosen.current = false; asked.current = {}; setLate({}); setVisible(true); tell(onMenuWillShow) }, onOpened: () => tell(onMenuDidShow),
      onClose: () => { setVisible(false); tell(onMenuWillHide) }, onClosed: () => { tell(onMenuDidHide); setTimeout(() => { if (!isChosen.current) { tell(onMenuWillCancel); tell(onMenuDidCancel) } }) },
    },
  }
}

export const ContextMenuButton = forwardRef(function ContextMenuButton({ isMenuPrimaryAction = false, useActionSheetFallback, ...props }, ref) {
  const { isMenuVisible, methods, rest } = useMenu(props, ref)
  return <ContextMenuButtonContext.Provider value={{ isMenuVisible, getRefToContextMenuButton: () => methods }}><MenuHost {...rest} waits={!isMenuPrimaryAction} /></ContextMenuButtonContext.Provider>
})
export const ContextMenuView = forwardRef(function ContextMenuView({ previewConfig = {}, auxiliaryPreviewConfig: config = {}, isAuxiliaryPreviewEnabled = true, renderPreview, renderAuxiliaryPreview, renderAuxillaryPreview = renderAuxiliaryPreview, onPressMenuPreview, onMenuAuxiliaryPreviewWillShow, onMenuAuxiliaryPreviewDidShow, lazyPreview, useActionSheetFallback, shouldUseDiscoverabilityTitleAsFallbackValueForSubtitle, shouldWaitForMenuToHideBeforeFiringOnPressMenuItem, shouldEnableAggressiveCleanup, shouldCleanupOnComponentWillUnmountForMenuPreview, shouldCleanupOnComponentWillUnmountForAuxPreview, shouldPreventLongPressGestureFromPropagating, debugShouldEnableLogging, ...props }, ref) {
  const { isMenuVisible, methods, rest } = useMenu(props, ref), hasOther = renderAuxillaryPreview && isAuxiliaryPreviewEnabled
  const size = value => (typeof value === 'object' ? value?.value ?? value?.constant : value), told = { nativeEvent: { size: { width: 0, height: 0 }, menuHasItems: true, menuItemsPlacement: 'bottom', previewPosition: 'top', isAuxiliaryPreviewAttachedToTop: true } }
  const align = { left: 'Leading', targetLeading: 'Leading', right: 'Trailing', targetTrailing: 'Trailing', center: 'Center', targetCenter: 'Center', stretch: 'Leading', stretchTarget: 'Leading' }[config?.alignmentHorizontal ?? config?.horizontalAlignment] ?? 'Trailing'
  return (
    <ContextMenuViewContext.Provider value={{ isMenuVisible, getRefToContextMenuView: () => methods }}>
      <MenuHost {...rest} isLong radius={previewConfig?.borderRadius} preview={renderPreview ? () => <div style={{ display: 'flex', flexDirection: 'column', background: cssColor(previewConfig?.backgroundColor), width: previewConfig?.previewSize === 'STRETCH' ? 370 : undefined }}>{renderPreview()}</div> : undefined}
        onPreview={onPressMenuPreview && (() => onPressMenuPreview({ nativeEvent: {}, stopPropagation() {}, persist() {} }))} onOpen={() => { rest.onOpen(); if (hasOther) onMenuAuxiliaryPreviewWillShow?.(told) }} onOpened={() => { rest.onOpened(); if (hasOther) onMenuAuxiliaryPreviewDidShow?.(told) }}
        beside={hasOther && isMenuVisible ? { child: renderAuxillaryPreview(), gap: config?.marginPreview, align, width: size(config?.width), height: size(config?.height) } : undefined} />
    </ContextMenuViewContext.Provider>
  )
})
