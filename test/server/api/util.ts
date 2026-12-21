/* eslint-disable import-js/no-extraneous-dependencies */

import { Request } from 'express'
import httpMocks from 'node-mocks-http'
import redisMock from 'redis-mock'
import { container } from '../../../src/server/util/inversify'
import { DependencyIds } from '../../../src/server/constants'
import { ACTIVE } from '../../../src/server/models/types'
import { OtpRepository } from '../../../src/server/modules/auth/interfaces/OtpRepository'

/**
 * Retrieves the currently binded OtpCache in the Inversify container.
 * @returns OtpCache.
 */
export function getOtpCache(): OtpRepository {
  return container.get<OtpRepository>(DependencyIds.otpRepository)
}

/**
 * Creates a mock request with the input short Url.
 * @param  {string} shortUrl
 * @returns A mock Request with the input short Url.
 */
export function createRequestWithShortUrl(
  shortUrl: string | undefined,
): Request {
  return httpMocks.createRequest({
    params: {
      shortUrl,
    },
    body: {},
    session: {},
  })
}

/**
 * Creates a mock request with the input session user.
 * @param  {any} user
 * @returns A mock Request with the input session user.
 */
export function createRequestWithUser(user: any): Request {
  return httpMocks.createRequest({
    session: {
      user,
    },
    body: { userId: 1 },
  })
}

/**
 * Creates a mock request with the input session user.
 * @param  {any} user
 * @returns A mock Request with the input session user.
 */
export function createGetTagsRequestWithUser(user: any): Request {
  return httpMocks.createRequest({
    session: {
      user,
    },
    query: {
      searchText: 'tag',
    },
    body: {
      userId: 1,
    },
  })
}

/**
 * Creates a mock request with the input email in request body.
 * @param  {any} user
 * @returns A mock Request with the input email.
 */
export function createRequestWithEmail(email: any): Request {
  return httpMocks.createRequest({
    session: {},
    body: {
      email,
    },
    ip: '1.1.1.1',
  })
}

/**
 * Creates a mock request with the input email and otp in request body.
 * @param  {any} user
 * @returns A mock Request with the input email and otp.
 */
export function createRequestWithEmailAndIpAndOtp(
  email: any,
  ip: string,
  otp: any,
): Request {
  return httpMocks.createRequest({
    session: {},
    body: {
      email,
      otp,
    },
    ip,
  })
}

export class MockSequelizeTransaction {
  fn: Function | null

  constructor() {
    this.fn = null
  }

  transaction(fn: () => Promise<void>): Promise<void> {
    this.fn = fn
    return Promise.resolve()
  }
}

type Row = Record<string, any>

// Stand-in for a Sequelize model: finders resolve to an instance built from
// `defaults` merged with the query's `where`, so tests that don't stub a
// finder still get a plausible row back.
export function mockModel(
  tableName: string,
  defaults: Row | Row[],
  instanceMethods: Row = {},
) {
  const build = (values: Row = {}): Row => {
    const data: Row = {
      createdAt: new Date(),
      updatedAt: new Date(),
      ...defaults,
      ...values,
    }
    return {
      ...data,
      dataValues: data,
      ...instanceMethods,
      get: (key?: string) =>
        typeof key === 'string' ? data[key] : { ...data },
      toJSON: () => ({ ...data }),
      save: async () => build(data),
      update: async (changes: Row) => build({ ...data, ...changes }),
      destroy: async () => undefined,
      reload: async () => build(data),
    }
  }
  const model = {
    findOne: async (opts?: { where?: Row }) => build(opts?.where),
    findByPk: async (id: any) => build({ id }),
    findAll: async (opts?: { where?: Row }) => [build(opts?.where)],
    create: async (values?: Row) => build(values),
    findOrCreate: async (opts?: { where?: Row }) => [build(opts?.where), true],
    update: async () => [1],
    destroy: async () => 1,
    scope: () => model,
    getTableName: () => tableName,
  }
  return model
}

export const sequelizeMock = {
  transaction: (fn?: (t: Row) => Promise<any>) =>
    fn ? fn({}) : Promise.resolve({}),
  query: async (): Promise<any> => undefined,
  literal: (arg: any) => arg,
  define: (tableName: string, defaults: Row = {}) =>
    mockModel(tableName, defaults),
}

export const urlModelMock = mockModel(
  'url',
  {
    shortUrl: 'a',
    longUrl: 'aa',
    isFile: false,
    safeBrowsingExpiry: null,
    state: ACTIVE,
    UrlClicks: {
      clicks: 3,
    },
  },
  {
    findOne: () => {},
    increment: () => {},
    findByPk: () => {},
  },
)

export const tagModelMock = mockModel('tag', {
  tagString: 'Tag',
  tagKey: 'tag',
})

export const urlClicksModelMock = mockModel('url_clicks', {
  shortUrl: 'a',
  clicks: 3,
})

export const clicksModelMock = mockModel(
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
    increment: () => {},
  },
)

export const heatMapModelMock = mockModel(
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
    increment: () => {},
  },
)

export const devicesModelMock = mockModel(
  'devices_stats',
  {
    shortUrl: 'a',
    mobile: 3,
    tablet: 1,
    desktop: 4,
    others: 0,
  },
  {
    increment: () => {},
  },
)

export const mockTransaction = sequelizeMock.transaction

export const mockQuery = jest.fn()

export const mockDefine = jest.fn()

mockQuery.mockImplementation((query: string) => {
  // For rawDirectorySearch count queries
  if (query.includes('count(*)')) {
    return { count: 1 }
  }
  // For rawDirectorySearch -> email
  if (query.includes('queryFile')) {
    return [
      {
        email: 'a@test.gov.sg',
        shortUrl: 'a',
        state: ACTIVE,
        isFile: false,
      },
    ]
  }
  // For rawDirectorySearch -> plain text
  if (query.includes('JOIN')) {
    return [
      {
        email: 'test@test.gov.sg',
        shortUrl: 'a',
        state: ACTIVE,
        isFile: false,
      },
    ]
  }

  return [
    {
      shortUrl: 'a',
      longUrl: 'aa',
      state: ACTIVE,
      clicks: 0,
      increment: () => {},
      isFile: false,
      createdAt: 'fakedate',
      updatedAt: 'fakedate',
      description: 'desc',
      contactEmail: 'aa@aa.com',
    },
  ]
})

export const userModelMock = {
  findByPk: jest.fn(),
  findOne: jest.fn(),
  scope: jest.fn(),
  create: jest.fn(),
  findOrCreate: ({ where: { email } }: { where: { email: string } }) =>
    Promise.resolve([
      {
        get: () => email,
      },
      {},
    ]),
}

export const sanitiseMock = (i: string) => {
  return i
}

export const redisMockClient = redisMock.createClient()
