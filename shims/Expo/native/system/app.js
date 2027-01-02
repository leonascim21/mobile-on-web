// The app itself, as iOS shows it: its name and its icon.
import { Image } from 'react-native'
import { config, icon } from '../../about'

export const name = config.ios.infoPlist?.CFBundleDisplayName ?? config.name ?? 'App'
export const Icon = ({ size = 38 }) => (icon ? <Image source={icon} style={{ width: size, height: size, borderRadius: size * 0.235 }} />
  : <span style={{ width: size, height: size, borderRadius: size * 0.235, background: 'linear-gradient(#8e8e93, #636366)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: size * 0.5 }}>{name[0]}</span>)
