import { useState } from 'react'
import Animated from './Animated'

export default initial => useState(() => new Animated.Value(initial))[0]
