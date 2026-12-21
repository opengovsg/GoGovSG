import type { Mocked } from 'vitest'
/* eslint-disable no-underscore-dangle */
import httpMocks from 'node-mocks-http'
import redisMock from 'redis-mock'
import SequelizeMock from 'sequelize-mock'

import { DependencyIds } from '../../../constants'
import { ACTIVE } from '../../../models/types'
import { UrlRepositoryInterface } from '../../../repositories/interfaces/UrlRepositoryInterface'
import { container } from '../../../util/inversify'
import { generateCookie } from '../ga'

import { RedirectController } from '..'
import { logger } from '../../../config'
import { UrlMapper } from '../../../mappers/UrlMapper'
import { LinkStatisticsService } from '../../analytics/interfaces'
import { UrlThreatScanService } from '../../threat/interfaces'
import { UrlManagementService as UrlManagementServiceInterface } from '../../user/interfaces'
import {
  AnalyticsLoggerService,
  CookieArrayReducerService,
  CrawlerCheckService,
  RedirectService,
} from '../services'
import { RedirectDestination } from '../../../repositories/types'

const redisMockClient = redisMock.createClient()
const sequelizeMock = new SequelizeMock()

const urlModelMock = sequelizeMock.define(
  'url',
  {
    shortUrl: 'a',
    longUrl: 'aa',
    state: ACTIVE,
    clicks: 8,
    UrlClicks: {
      clicks: 8,
    },
  },
  {
    instanceMethods: {
      findOne: () => {},
      increment: () => {},
    },
  },
)

const clicksModelMock = sequelizeMock.define(
  'daily_stats',
  [
    {
      shortUrl: 'a',
      date: '2020-06-28',
      clicks: 4,
    },
    {
      shortUrl: 'a',
      date: '2020-06-25',
      clicks: 2,
    },
    {
      shortUrl: 'a',
      date: '2020-06-21',
      clicks: 2,
    },
  ],
  {
    instanceMethods: {
      increment: () => {},
    },
  },
)

const heatMapModelMock = sequelizeMock.define(
  'weekday_stats',
  [
    {
      shortUrl: 'a',
      weekday: 0,
      clicks: 4,
    },
    {
      shortUrl: 'a',
      weekday: 6,
      clicks: 4,
    },
    {
      shortUrl: 'a',
      weekday: 2,
      clicks: 4,
    },
  ],
  {
    instanceMethods: {
      increment: () => {},
    },
  },
)

const devicesModelMock = sequelizeMock.define(
  'devices_stats',
  {
    shortUrl: 'a',
    mobile: 3,
    tablet: 1,
    desktop: 4,
    others: 0,
  },
  {
    instanceMethods: {
      increment: () => {},
    },
  },
)

const userModelMock = sequelizeMock.define('user', {
  id: 1,
  email: 'test@example.com',
})

const urlClicksModelMock = sequelizeMock.define('url_clicks', {
  shortUrl: 'a',
  clicks: 0,
})

const mockTransaction = sequelizeMock.transaction

vi.resetModules()

vi.mock('../../../models/url', () => ({
  Url: urlModelMock,
}))

vi.mock('../../../models/statistics/daily', () => ({
  Clicks: clicksModelMock,
}))

vi.mock('../../../models/statistics/weekday', () => ({
  WeekdayClicks: heatMapModelMock,
}))

vi.mock('../../../models/statistics/devices', () => ({
  Devices: devicesModelMock,
}))

vi.mock('../../../models/statistics/clicks', () => ({
  UrlClicks: urlClicksModelMock,
}))

vi.mock('../../../models/user', () => ({
  User: userModelMock,
}))

vi.mock('../../../redis', () => ({
  redirectClient: redisMockClient,
}))

vi.mock('../../../util/sequelize', () => ({
  sequelize: sequelizeMock,
  transaction: mockTransaction,
}))

function createRequestWithShortUrl(shortUrl: string | undefined) {
  return httpMocks.createRequest({
    params: {
      shortUrl,
    },
    body: {},
    session: {},
  })
}

const { default: UrlRepository } =
  await import('../../../repositories/UrlRepository')

const s3Mock = {
  setS3ObjectACL: vi.fn().mockRejectedValue(undefined),

  uploadFileToS3: vi.fn().mockRejectedValue(undefined),

  buildFileLongUrl: (key: string) => key,

  getKeyFromLongUrl: (longUrl: string) => longUrl,
}

