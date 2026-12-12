import { useEffect, useState } from 'react'

export function useSlowOperation(active: boolean, delay = 8_000) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => setSlow(true), delay)
    return () => {
      window.clearTimeout(timer)
      setSlow(false)
    }
  }, [active, delay])
  return active && slow
}
