import { useCallback, useEffect, useRef, useState } from 'react'

/*
  Load data from the API and track loading / error state.

    const { data, loading, error, reload, setData } = useApiQuery(
      () => listApplications({ search, page }),
      [search, page],          // re-fetch when these change
    )

  - Stale responses are ignored: if the user types fast, only the LATEST request's
    answer is shown (the requestId check).
  - reload({ silent: true }) refreshes without showing the loading spinner again.
  - setData lets a page update the list immediately after a change (optimistic UI).
*/
export function useApiQuery(fetcher, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const requestIdRef = useRef(0)
  const fetcherRef = useRef(fetcher)

  useEffect(() => {
    fetcherRef.current = fetcher // always call the newest fetcher (it closes over the newest filters)
  })

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestIdRef.current
    if (!silent) setState((current) => ({ ...current, loading: true, error: null }))
    try {
      const data = await fetcherRef.current()
      if (requestId === requestIdRef.current) setState({ data, error: null, loading: false })
    } catch (error) {
      if (requestId === requestIdRef.current) setState((current) => ({ data: current.data, error, loading: false }))
    }
  }, [])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller decides when to re-fetch
  }, deps)

  const setData = useCallback((updater) => {
    setState((current) => ({ ...current, data: typeof updater === 'function' ? updater(current.data) : updater }))
  }, [])

  return { ...state, reload: load, setData }
}
