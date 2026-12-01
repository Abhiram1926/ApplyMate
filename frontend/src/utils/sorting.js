/*
  Sorting helpers for tables.

  A "sort" object looks like: { key: 'appliedOn', direction: 'asc' | 'desc' }
*/

// Clicking a column: new column -> ascending; same column -> flip direction.
export function nextSort(currentSort, key) {
  if (!currentSort || currentSort.key !== key) return { key, direction: 'asc' }
  return { key, direction: currentSort.direction === 'asc' ? 'desc' : 'asc' }
}

// Client-side sort. Returns a NEW array (never mutate React state in place).
// Empty values always go last. ISO dates ('2026-11-18') sort correctly as strings.
export function sortRows(rows, sort) {
  if (!sort?.key) return rows
  const factor = sort.direction === 'desc' ? -1 : 1

  return [...rows].sort((a, b) => {
    const first = a[sort.key]
    const second = b[sort.key]
    if (first == null && second == null) return 0
    if (first == null) return 1
    if (second == null) return -1
    if (typeof first === 'number' && typeof second === 'number') return (first - second) * factor
    return String(first).localeCompare(String(second), undefined, { numeric: true, sensitivity: 'base' }) * factor
  })
}
