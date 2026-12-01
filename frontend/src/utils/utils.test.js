import { cn } from './cn'
import { isValidEmail, rules, validate } from './validation'
import { nextSort, sortRows } from './sorting'
import { getStatusMeta } from './applicationStatus'

describe('cn', () => {
  it('joins truthy classes and skips falsy ones', () => {
    expect(cn('a', false && 'b', undefined, null, 'c')).toBe('a c')
  })
})

describe('validation', () => {
  const schema = {
    email: [rules.required('Email is required'), rules.email('Invalid email')],
    name: [rules.minLength(2, 'Too short')],
  }

  it('returns no errors for valid values', () => {
    expect(validate({ email: 'dev@example.com', name: 'Al' }, schema)).toEqual({})
  })

  it('reports only the first failing rule per field', () => {
    expect(validate({ email: '   ', name: '' }, schema)).toEqual({ email: 'Email is required' })
  })

  it('rejects malformed emails', () => {
    expect(validate({ email: 'not-an-email' }, schema).email).toBe('Invalid email')
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
  })

  it('optional rules pass on blank values', () => {
    expect(validate({ email: 'a@b.co', name: '' }, schema)).toEqual({})
    expect(validate({ email: 'a@b.co', name: 'A' }, schema)).toEqual({ name: 'Too short' })
  })
})

describe('sorting', () => {
  const rows = [
    { id: 1, company: 'beta', appliedOn: '2026-11-02' },
    { id: 2, company: 'Alpha', appliedOn: null },
    { id: 3, company: 'gamma', appliedOn: '2026-10-15' },
  ]

  it('nextSort starts ascending and toggles on the same column', () => {
    expect(nextSort(undefined, 'company')).toEqual({ key: 'company', direction: 'asc' })
    expect(nextSort({ key: 'company', direction: 'asc' }, 'company')).toEqual({ key: 'company', direction: 'desc' })
    expect(nextSort({ key: 'company', direction: 'desc' }, 'role')).toEqual({ key: 'role', direction: 'asc' })
  })

  it('sorts case-insensitively without mutating the input', () => {
    const sorted = sortRows(rows, { key: 'company', direction: 'asc' })
    expect(sorted.map((row) => row.id)).toEqual([2, 1, 3])
    expect(rows.map((row) => row.id)).toEqual([1, 2, 3])
  })

  it('sorts dates descending and keeps empty values last', () => {
    const sorted = sortRows(rows, { key: 'appliedOn', direction: 'desc' })
    expect(sorted.map((row) => row.id)).toEqual([1, 3, 2])
  })
})

describe('getStatusMeta', () => {
  it('returns label and tone for known statuses and a neutral fallback', () => {
    expect(getStatusMeta('offer')).toMatchObject({ label: 'Offer', tone: 'success' })
    expect(getStatusMeta('mystery')).toMatchObject({ label: 'mystery', tone: 'neutral' })
  })
})
