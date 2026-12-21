import type { RequestHandler } from 'express'
import helmet from 'helmet'
import parseDomain from './domain.js'

const confettiOrigin = 'https://confetti.gov.sg'

// v5+ RUM uses the apex intake host (not rum.*); *. does not match the apex.
const datadogIntakeOrigins = [
  'https://browser-intake-datadoghq.com/',
  'https://quota.browser-intake-datadoghq.com/',
  'https://*.browser-intake-datadoghq.com/',
]

// Helmet 4 sent this; Helmet 7 dropped it. max-age=0 is a no-op and
// browsers no longer read Expect-CT, so this can go whenever.
const expectCt: RequestHandler = (_req, res, next) => {
  res.setHeader('Expect-CT', 'max-age=0')
  next()
}

// Options pin Helmet 9 to the exact headers Helmet 4.6 sent
// (test/server/util/helmet.test.ts). Each `false`/override below is a
// Helmet 5+ default we have not opted into yet.
export default function securityHeaders(
  s3Bucket: string,
  cspReportUri: string | undefined,
  cspOnlyReportViolations: boolean,
): RequestHandler[] {
  const connectSrc = [
    "'self'",
    confettiOrigin,
    'https://www.google-analytics.com/',
    'https://stats.g.doubleclick.net/',
    ...datadogIntakeOrigins,
  ]
  if (cspReportUri) {
    connectSrc.push(parseDomain(cspReportUri))
  }
  const headers = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://fonts.googleapis.com/',
          confettiOrigin,
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com/'],
        imgSrc: [
          "'self'",
          'data:',
          'https://www.google-analytics.com/',
          'https://www.googletagmanager.com/',
          'https://stats.g.doubleclick.net/',
          `https://${s3Bucket}/`,
        ],
        scriptSrc: [
          "'self'",
          'https://www.google-analytics.com/',
          'https://ssl.google-analytics.com/',
          'https://www.googletagmanager.com/',
          ...datadogIntakeOrigins,
          'https://www.datadoghq-browser-agent.com/',
          confettiOrigin,
        ],
        workerSrc: ['blob:'],
        connectSrc,
        frameAncestors: ["'self'"],
        ...(cspReportUri ? { reportUri: cspReportUri } : {}),
        upgradeInsecureRequests: [],
      },
      reportOnly: cspOnlyReportViolations,
    },
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    originAgentCluster: false,
    strictTransportSecurity: { maxAge: 15552000, includeSubDomains: true },
  })
  return [expectCt, headers]
}
