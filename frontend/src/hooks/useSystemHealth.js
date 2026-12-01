import { useCallback, useEffect, useRef, useState } from 'react'
import { getSystemHealth } from '../services/healthService'

/*
  Loads /health once on mount and exposes refresh().
  health === null means "loading".

  requestIdRef guards against a race: if the user clicks "Check again" twice quickly,
  only the LATEST response is allowed to update the screen.
*/
export function useSystemHealth() {
  const [health, setHealth] = useState(null)
  const requestIdRef = useRef(0)

  const refresh = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setHealth(null)
    const result = await getSystemHealth()
    if (requestId === requestIdRef.current) setHealth(result)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { health, loading: health === null, refresh }
}
