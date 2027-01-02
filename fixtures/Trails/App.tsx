import { useEffect, useState } from 'react'
import { NativeModules, Platform, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
// @ts-expect-error found by metro.config.js
import { greeting } from 'greeting'

export default function App() {
  const [steps, setSteps] = useState<unknown>('waiting'), { major, minor } = Platform.constants.reactNativeVersion
  useEffect(() => { NativeModules.StepCounter.today().then(setSteps, String) }, [])
  // The test reads this in the browser's console.
  const line = `${Platform.OS}, React Native ${major}.${minor}, ${greeting}, steps: ${steps}`
  useEffect(() => console.log(line), [line])
  return <SafeAreaProvider>
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.title}>Trails</Text>
        <Text>{line}</Text>
      </View>
    </SafeAreaView>
  </SafeAreaProvider>
}

const styles = StyleSheet.create({ screen: { flex: 1, justifyContent: 'center', padding: 24 }, card: { gap: 12 }, title: { fontSize: 28, fontWeight: '700' } })
