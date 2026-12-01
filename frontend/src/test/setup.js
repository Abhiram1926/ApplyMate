// Adds matchers like expect(element).toBeInTheDocument() to Vitest.
import '@testing-library/jest-dom/vitest'

// jsdom (the fake browser used in tests) has no ResizeObserver, which Recharts'
// ResponsiveContainer needs. A do-nothing stand-in is enough for tests.
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
