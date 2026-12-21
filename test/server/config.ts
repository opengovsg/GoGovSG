import { createLogger, format, transports } from 'winston'
import * as minimatch from 'minimatch'

// define assetVariant env for testing
vi.mock('../../src/shared/util/asset-variant', () => ({ default: 'gov' }))

// Winston for generic logging
export const logger = createLogger({
  // change level if in dev environment versus production
  level: 'info',
  format: format.combine(
    format.timestamp({
      format: 'YYYY-MM-DD HH:mm:ss',
    }),
    format.json(),
  ),
  transports: [
    new transports.Console({
      level: 'info',
      format: format.combine(
        format.colorize(),
        format.printf(
          (info: any) => `${info.timestamp} ${info.level}: ${info.message}`,
        ),
      ),
    }),
  ],
})

export const redirectExpiry = 60

export const saltRounds = 5

export const configMock = {
  // Unset in tests; listed so modules importing them see undefined
  // instead of vitest's missing-export error.
  activatePostmanFallback: undefined,
  apiEnv: undefined,
  apiKeyVersion: undefined,
  apiLinkRandomStrLength: undefined,
  bulkUploadMaxNum: undefined,
  bulkUploadRandomStrLength: undefined,
  cloudmersiveKey: undefined,
  confettiSurvey: undefined,
  cookieSessionMaxSizeBytes: undefined,
  dbPoolSize: undefined,
  displayHostname: undefined,
  ffExternalApi: undefined,
  ffUseReplicaForRedirects: undefined,
  masterDatabaseCredentials: undefined,
  ogUrl: undefined,
  replicaDatabaseCredentials: undefined,
  s3Region: undefined,
  shouldGenerateQRCodes: undefined,
  sqsRegion: undefined,
  sqsTimeout: undefined,
  transporterOptions: undefined,
  userAnnouncement: undefined,
  userMessage: undefined,
  DEV_ENV: false,
  emailValidator: new minimatch.Minimatch('*.test.sg', {
    noext: false,
    noglobstar: true,
    nobrace: true,
    nonegate: true,
  }),
  getOTP: () => '1',
  logger,
  loginMessage: 'login message',
  saltRounds,
  validEmailDomainGlobExpression: '*.test.sg',
  redirectExpiry,
  otpExpiry: 10,
  s3Bucket: 'file-staging.go.gov.sg',
  linksToRotate: 'testlink1,testlink2,testlink3',
  searchShortUrlWeight: 1,
  searchDescriptionWeight: 0.4,
  gaTrackingId: 'UA-000000-2',
  otpRateLimit: 5,
  ogHostname: 'go.gov.sg',
  userCount: 1,
  clickCount: 2,
  linkCount: 3,
  ffOneGovSgLogin: true,
  oneGovSgIssuer: 'https://one.gov.sg/api/auth',
  oneGovSgClientId: 'test-client-id',
  oneGovSgRedirectUri: 'https://go.gov.sg/api/sso/callback',
  cookieSettings: { secure: false, maxAge: 86400000 },
}

vi.mock('../../src/server/config', () => configMock)
