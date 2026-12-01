import { useEffect, useState } from 'react'

/*
  Returns `value`, but only after it has stopped changing for `delay` ms.
  Used for search boxes: typing "react" sends ONE request, not five (r, re, rea, reac, react).
*/
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer) // a new keystroke cancels the previous timer
  }, [value, delay])
  return debounced
}
