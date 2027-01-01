import { useSyncExternalStore } from 'react'
import { getSound, subscribeSound } from './sfx'

export const useSound = () => useSyncExternalStore(subscribeSound, getSound)
