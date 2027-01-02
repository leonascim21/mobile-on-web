import Constants from 'expo-constants'
import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
// @ts-expect-error made by metro.config.js
import { greeting } from 'virtual-greeting'
import settings from './app.json'
import { platform } from './src/where'

const key = process.env.EXPO_PUBLIC_MAPS_KEY

export default function App() {
  const [count, setCount] = useState(0), [answer, setAnswer] = useState('waiting')
  useEffect(() => { fetch('https://api.example.com/parks?key=' + key).then(one => one.json()).then(one => setAnswer(one.name), error => setAnswer(String(error))) }, [])
  // The test reads this in the browser's console.
  const line = `${Constants.expoConfig?.name} ${settings.expo.version} in ${Constants.expoConfig?.extra?.city}, ${Platform.OS}, ${platform}, ${greeting}, ${answer}`
  useEffect(() => console.log(line), [line])
  // A key that the visitor presses.
  const field = useRef<any>(null), [typed, setTyped] = useState('')
  useEffect(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field.current), 'value')!.set!.call(field.current, 'park')
    field.current.dispatchEvent(new Event('input', { bubbles: true }))
  }, [])
  useEffect(() => { if (typed) console.log(`typed ${typed}`) }, [typed])
  return <View style={styles.screen}>
    <Text style={styles.title}>{greeting}</Text>
    <Text>{line}</Text>
    <TextInput ref={field} placeholder="Search" onChange={event => setTyped(event.nativeEvent.text)} />
    <Pressable onPress={() => { Haptics.selectionAsync(); setCount(count + 1) }}><Text>Tapped {count}</Text></Pressable>
  </View>
}

const styles = StyleSheet.create({ screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }, title: { fontSize: 28, fontWeight: '700' } })
