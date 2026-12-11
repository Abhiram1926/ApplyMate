import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiClient from './apiClient'
import { isLostResponse, runAnalysis, sendChatMessage, withAIResilience } from './aiService'
import { TEMPORARY_PROBLEM, getErrorMessage } from '../utils/apiError'

vi.mock('./apiClient', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

// What axios gives us when no readable response arrived (e.g. Vercel cut the function off).
const lost = () => Object.assign(new Error('Network Error'), { request: {}, response: undefined })
const apiError = (status, message) => Object.assign(new Error('API error'), { request: {}, response: { status, data: { error: { code: 'x', message } } } })

beforeEach(() => vi.clearAllMocks())

describe('isLostResponse', () => {
  it('recognises a missing response and a bare gateway error, but not our own errors or timeouts', () => {
    expect(isLostResponse(lost())).toBe(true)
    expect(isLostResponse({ request: {}, response: { status: 504, data: 'An error occurred' } })).toBe(true)
    expect(isLostResponse(apiError(503, 'The AI service is busy.'))).toBe(false) // our JSON error: show it as is
    expect(isLostResponse({ code: 'ECONNABORTED', request: {} })).toBe(false)
  })
})

describe('AI calls when the response gets lost', () => {
  it('retries an analysis once and returns the result', async () => {
    apiClient.post.mockRejectedValueOnce(lost()).mockResolvedValueOnce({ data: { id: 'r1' } })
    const result = await runAnalysis('resume_analysis', { resumeId: 'res', jobDescription: 'x'.repeat(60) })
    expect(result).toEqual({ id: 'r1' })
    expect(apiClient.post).toHaveBeenCalledTimes(2)
  })

  it("says the AI didn't finish (not 'cannot reach the server') when the API is up", async () => {
    apiClient.post.mockRejectedValue(lost())
    apiClient.get.mockResolvedValue({ data: { status: 'ok' } })
    const error = await withAIResilience(() => apiClient.post('/ai/x'), { retry: true, retryDelayMs: 0 }).catch((e) => e)
    expect(apiClient.post).toHaveBeenCalledTimes(2)
    expect(getErrorMessage(error)).toMatch(/AI didn't finish/)
  })

  it('shows the friendly temporary-problem message when the API really is down', async () => {
    apiClient.post.mockRejectedValue(lost())
    apiClient.get.mockRejectedValue(lost())
    const error = await withAIResilience(() => apiClient.post('/ai/x'), { retryDelayMs: 0 }).catch((e) => e)
    expect(getErrorMessage(error)).toBe(TEMPORARY_PROBLEM)
  })

  it('never retries a chat message (it would be sent twice)', async () => {
    apiClient.post.mockRejectedValue(lost())
    apiClient.get.mockResolvedValue({ data: { status: 'ok' } })
    const error = await sendChatMessage({ message: 'Hi' }).catch((e) => e)
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(getErrorMessage(error)).toMatch(/AI didn't finish/)
  })

  it('passes normal API errors straight through', async () => {
    apiClient.post.mockRejectedValue(apiError(429, 'Daily AI budget reached.'))
    const error = await withAIResilience(() => apiClient.post('/ai/x'), { retry: true, retryDelayMs: 0 }).catch((e) => e)
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(getErrorMessage(error)).toBe('Daily AI budget reached.')
  })
})
