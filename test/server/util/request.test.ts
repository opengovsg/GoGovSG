import express from 'express'
import request from 'supertest'

import getIp from '../../../src/server/util/request'
import trustedProxies from '../../../src/server/util/proxy'

// In production every request reaches the app through the load balancer
// (an address in the VPC) and then nginx on the instance (loopback, which is
// where supertest connects from)
const LOAD_BALANCER_IP = '10.0.1.20'
const CLOUDFLARE_IP = '172.70.1.1'
const CLIENT_IP = '203.0.113.7'
const FORGED_IP = '6.6.6.6'

const ipSeenBy = (behindCloudflare: boolean) => {
  const app = express()
  app.set('trust proxy', trustedProxies(behindCloudflare))
  app.get('/', (req, res) => {
    res.send(getIp(req))
  })
  return app
}

describe('getIp', () => {
  it('ignores a forged CF-Connecting-IP when Cloudflare is not in front', async () => {
    const res = await request(ipSeenBy(false))
      .get('/')
      .set('CF-Connecting-IP', FORGED_IP)
      .set('X-Forwarded-For', `${FORGED_IP}, ${CLIENT_IP}, ${LOAD_BALANCER_IP}`)

    expect(res.text).toBe(CLIENT_IP)
  })

  it('finds the visitor behind Cloudflare', async () => {
    const res = await request(ipSeenBy(true))
      .get('/')
      .set(
        'X-Forwarded-For',
        `${FORGED_IP}, ${CLIENT_IP}, ${CLOUDFLARE_IP}, ${LOAD_BALANCER_IP}`,
      )

    expect(res.text).toBe(CLIENT_IP)
  })

  // A Cloudflare Worker can reach the load balancer and set any
  // X-Forwarded-For, so Cloudflare is trusted only while it fronts the app
  it('does not trust Cloudflare when Cloudflare is not in front', async () => {
    const res = await request(ipSeenBy(false))
      .get('/')
      .set(
        'X-Forwarded-For',
        `${FORGED_IP}, ${CLOUDFLARE_IP}, ${LOAD_BALANCER_IP}`,
      )

    expect(res.text).toBe(CLOUDFLARE_IP)
  })
})
