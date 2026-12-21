/* eslint-disable node/global-require */
import * as analytics from '../../ga'

// jest.spyOn cannot redefine `generateCookie` directly: it's a named export
// compiled to a non-configurable property (true ESM namespace semantics).
// Wrapping it in jest.fn(actual) via jest.mock keeps the real
// implementation while staying spy-trackable.
jest.mock('../../ga', () => {
  const actual = jest.requireActual('../../ga')
  return {
    ...actual,
    generateCookie: jest.fn(actual.generateCookie),
  }
})

describe('AnalyticsLoggerService', () => {
  const gaTrackingId = 'UA-000000-2'

  const realFetch = global.fetch
  afterAll(() => {
    global.fetch = realFetch
    jest.resetModules()
  })

  describe('with no gaTrackingId', () => {
    const fetch = jest.fn()
    const generateCookie = analytics.generateCookie as jest.Mock

    jest.resetModules()
    jest.mock('../../../../config', () => ({
      logger: console,
      gaTrackingId: null,
    }))
    beforeEach(() => {
      global.fetch = fetch
    })

    const {
      default: AnalyticsLoggerService,
    } = require('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    it('does not call GA', () => {
      service.logRedirectAnalytics({})
      expect(fetch).not.toHaveBeenCalled()
    })

    it('does not generate cookie', () => {
      expect(service.generateCookie()).toBeFalsy()
      expect(generateCookie).not.toHaveBeenCalled()
    })
  })

  describe('logRedirectAnalytics', () => {
    const fetch = jest.fn()
    const logger = { error: jest.fn() }

    jest.resetModules()
    jest.mock('../../../../config', () => ({
      logger,
      gaTrackingId,
    }))
    beforeEach(() => {
      global.fetch = fetch
    })

    const {
      default: AnalyticsLoggerService,
    } = require('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    beforeEach(fetch.mockReset)

    it('submits via fetch', () => {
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

    it('logs on error', () => {
      const then = jest.fn()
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

  describe('generateCookie', () => {
    jest.resetModules()
    jest.mock('../../../../config', () => ({
      logger: () => {},
      gaTrackingId,
    }))

    const {
      default: AnalyticsLoggerService,
    } = require('../AnalyticsLoggerService')
    const service = new AnalyticsLoggerService()

    it('returns nothing if gaClientId is set', () => {
      expect(service.generateCookie('gaClientId=12345')).toBeNull()
    })

    it('returns a new cookie if gaClientId not set', () => {
      expect(service.generateCookie('foo=bar')).toStrictEqual([
        'gaClientId',
        expect.any(String),
        {
          maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year expiry
        },
      ])
    })

    it('returns a new cookie if no cookie set', () => {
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
