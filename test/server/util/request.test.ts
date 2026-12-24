import express from 'express'
import request from 'supertest'

import getIp from '../../../src/server/util/request'

// supertest connects from loopback, standing in for the load balancer, which
// connects to the app directly
const CLOUDFLARE_IP = '172.70.1.1'
const CLIENT_IP = '203.0.113.7'
const FORGED_IP = '6.6.6.6'

const ipSeenBy = (proxyHops: number) => {
  const app = express()
  app.set('trust proxy', proxyHops)
  app.get('/', (req, res) => {
    res.send(getIp(req))
  })
  return app
}

describe('getIp', () => {
  it('ignores forged headers with only the load balancer in front', async () => {
    const res = await request(ipSeenBy(1))
      .get('/')
      .set('CF-Connecting-IP', FORGED_IP)
      .set('X-Forwarded-For', `${FORGED_IP}, ${CLIENT_IP}`)

    expect(res.text).toBe(CLIENT_IP)
  })

  it('finds the visitor behind Cloudflare', async () => {
    const res = await request(ipSeenBy(2))
      .get('/')
      .set('X-Forwarded-For', `${FORGED_IP}, ${CLIENT_IP}, ${CLOUDFLARE_IP}`)

    expect(res.text).toBe(CLIENT_IP)
  })
})
