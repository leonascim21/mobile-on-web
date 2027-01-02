import { AppRegistry } from 'react-native'
import App from './App'
import { name } from './app.json'

AppRegistry.registerComponent('Share', () => () => null)
AppRegistry.registerComponent(name, () => App)
