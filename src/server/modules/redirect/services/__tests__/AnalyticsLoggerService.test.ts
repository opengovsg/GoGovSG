import type { Mock } from 'vitest'
import * as analytics from '../../ga'

// vi.spyOn cannot redefine `generateCookie` directly: it's a named export
// compiled to a non-configurable property (true ESM namespace semantics).
// Wrapping it in vi.fn(actual) via vi.mock keeps the real
// implementation while staying spy-trackable.
vi.mock('../../ga', async () => {
  const actual = await vi.importActual('../../ga')
  return {
    ...actual,
    generateCookie: vi.fn(actual.generateCookie),
  }
})

describe('AnalyticsLoggerService', async () => {
  const gaTrackingId = 'UA-000000-2'

  afterAll(vi.resetModules)

  describe('with no gaTrackingId', async () => {
    const fetch = vi.fn()
    const generateCookie = analytics.generateCookie as Mock

    vi.resetModules()
    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      gaTrackingId: null,
    }))
    vi.doMock('cross-fetch', () => ({ default: fetch }))

    const { default: AnalyticsLoggerService } =
      await import('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    it('does not call GA', async () => {
      service.logRedirectAnalytics({})
      expect(fetch).not.toHaveBeenCalled()
    })

    it('does not generate cookie', async () => {
      expect(service.generateCookie()).toBeFalsy()
      expect(generateCookie).not.toHaveBeenCalled()
    })
  })

  describe('logRedirectAnalytics', async () => {
    const fetch = vi.fn()
    const logger = { error: vi.fn() }

    vi.resetModules()
    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger,
      gaTrackingId,
    }))
    vi.doMock('cross-fetch', () => ({ default: fetch }))

    const { default: AnalyticsLoggerService } =
      await import('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    beforeEach(fetch.mockReset)

    it('submits via fetch', async () => {
      fetch.mockResolvedValue({ ok: true })
      const pageViewHit = { foo: 'bar' }
      service.logRedirectAnalytics(pageViewHit)
      expect(fetch).toHaveBeenCalledWith(
        'https://www.google-analytics.com/collect',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(pageViewHit),
        },
      )
      expect(logger.error).not.toHaveBeenCalled()
    })

    it('logs on error', async () => {
      const then = vi.fn()
      fetch.mockReturnValue({ then })
      then.mockImplementation((callback) =>
        callback({
          ok: false,
          statusText: 'statusText',
          body: 'body',
        }),
      )

      const pageViewHit = { foo: 'bar' }
      service.logRedirectAnalytics(pageViewHit)
      expect(fetch).toHaveBeenCalledWith(
        'https://www.google-analytics.com/collect',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(pageViewHit),
        },
      )
      expect(logger.error).toHaveBeenCalled()
    })
  })

  describe('generateCookie', async () => {
    vi.resetModules()
    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: () => {},
      gaTrackingId,
    }))

    const { default: AnalyticsLoggerService } =
      await import('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    it('returns nothing if gaClientId is set', async () => {
      expect(service.generateCookie('gaClientId=12345')).toBeNull()
    })

    it('returns a new cookie if gaClientId not set', async () => {
      expect(service.generateCookie('foo=bar')).toStrictEqual([
        'gaClientId',
        expect.any(String),
        {
          maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year expiry
        },
      ])
    })

    it('returns a new cookie if no cookie set', async () => {
      expect(service.generateCookie()).toStrictEqual([
        'gaClientId',
        expect.any(String),
        {
          maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year expiry
        },
      ])
    })
  })
})