const loggerErrorSpy = vi.spyOn(logger, 'error')
const repository = new UrlRepository(s3Mock, new UrlMapper())
const linkStatisticsServiceMock = {
  updateLinkStatistics: vi.fn().mockResolvedValue(undefined),

  getLinkStatistics: vi.fn().mockResolvedValue({
    totalClicks: 1,
    deviceClicks: {
      desktop: 1,
      tablet: 2,
      mobile: 3,
      others: 4,
    },
    dailyClicks: [],
    weekdayClicks: [],
  }),
}
const updateStatisticsSpy = linkStatisticsServiceMock.updateLinkStatistics
const dbFindOneSpy = vi.spyOn(urlModelMock, 'findOne')
const cacheGetSpy = vi.spyOn(redisMockClient, 'get')

const mockAnalyticsLogger: Mocked<AnalyticsLoggerService> = {
  logRedirectAnalytics: vi.fn(),
  generateCookie: vi.fn(generateCookie),
}

// eslint-disable-next-line no-unused-vars
const writeShortlinkToCookie = vi.fn(
  (_: string[] | undefined, __: string) => [],
)

const cookieArrayReducerMockUnvisited: Mocked<CookieArrayReducerService> = {
  // eslint-disable-next-line no-unused-vars
  userHasVisitedShortlink: vi.fn(
    (_: string[] | undefined, __: string) => false,
  ),
  writeShortlinkToCookie,
}

const cookieArrayReducerMockVisited: Mocked<CookieArrayReducerService> = {
  // eslint-disable-next-line no-unused-vars
  userHasVisitedShortlink: vi.fn((_: string[] | undefined, __: string) => true),
  writeShortlinkToCookie,
}

function mockCacheDown() {
  cacheGetSpy.mockImplementationOnce((_, callback) => {
    if (!callback) {
      return false
    }
    callback(new Error('Cache down'), 'Error')
    return false
  })
}

function mockDbDown() {
  dbFindOneSpy.mockImplementationOnce(() => {
    throw new Error()
  })
}

function mockDbEmpty() {
  dbFindOneSpy.mockImplementationOnce(() => null)
}

/**
 * Redirect API integration tests. I.E UrlRepository is not mocked but redis and sequelize are.
 */
