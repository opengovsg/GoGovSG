import type { SMTPPoolOptions } from 'nodemailer'
import { ConnectionOptions } from 'sequelize'
import winston, { createLogger, format, transports } from 'winston'
import * as minimatch from 'minimatch'
import { parse } from 'url'
import { parse as parseUri } from 'pg-connection-string'
import assetVariant from '../shared/util/asset-variant.js'
import generateOTP, { OtpFunction } from './util/otp.js'

// Check environment
export const DEV_ENV: boolean = process.env.NODE_ENV === 'development'

// Constants for export
// For bcrypt hash
const SALT_ROUNDS: number = Number(process.env.SALT_ROUNDS) || 10
// in seconds, for OTP password expiry
const OTP_EXPIRY: number = Number(process.env.OTP_EXPIRY) || 5 * 60
// in seconds, for URL cache expiry
const REDIRECT_EXPIRY: number = Number(process.env.REDIRECT_EXPIRY) || 5 * 60

// Compulsory environment variables required for booting up
const requiredVars: string[] = [
  'DB_URI', // Main SQL database used with Sequelize
  'REPLICA_URI',
  'OG_URL', // Origin Url
  'REDIS_OTP_URI', // Cache for storing OTP hashes
  'REDIS_SESSION_URI', // Cache for storing session info
  'REDIS_REDIRECT_URI', // Cache for short links
  'REDIS_STAT_URI', // Cache for statistics (user, link, and click counts)
  'REDIS_SAFE_BROWSING_URI', // Cache for Safe Browsing threat matches
  'SESSION_SECRET',
  'VALID_EMAIL_GLOB_EXPRESSION', // Glob pattern for valid emails
  'AWS_S3_BUCKET', // For file.go.gov.sg uploads
  'API_KEY_SALT', // To generate APIKey
]

// AWS Simple Email Service
const sesVars: string[] = ['SES_HOST', 'SES_USER', 'SES_PASS', 'SES_PORT']

// one.gov.sg OIDC login (officer-only), only required when the feature is enabled
export const ffOneGovSgLogin: boolean =
  process.env.FF_ONE_GOV_SG_LOGIN === 'true'
const oneGovSgVars: string[] = [
  'ONE_GOV_SG_ISSUER', // e.g. https://one.gov.sg/api/auth
  'ONE_GOV_SG_CLIENT_ID',
  'ONE_GOV_SG_REDIRECT_URI',
  'ONE_GOV_SG_PRIVATE_KEY', // Private key, PKCS#8 PEM
]

