import { RedirectType } from '../..'
import { NotFoundError } from '../../../../util/error'
import { RedirectService } from '../RedirectService'

const ogUrl = 'https://go.gov.sg'

// Mock the config module
vi.mock('../../../../config', async () => {
  return {
    ...(await import('../../../../../../../test/server/config')).configMock,
    logger: {
      warn: vi.fn(),
      error: vi.fn(),
    },
    ogUrl: 'https://go.gov.sg',
    safeBrowsingKey: 'test-safe-browsing-api-key',
  }
})

const { logger: mockLogger, safeBrowsingKey: mockSafeBrowsingKey } =
  await import('../../../../config')

// Mock dependencies
const mockUrlRepository = {
  getLongUrl: vi.fn(),
  updateSafeBrowsingExpiry: vi.fn(),
  deactivateShortUrl: vi.fn(),
  findByShortUrlWithTotalClicks: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  isShortUrlAvailable: vi.fn(),
  rawDirectorySearch: vi.fn(),
  bulkCreate: vi.fn(),
}

const mockCrawlerCheckService = {
  isCrawler: vi.fn(),
}

const mockCookieArrayReducerService = {
  userHasVisitedShortlink: vi.fn(),
  writeShortlinkToCookie: vi.fn(),
}

const mockLinkStatisticsService = {
  updateLinkStatistics: vi.fn(),
  getLinkStatistics: vi.fn(),
}

const mockUrlThreatScanService = {
  isThreat: vi.fn(),
  isThreatBulk: vi.fn(),
}

const mockUrlManagementService = {
  bulkCreate: vi.fn(),
  createUrl: vi.fn(),
  updateUrl: vi.fn(),
  changeOwnership: vi.fn(),
  getUrlsWithConditions: vi.fn(),
  deactivateMaliciousShortUrl: vi.fn(),
}

// Create service instance with mocked dependencies
const service = new RedirectService(
  mockUrlRepository,
  mockCrawlerCheckService,
  mockCookieArrayReducerService,
  mockLinkStatisticsService,
  mockUrlThreatScanService,
  mockUrlManagementService,
)