describe('redirect API tests', async () => {
  const userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.169 Safari/537.36'

  beforeEach(async () => {
    mockAnalyticsLogger.logRedirectAnalytics.mockClear()
    container
      .bind<CookieArrayReducerService>(DependencyIds.cookieReducer)
      .toConstantValue(cookieArrayReducerMockVisited)
    container
      .bind<UrlRepositoryInterface>(DependencyIds.urlRepository)
      .toConstantValue(repository)
    container
      .bind<AnalyticsLoggerService>(DependencyIds.analyticsLoggerService)
      .toConstantValue(mockAnalyticsLogger)
    container
      .bind<RedirectService>(DependencyIds.redirectService)
      .to(RedirectService)
    container
      .bind<RedirectController>(DependencyIds.redirectController)
      .to(RedirectController)
    container
      .bind<CrawlerCheckService>(DependencyIds.crawlerCheckService)
      .to(CrawlerCheckService)
    container
      .bind<LinkStatisticsService>(DependencyIds.linkStatisticsService)
      .toConstantValue(linkStatisticsServiceMock)
    container
      .bind<UrlThreatScanService>(DependencyIds.urlThreatScanService)
      .toConstantValue({
        isThreat: vi.fn().mockResolvedValue(false),
        isThreatBulk: vi.fn().mockResolvedValue([]),
      })
    container
      .bind<UrlManagementServiceInterface>(DependencyIds.urlManagementService)
      .toConstantValue({
        deactivateMaliciousShortUrl: vi.fn(),
        bulkCreate: vi.fn(),
        createUrl: vi.fn(),
        updateUrl: vi.fn(),
        changeOwnership: vi.fn(),
        getUrlsWithConditions: vi.fn(),
      })
    redisMockClient.flushall()
  })
  afterEach(() => {
    container.unbindAll()
    loggerErrorSpy.mockClear()
    updateStatisticsSpy.mockClear()
    dbFindOneSpy.mockClear()
    cacheGetSpy.mockClear()
  })

  afterAll(() => {
    vi.resetModules()
  })

  test('url exists in cache and db, real user unvisited', async () => {
    container.unbind(DependencyIds.cookieReducer)
    container
      .bind<CookieArrayReducerService>(DependencyIds.cookieReducer)
      .toConstantValue(cookieArrayReducerMockUnvisited)
    redisMockClient.set('aaa', 'aa')
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()
    req.headers['user-agent'] = userAgent

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', userAgent)
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(res.statusCode).toBe(200)
    expect(res._getRedirectUrl()).toBe('')
    expect(
      cookieArrayReducerMockUnvisited.writeShortlinkToCookie,
    ).toHaveBeenCalledWith(undefined, 'aaa')
    cookieArrayReducerMockUnvisited.writeShortlinkToCookie.mockClear()
  })

  test('url exists in cache and db, real user visited with cookie', async () => {
    container.unbind(DependencyIds.cookieReducer)
    container
      .bind<CookieArrayReducerService>(DependencyIds.cookieReducer)
      .toConstantValue(cookieArrayReducerMockVisited)
    redisMockClient.set('aaa', 'aa')

    const cookie = { gaClientId: 'SOME-ID' }
    const req = createRequestWithShortUrl('Aaa')
    req.headers.cookie = Object.entries(cookie)
      .map(([k, v]) => `${k}=${v}`)
      .join(';')
    const res = httpMocks.createResponse()
    req.headers['user-agent'] = userAgent

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', userAgent)
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
    expect(
      cookieArrayReducerMockVisited.writeShortlinkToCookie,
    ).toHaveBeenCalledWith(undefined, 'aaa')
    expect(mockAnalyticsLogger.logRedirectAnalytics).toHaveBeenCalled()
    cookieArrayReducerMockVisited.writeShortlinkToCookie.mockClear()
  })

  test('url exists in cache and db, real user visited without cookie', async () => {
    container.unbind(DependencyIds.cookieReducer)
    container
      .bind<CookieArrayReducerService>(DependencyIds.cookieReducer)
      .toConstantValue(cookieArrayReducerMockVisited)
    redisMockClient.set('aaa', 'aa')

    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()
    req.headers['user-agent'] = userAgent

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', userAgent)
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(res.statusCode).toBe(302)
    expect(res.cookies.gaClientId).toBeTruthy()
    expect(res._getRedirectUrl()).toBe('aa')
    expect(
      cookieArrayReducerMockVisited.writeShortlinkToCookie,
    ).toHaveBeenCalledWith(undefined, 'aaa')

    // This is a bug which has to be fixed
    expect(mockAnalyticsLogger.logRedirectAnalytics).not.toHaveBeenCalled()
    cookieArrayReducerMockVisited.writeShortlinkToCookie.mockClear()
  })

  test('url exists in cache and db crawler', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()
    redisMockClient.set('aaa', 'aa')

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', '')
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
  })

  test('url does not exist in cache but does in db', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', '')
  })

  test('url does not exist in neither cache nor db', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    mockDbEmpty()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(updateStatisticsSpy).toHaveBeenCalledTimes(0)
    expect(res.statusCode).toBe(404)
    expect(res._getRedirectUrl()).toBe('')
  })

  test('url does exists in db but cache is down', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    mockCacheDown()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(1)
    expect(updateStatisticsSpy).toHaveBeenCalledWith('aaa', '')
  })

  test('both db and cache down', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    mockCacheDown()
    mockDbDown()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(updateStatisticsSpy).toHaveBeenCalledTimes(0)
    expect(res.statusCode).toBe(404)
    expect(res._getRedirectUrl()).toBe('')
    expect(logger.error).toHaveBeenCalled()
  })

  test('url not in db and cache is down', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    mockCacheDown()
    mockDbEmpty()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(res.statusCode).toBe(404)
  })

  test('url not in cache and db is down', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    mockDbDown()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(res.statusCode).toBe(404)
    expect(logger.error).toHaveBeenCalled()
  })

  test('invalid url', async () => {
    const req = createRequestWithShortUrl(')*')
    const res = httpMocks.createResponse()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(res.statusCode).toBe(404)
  })

  test('no url', async () => {
    const req = createRequestWithShortUrl(undefined)
    const res = httpMocks.createResponse()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(res.statusCode).toBe(404)
  })

  test('url does exists in cache but not db', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()
    const redirectDestination: RedirectDestination = {
      longUrl: 'aa',
      isFile: false,
      safeBrowsingExpiry: new Date(Date.now() + 1000).toISOString(),
    }

    redisMockClient.set('aaa', JSON.stringify(redirectDestination))
    mockDbEmpty()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)

    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
  })

  test('url in cache and db is down', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()
    const redirectDestination: RedirectDestination = {
      longUrl: 'aa',
      isFile: false,
      safeBrowsingExpiry: new Date(Date.now() + 1000).toISOString(),
    }

    mockDbDown()
    redisMockClient.set('aaa', JSON.stringify(redirectDestination))

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .redirect(req, res)
    expect(res.statusCode).toBe(302)
    expect(res._getRedirectUrl()).toBe('aa')
  })

  test('retrieval of gtag for transition page', async () => {
    const req = createRequestWithShortUrl('Aaa')
    const res = httpMocks.createResponse()

    await container
      .get<RedirectController>(DependencyIds.redirectController)
      .gtagForTransitionPage(req, res)

    expect(res._getStatusCode()).toBe(200)
    expect(res._getHeaders()['content-type']).toBe('text/javascript')
  })
})
