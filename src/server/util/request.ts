import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { logger, otpRateLimit } from '../config.js'

// Trusts X-Forwarded-For only as far as the proxies in config's trustProxy.
// Cloudflare's CF-Connecting-IP is not read: once Cloudflare stops fronting
// the app, any client can send it.
function getIp(req: express.Request) {
  return req.ip
}

/**
 * Per-IP rate limiter shared by the login entry points.
 */
export const ipRateLimiter = (label: string) =>
  rateLimit({
    keyGenerator: (req) => getIp(req) as string,
    // `onLimitReached` was removed in express-rate-limit v6; `handler` would
    // have to also replicate the default 429 response, so the warn log below
    // now happens on every rejected request instead (via `handler`), rather
    // than only on the first one that crosses the limit.
    handler: (req, res, _next, options) => {
      logger.warn(`Rate limit (${label}) reached for IP Address: ${getIp(req)}`)
      res.status(options.statusCode).send(options.message)
    },
    // `max: 0` disabled rate limiting entirely on v5 and earlier, but v7+
    // flipped that to block every request instead, so `otpRateLimit = 0`
    // (dev/test) must skip the limiter explicitly to keep that behaviour.
    skip: () => otpRateLimit <= 0,
    windowMs: 60000, // 1 minute
    limit: otpRateLimit,
  })

export default getIp
