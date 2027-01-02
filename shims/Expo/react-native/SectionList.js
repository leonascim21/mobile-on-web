import SectionList from 'real:react-native-web/dist/exports/SectionList'

// On an iPhone its headers stick, unless an app says otherwise. A class as the real one, because packages change what it can do.
export default class extends SectionList {
  static defaultProps = { ...SectionList.defaultProps, stickySectionHeadersEnabled: true }
  static displayName = 'SectionList'
}