// Winston for generic logging
export const logger: winston.Logger = createLogger({
  // change level if in dev environment versus production
  level: DEV_ENV ? 'debug' : 'info',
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

const exitIfAnyMissing = (vars: string[]) => {
  const err = vars.reduce((res, e) => {
    if (!process.env[e]) res.push(e)
    return res
  }, [] as string[])
  if (err.length > 0) {
    logger.error(
      `ERROR: Cannot deploy app. These environment variables are missing\t: ${err.join(
        ', ',
      )}`,
    )
    process.exit(1)
  }
}

// Exit if any required env var are missing
exitIfAnyMissing(requiredVars)
if (ffOneGovSgLogin) {
  exitIfAnyMissing(oneGovSgVars)
}

// From here, all required env variables will be casted to non-nullable strings.

const otpFunction: OtpFunction | null = generateOTP
let transporterOpts: SMTPPoolOptions | null = null
// Proxies that append to X-Forwarded-For before the app: the load balancer,
// and Cloudflare while it fronts the app. Unset means behind Cloudflare, as
// every environment was before it could be removed
const CLOUDFLARE_AND_LOAD_BALANCER_HOPS = 2
const trustProxyHops = Number(
  process.env.TRUST_PROXY_HOPS || CLOUDFLARE_AND_LOAD_BALANCER_HOPS,
)
// At least 1: the load balancer always fronts the app, so 0 would make every
// client's IP the load balancer's. Infinity would trust a forged header
if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 1) {
  logger.error('ERROR: TRUST_PROXY_HOPS must be a positive integer')
  process.exit(1)
}
let proxy: number | false = trustProxyHops
let cookieConfig = null
let otpLimit: number = 5

// Configure transporer options for nodemailer
// All session variables will now be casted to non-nullable strings
transporterOpts = {
  host: process.env.SES_HOST as string,
  port: Number(process.env.SES_PORT),
  pool: true,
  maxMessages: 100,
  maxConnections: 20,
}

const maxAge = Number(process.env.COOKIE_MAX_AGE) || 86400000 // milliseconds = 1 day

if (DEV_ENV) {
  // Only configure things particular to development here
  logger.warn('Deploying in development mode.')
  cookieConfig = {
    secure: false, // do not set domain for localhost
    maxAge,
  }
  proxy = false
  otpLimit = 0 // disable OTP rate limit on development to allow faster logins for integration tests

  // Configure maildev specific options
  transporterOpts.ignoreTLS = true
} else {
  logger.info('Deploying in production mode.')

  cookieConfig = {
    secure: true,
    maxAge,
  }
  exitIfAnyMissing(sesVars)

  // Confgiure SES specific options
  transporterOpts.auth = {
    user: process.env.SES_USER as string,
    pass: process.env.SES_PASS as string,
  }
}

export interface CookieSettings {
  secure: boolean
  maxAge: number
}

export interface SessionSettings {
  name: string
  secret: string
}

export const validEmailDomainGlobExpression = process.env
  .VALID_EMAIL_GLOB_EXPRESSION as string
export const emailValidator = new minimatch.Minimatch(
  validEmailDomainGlobExpression,
  {
    noext: false,
    noglobstar: true,
    nobrace: true,
    nonegate: true,
  },
)
export const loginMessage = process.env.LOGIN_MESSAGE
export const userMessage = process.env.USER_MESSAGE

export const userAnnouncement = {
  message: process.env.ANNOUNCEMENT_MESSAGE,
  title: process.env.ANNOUNCEMENT_TITLE,
  subtitle: process.env.ANNOUNCEMENT_SUBTITLE,
  url: process.env.ANNOUNCEMENT_URL,
  image: process.env.ANNOUNCEMENT_IMAGE,
  buttonText: process.env.ANNOUNCEMENT_BUTTON_TEXT,
}

export const confettiSurvey = {
  surveyId: process.env.CONFETTI_SURVEY_ID,
  publishableKey: process.env.CONFETTI_PUBLISHABLE_KEY,
}

export const s3Bucket = process.env.AWS_S3_BUCKET as string
export const linksToRotate = process.env.ROTATED_LINKS
// aws-sdk v3's SQSClient throws synchronously at construction if region
// resolves to an empty string (v2 tolerated it), so fall back to a valid
// region instead of ''.
export const sqsRegion = (process.env.SQS_REGION as string) || 'ap-southeast-1'
// aws-sdk v3's S3Client has no region set here, and unlike v2 it doesn't
// tolerate a missing region: it throws when a command is sent, since there's
// no env var/IMDS fallback available in CI or in the docker-dev container.
export const s3Region =
  (process.env.AWS_S3_REGION as string) || 'ap-southeast-1'
export const sqsBulkQRCodeStartUrl =
  (process.env.SQS_BULK_QRCODE_GENERATE_START_URL as string) || ''
export const sqsTimeout = Number(process.env.SQS_TIMEOUT) || 10000

const parseDbUri = (uri: string): ConnectionOptions => {
  const { host, user, password, database, port } = parseUri(uri)
  if (!(host && user && password && database && port)) {
    logger.error('Invalid master/replica credentials supplied.')
    process.exit(1)
  }
  return { host, username: user, password, database, port }
}

export const databaseUri = process.env.DB_URI as string
export const masterDatabaseCredentials = parseDbUri(databaseUri)
export const replicaUri = process.env.REPLICA_URI as string
export const replicaDatabaseCredentials = parseDbUri(replicaUri)
export const ffUseReplicaForRedirects =
  process.env.FF_USE_REPLICA_FOR_REDIRECTS === 'true'
export const redisOtpUri = process.env.REDIS_OTP_URI as string
export const redisSessionUri = process.env.REDIS_SESSION_URI as string
export const redisRedirectUri = process.env.REDIS_REDIRECT_URI as string
export const redisStatUri = process.env.REDIS_STAT_URI as string
export const redisSafeBrowsingUri = process.env
  .REDIS_SAFE_BROWSING_URI as string
export const getOTP: OtpFunction = otpFunction
export const transporterOptions: SMTPPoolOptions = transporterOpts
export const trustProxy: number | false = proxy
export const otpRateLimit: number = otpLimit
export const cookieSettings: CookieSettings = cookieConfig
export const cookieSessionMaxSizeBytes =
  Number(process.env.COOKIE_SESSION_MAX_SIZE_BYTES) || 2000
export const ogUrl = process.env.OG_URL as string
export const ogHostname = parse(ogUrl).hostname
export const gaTrackingId: string | undefined = process.env.GA_TRACKING_ID
export const saltRounds = SALT_ROUNDS
export const otpExpiry = OTP_EXPIRY
export const redirectExpiry = REDIRECT_EXPIRY
export const sessionSettings: SessionSettings = {
  secret: process.env.SESSION_SECRET as string,
  name: 'gogovsg',
}

export const cspOnlyReportViolations =
  process.env.CSP_ONLY_REPORT_VIOLATIONS === 'true'
export const cspReportUri = process.env.CSP_REPORT_URI

export const safeBrowsingLogOnly = process.env.SAFE_BROWSING_LOG_ONLY === 'true'

export const cloudmersiveKey: string | undefined = process.env.CLOUDMERSIVE_KEY
export const safeBrowsingKey: string | undefined = process.env.SAFE_BROWSING_KEY

// S3 emulator (floci) variables.
export const bucketEndpoint = process.env.BUCKET_ENDPOINT || 'http://floci:4566'
export const accessEndpoint =
  process.env.ACCESS_ENDPOINT || 'http://localhost:4566'

export const dbPoolSize = Number(process.env.DB_POOL_SIZE) || 40

const displayHostnameMap = {
  gov: 'Go.gov.sg',
  edu: 'For.edu.sg',
  health: 'For.sg',
}
export const displayHostname = displayHostnameMap[assetVariant]
export const postmanApiUrl: string | undefined = process.env.POSTMAN_API_URL
export const postmanApiKey: string | undefined = process.env.POSTMAN_API_KEY
export const activatePostmanFallback: boolean =
  process.env.ACTIVATE_POSTMAN_FALLBACK === 'true'
export const bulkUploadMaxNum: number =
  Number(process.env.BULK_UPLOAD_MAX_NUM) || 1000
export const bulkUploadRandomStrLength: number =
  Number(process.env.BULK_UPLOAD_RANDOM_STR_LENGTH) || 8
export const qrCodeJobBatchSize: number =
  Number(process.env.BULK_QR_CODE_BATCH_SIZE) || 1000
export const qrCodeBucketUrl: string = process.env.BULK_QR_CODE_BUCKET_URL || ''
export const shouldGenerateQRCodes: boolean =
  process.env.ACTIVATE_BULK_QR_CODE_GENERATION === 'true'
export const jobPollInterval: number =
  Number(process.env.JOB_POLL_INTERVAL) || 5000 // in ms
export const jobPollAttempts: number =
  Number(process.env.JOB_POLL_ATTEMPTS) || 12

export const apiKeyVersion: string = process.env.API_KEY_VERSION || 'v1'
export const apiEnv: string =
  process.env.DD_ENV === 'production' ? 'live' : 'test'
export const apiKeySalt = process.env.API_KEY_SALT as string
export const apiLinkRandomStrLength: number =
  Number(process.env.API_LINK_RANDOM_STR_LENGTH) || 8
export const ffExternalApi: boolean = process.env.FF_EXTERNAL_API === 'true'
export const apiAdmins: string[] = process.env.ADMIN_API_EMAILS
  ? process.env.ADMIN_API_EMAILS.split(',')
  : []

export const oneGovSgIssuer = process.env.ONE_GOV_SG_ISSUER as string
export const oneGovSgClientId = process.env.ONE_GOV_SG_CLIENT_ID as string
export const oneGovSgRedirectUri = process.env.ONE_GOV_SG_REDIRECT_URI as string
// Unescape literal '\n' in case the PEM was stored as a single-line env value.
export const oneGovSgPrivateKeyPem = (
  process.env.ONE_GOV_SG_PRIVATE_KEY as string
)?.replace(/\\n/g, '\n')

export const userCount = Number(process.env.USER_COUNT) || 77288
export const clickCount = Number(process.env.CLICK_COUNT) || 666820545
export const linkCount = Number(process.env.LINK_COUNT) || 28151439
