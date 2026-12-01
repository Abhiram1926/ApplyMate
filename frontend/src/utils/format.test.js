import { formatDate, formatFileSize, formatSalaryRange, parseDateOnly } from './format'

describe('format helpers', () => {
  it('parses date-only strings in local time (no off-by-one day)', () => {
    const date = parseDateOnly('2026-11-20')
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 10, 20])
    expect(formatDate('2026-11-20', { day: 'numeric' })).toBe('20')
  })

  it('shows a dash for missing values', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatSalaryRange(null, null, 'INR')).toBe('-')
  })

  it('formats salary ranges', () => {
    expect(formatSalaryRange(50000, 70000, 'USD')).toMatch(/50,000.*70,000/)
    expect(formatSalaryRange(50000, null, null)).toMatch(/^From 50,000/)
    expect(formatSalaryRange(null, 9, 'ZZZ')).toMatch(/Up to/)
  })

  it('formats file sizes', () => {
    expect(formatFileSize(500)).toBe('500 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe('3.5 MB')
  })
})
