describe('SafeBrowsingService', async () => {
  const get = vi.fn()
  const set = vi.fn()
  const mockFetch = vi.fn()

  const url = 'https://google.com'

  afterAll(vi.resetModules)

  describe('isThreat, without safeBrowsingKey', async () => {
    vi.resetModules()
    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: '',
    }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })

    it('always returns false', async () => {
      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).not.toHaveBeenCalled()
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('isThreat, with safeBrowsingKey but log-only', async () => {
    vi.resetModules()

    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: 'key',
      safeBrowsingLogOnly: true,
    }))
    vi.doMock('cross-fetch', () => ({ default: mockFetch }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })

    beforeEach(async () => {
      get.mockReset()
      set.mockReset()
      mockFetch.mockReset()
    })

    it('returns false even when repository is true', async () => {
      get.mockResolvedValue([url])

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('returns false when fetchWebRiskData is empty', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('returns false when fetchWebRiskData is null', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('only returns false when response is not ok', async () => {
      const json = vi.fn()
      json.mockResolvedValue({ error: { message: '' } })
      mockFetch.mockResolvedValue({ ok: false, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('does not throw when response is not ok and the error body has no error field (e.g. a gateway 502)', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({
        ok: false,
        statusText: 'Bad Gateway',
        json,
      })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('does not throw when the response body is not valid JSON', async () => {
      const json = vi.fn()
      json.mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))
      mockFetch.mockResolvedValue({
        ok: false,
        statusText: 'Bad Gateway',
        json,
      })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('throws when the response is ok but the body is not valid JSON', async () => {
      const json = vi.fn()
      json.mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))
      mockFetch.mockResolvedValue({
        ok: true,
        statusText: 'OK',
        json,
      })

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('returns false even when fetchWebRiskData returns threat', async () => {
      const result = {
        threat: {
          threatTypes: ['MALWARE'],
          expireTime: '2024-03-20T05:29:41.898456500Z',
        },
      }
      const json = vi.fn()
      json.mockResolvedValue(result)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).toHaveBeenCalledWith(url, result.threat)
      expect(mockFetch).toHaveBeenCalled()
    })
  })

  describe('isThreat, with safeBrowsingKey and active', async () => {
    vi.resetModules()

    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: 'key',
      safeBrowsingLogOnly: false,
    }))
    vi.doMock('cross-fetch', () => ({ default: mockFetch }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })

    beforeEach(async () => {
      get.mockReset()
      set.mockReset()
      mockFetch.mockReset()
    })

    it('returns true when repository is true', async () => {
      get.mockResolvedValue([url])

      await expect(service.isThreat(url)).resolves.toBeTruthy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('returns false when fetchWebRiskData is empty', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('returns false when fetchWebRiskData is null', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('throws when response is not ok', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch.mockResolvedValue({ ok: false, json })

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('still throws (fails closed) when response is not ok and the error body is malformed', async () => {
      const json = vi.fn()
      json.mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))
      mockFetch.mockResolvedValue({
        ok: false,
        statusText: 'Bad Gateway',
        json,
      })

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('throws when the response is ok but the body is not valid JSON', async () => {
      const json = vi.fn()
      json.mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))
      mockFetch.mockResolvedValue({
        ok: true,
        statusText: 'OK',
        json,
      })

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(set).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalled()
    })

    it('returns true when fetchWebRiskData returns threat', async () => {
      const result = {
        threat: {
          threatTypes: ['MALWARE'],
          expireTime: '2024-03-20T05:29:41.898456500Z',
        },
      }
      const json = vi.fn()
      json.mockResolvedValue(result)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeTruthy()
      expect(get).toHaveBeenCalledWith(url)
      expect(set).toHaveBeenCalledWith(url, result.threat)
      expect(mockFetch).toHaveBeenCalled()
    })

    it('sends the API key in a header, not in the URL', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await service.isThreat(url)

      const { safeBrowsingKey } = await import('../../../../config')
      const [endpoint, options] = mockFetch.mock.calls[0]
      expect(endpoint).not.toContain('key=')
      expect(options.headers['X-Goog-Api-Key']).toBe(safeBrowsingKey)
    })

    it('sets a timeout on the request', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await service.isThreat(url)

      const [, options] = mockFetch.mock.calls[0]
      expect(options.signal).toBeInstanceOf(AbortSignal)
    })

    it('retries once when the request fails', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch
        .mockRejectedValueOnce(new Error('read ECONNRESET'))
        .mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('retries once on a 5xx response', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch
        .mockResolvedValueOnce({ ok: false, status: 502, json })
        .mockResolvedValue({ ok: true, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('retries once when reading the response body fails', async () => {
      const failedJson = vi.fn()
      failedJson.mockRejectedValue(new Error('read ECONNRESET'))
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch
        .mockResolvedValueOnce({ ok: true, status: 200, json: failedJson })
        .mockResolvedValue({ ok: true, status: 200, json })

      await expect(service.isThreat(url)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('throws when the retry also fails', async () => {
      mockFetch.mockRejectedValue(new Error('read ECONNRESET'))

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('does not retry a 4xx response', async () => {
      const json = vi.fn()
      json.mockResolvedValue({ error: { message: 'API key not valid' } })
      mockFetch.mockResolvedValue({ ok: false, status: 400, json })

      await expect(service.isThreat(url)).rejects.toBeDefined()
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('isThreatBulk, without safeBrowsingKey', async () => {
    vi.resetModules()
    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: '',
    }))
    vi.doMock('cross-fetch', () => ({ default: mockFetch }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })

    beforeEach(async () => {
      mockFetch.mockReset()
    })
    const spy = vi.spyOn(service, 'fetchWebRiskData')

    it('always returns false', async () => {
      await expect(service.isThreatBulk([url, url])).resolves.toBeFalsy()
      expect(spy).not.toHaveBeenCalled()
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('isThreatBulk, with safeBrowsingKey but log-only', async () => {
    vi.resetModules()

    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: 'key',
      safeBrowsingLogOnly: true,
    }))
    vi.doMock('cross-fetch', () => ({ default: mockFetch }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })
    const spy = vi.spyOn(service, 'fetchWebRiskData')

    const urls = [url, url, url, url]

    beforeEach(async () => {
      mockFetch.mockReset()
      spy.mockClear()
    })

    it('returns false when fetchWebRiskData is empty', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(spy).toHaveBeenCalledTimes(urls.length)
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
    })

    it('returns false when fetchWebRiskData is null', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(spy).toHaveBeenCalledTimes(urls.length)
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
    })

    it('returns false when any response is not ok', async () => {
      const json = vi.fn()
      json
        .mockResolvedValueOnce({ error: { message: '' } })
        .mockResolvedValue({})
      mockFetch
        .mockResolvedValueOnce({ ok: false, json })
        .mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(spy).toHaveBeenCalledTimes(urls.length)
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
    })

    it('returns false even when any fetchWebRiskData returns threat', async () => {
      const result = {
        threat: {
          threatTypes: ['MALWARE'],
          expireTime: '2024-03-20T05:29:41.898456500Z',
        },
      }
      const json = vi.fn()
      json.mockResolvedValue(null)
      const jsonThreat = vi.fn()
      jsonThreat.mockResolvedValue(result)
      mockFetch
        .mockResolvedValueOnce({ ok: true, json: jsonThreat })
        .mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(jsonThreat).toHaveBeenCalledTimes(1)
      expect(json).toHaveBeenCalledTimes(3)
      expect(spy).toHaveBeenCalledTimes(urls.length)
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
    })
  })

  describe('isThreatBulk, with safeBrowsingKey and active', async () => {
    vi.resetModules()

    vi.doMock('../../../../config', async () => ({
      ...(await import('../../../../../../test/server/config')).configMock,
      logger: console,
      safeBrowsingKey: 'key',
      safeBrowsingLogOnly: false,
    }))
    vi.doMock('cross-fetch', () => ({ default: mockFetch }))

    const { SafeBrowsingService } = await import('..')
    const service = new SafeBrowsingService({ get, set })
    const spy = vi.spyOn(service, 'fetchWebRiskData')

    const urls = [url, url, url, url]

    beforeEach(async () => {
      mockFetch.mockReset()
      spy.mockClear()
    })

    it('returns false when all fetchWebRiskData are empty', async () => {
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
      expect(spy).toHaveBeenCalledTimes(urls.length)
    })

    it('returns false when fetchWebRiskData is null', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch.mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeFalsy()
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
      expect(spy).toHaveBeenCalledTimes(urls.length)
    })

    it('throws when any response is not ok', async () => {
      const json = vi.fn()
      json.mockResolvedValue(null)
      mockFetch
        .mockResolvedValue({ ok: true, json })
        .mockResolvedValueOnce({ ok: false, json })

      await expect(service.isThreatBulk(urls)).rejects.toBeDefined()
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
      expect(spy).toHaveBeenCalledTimes(urls.length)
    })

    it('returns true when any fetchWebRiskData returns threat', async () => {
      const result = {
        threat: {
          threatTypes: ['MALWARE'],
          expireTime: '2024-03-20T05:29:41.898456500Z',
        },
      }
      const json = vi.fn()
      json.mockResolvedValue(null)
      const jsonThreat = vi.fn()
      jsonThreat.mockResolvedValue(result)
      mockFetch
        .mockResolvedValueOnce({ ok: true, json: jsonThreat })
        .mockResolvedValue({ ok: true, json })

      await expect(service.isThreatBulk(urls)).resolves.toBeTruthy()
      expect(jsonThreat).toHaveBeenCalledTimes(1)
      expect(json).toHaveBeenCalledTimes(3)
      expect(mockFetch).toHaveBeenCalledTimes(urls.length)
      expect(spy).toHaveBeenCalledTimes(urls.length)
    })

    it('scans a maximum-size upload within the load balancer timeout', async () => {
      const LOAD_BALANCER_TIMEOUT_MS = 100_000
      const SCAN_DELAY_MS = 2_000
      const MAX_BULK_UPLOAD_SIZE = 1_000
      const manyUrls = Array.from(
        { length: MAX_BULK_UPLOAD_SIZE },
        (_, i) => `https://example.com/${i}`,
      )
      const json = vi.fn()
      json.mockResolvedValue({})
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ ok: true, json }), SCAN_DELAY_MS)
          }),
      )

      vi.useFakeTimers()
      let isDone = false
      service.isThreatBulk(manyUrls).then(() => {
        isDone = true
      })
      await vi.advanceTimersByTimeAsync(LOAD_BALANCER_TIMEOUT_MS)
      vi.useRealTimers()

      expect(isDone).toBe(true)
    })
  })
})
