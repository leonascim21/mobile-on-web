import StyleSheet from 'real:react-native-web/dist/exports/StyleSheet'

// As thin as an iPhone draws it. What the browser can't draw gets a bit thicker in `inside/style`.
StyleSheet.hairlineWidth = 1 / 3
StyleSheet.setStyleAttributePreprocessor ??= () => {}
export default StyleSheet
