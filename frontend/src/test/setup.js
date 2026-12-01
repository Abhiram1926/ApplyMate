// Adds matchers like expect(element).toBeInTheDocument() to Vitest.
import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Pages are lazy-loaded; the first import of a page in a test run can take over 1 s.
configure({ asyncUtilTimeout: 5000 })

// jsdom (the fake browser used in tests) has no ResizeObserver, which Recharts'
// ResponsiveContainer needs. A do-nothing stand-in is enough for tests.
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