describe('RedirectService', async () => {
  describe('RedirectService', async () => {
    beforeEach(async () => {
      vi.clearAllMocks()

      // Setup default mock returns after clearing
      mockUrlRepository.getLongUrl.mockResolvedValue('https://example.com')
      mockCrawlerCheckService.isCrawler.mockReturnValue(false)
      mockCookieArrayReducerService.userHasVisitedShortlink.mockReturnValue(
        false,
      )
      mockCookieArrayReducerService.writeShortlinkToCookie.mockReturnValue([
        'test',
      ])
    })

    afterAll(vi.resetModules)

    describe('redirectFor', async () => {
      it.skip('should throw NotFoundError for invalid shortUrl', () => {})
      it.skip('should throw NotFoundError for non-existent shortUrl', () => {})

      it('should allow direct redirect for exact ogUrl match when user has not visited before', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          ogUrl,
        )

        expect(result.redirectType).toBe(RedirectType.Direct)
      })

      it('should allow direct redirect for ogUrl with path when user has not visited before', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          `${ogUrl}/some-path`,
        )

        expect(result.redirectType).toBe(RedirectType.Direct)
      })

      it('should allow direct redirect for ogUrl with query params when user has not visited before', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          `${ogUrl}?param=value`,
        )

        expect(result.redirectType).toBe(RedirectType.Direct)
      })

      it('should show transition page for ogUrl with different protocol when user has not visited before', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          'http://go.gov.sg', // different protocol
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      it('should NOT allow transition page bypass for malicious domain that starts with ogUrl', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          `${ogUrl}.malicious.com`,
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      it('should NOT allow transition page bypass for subdomain of ogUrl', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          'https://staging.go.gov.sg',
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      it('should NOT allow transition page bypass for domain containing ogUrl', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          'https://staging.go.gov.sg.malicious.com',
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      it('should NOT allow transition page bypass for completely different domain', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          'https://malicious.com',
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      it('should NOT allow transition page bypass for invalid referrer URL', async () => {
        const result = await service.redirectFor(
          'test',
          undefined,
          'Mozilla/5.0',
          'not-a-valid-url',
        )

        expect(result.redirectType).toBe(RedirectType.TransitionPage)
      })

      // TODO: not a regression, but to consider if we want to fix this
      it('should allow direct redirect when user has visited the shortlink before, even from malicious site', async () => {
        // Mock that user has visited this shortlink before
        mockCookieArrayReducerService.userHasVisitedShortlink.mockReturnValue(
          true,
        )

        const result = await service.redirectFor(
          'test',
          ['test'], // past visits include this shortlink
          'Mozilla/5.0',
          'https://malicious.com', // even from malicious site
        )

        expect(result.redirectType).toBe(RedirectType.Direct)
      })

      it('should allow direct redirect when user has visited the shortlink before, even from trusted page', async () => {
        // Mock that user has visited this shortlink before
        mockCookieArrayReducerService.userHasVisitedShortlink.mockReturnValue(
          true,
        )

        const result = await service.redirectFor(
          'test',
          ['test'], // past visits include this shortlink
          'Mozilla/5.0',
          ogUrl, // from trusted page
        )

        expect(result.redirectType).toBe(RedirectType.Direct)
      })

      it('should throw NotFoundError if the longUrl is malicious and the safe browsing result is expired', async () => {
        // Arrange
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: 'https://malicious.com',
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() - 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockResolvedValue(true)

        // Act & Assert
        await expect(
          service.redirectFor('shortUrl', undefined, '', ''),
        ).rejects.toThrow(NotFoundError)
      })

      it('should not throw NotFoundError if the longUrl is malicious but the safe browsing result is not expired', async () => {
        // Arrange
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: 'https://malicious.com',
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() + 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockResolvedValue(true)

        // Act & Assert
        await expect(
          service.redirectFor('shortUrl', undefined, '', ''),
        ).resolves.not.toThrow(NotFoundError)
      })

      it('should still propagate the error and not allow the redirect if deactivating a confirmed-malicious link fails', async () => {
        // Arrange: a real threat IS detected (isThreat resolves, doesn't throw),
        // but deactivating the link afterwards fails. This must not be treated
        // as a mere "scan failure" that fails open.
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: 'https://malicious.com',
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() - 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockResolvedValue(true)
        mockUrlManagementService.deactivateMaliciousShortUrl.mockRejectedValue(
          new Error('database unavailable'),
        )

        // Act & Assert
        await expect(
          service.redirectFor('shortUrl', undefined, '', ''),
        ).rejects.toThrow('database unavailable')
        expect(
          mockUrlRepository.updateSafeBrowsingExpiry,
        ).not.toHaveBeenCalled()
      })

      it('should not leak the Safe Browsing API key into logs when the scan fails with a network error', async () => {
        // Arrange: simulate the FetchError node-fetch/cross-fetch throws on a
        // network-level failure, which embeds the full request URL --
        // including the API key query param -- in its message.
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: 'https://example.com',
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() - 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockRejectedValue(
          new Error(
            `request to https://webrisk.googleapis.com/v1/uris:search?key=${mockSafeBrowsingKey}&threatTypes=MALWARE failed, reason: getaddrinfo ENOTFOUND webrisk.googleapis.com`,
          ),
        )

        // Act
        await service.redirectFor('shortUrl', undefined, '', '')

        // Assert: the API key must never appear in any logged message
        const loggedMessages: string[] = [
          ...mockLogger.error.mock.calls,
          ...mockLogger.warn.mock.calls,
        ].reduce((acc, call) => acc.concat(call), [])
        expect(
          loggedMessages.some((message: string) =>
            message.includes(mockSafeBrowsingKey),
          ),
        ).toBe(false)
      })

      it('should allow the redirect and not update the safe browsing expiry when the threat scan itself fails (e.g. Web Risk API outage)', async () => {
        // Arrange
        const mockShortUrl = 'short'
        const mockLongUrl = 'https://example.com'
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: mockLongUrl,
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() - 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockRejectedValue(
          new Error('Safe Browsing failure: Bad Gateway'),
        )

        // Act
        const result = await service.redirectFor(
          mockShortUrl,
          undefined,
          'Mozilla/5.0',
          '',
        )

        // Assert: redirect still succeeds instead of surfacing the scan error
        expect(result.longUrl).toBe(mockLongUrl)
        expect(
          mockUrlRepository.updateSafeBrowsingExpiry,
        ).not.toHaveBeenCalled()
        expect(
          mockUrlManagementService.deactivateMaliciousShortUrl,
        ).not.toHaveBeenCalled()
      })

      it('should update the safe browsing expiry if the longUrl is not malicious', async () => {
        // Arrange
        const mockShortUrl = 'short'
        const mockLongUrl = 'https://safe.com'
        mockUrlRepository.getLongUrl.mockResolvedValue({
          longUrl: mockLongUrl,
          isFile: false,
          safeBrowsingExpiry: new Date(Date.now() - 1000).toISOString(),
        })
        mockUrlThreatScanService.isThreat.mockResolvedValue(false)

        // Act
        await service.redirectFor(mockShortUrl, undefined, '', '')

        // Assert
        expect(mockUrlRepository.updateSafeBrowsingExpiry).toHaveBeenCalledWith(
          mockShortUrl,
          expect.any(Date),
        )
      })
    })
  })
})
