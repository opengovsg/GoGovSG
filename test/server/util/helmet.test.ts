import express from 'express'
import request from 'supertest'
import securityHeaders from '../../../src/server/util/helmet'

// Pins every security header byte-for-byte. A diff here means browsers
// will see different headers: review it, don't just update the snapshot.
async function headersFor(...args: Parameters<typeof securityHeaders>) {
  const app = express()
  app.use(securityHeaders(...args))
  app.get('/', (_, res) => {
    res.send('ok')
  })
  const { headers } = await request(app).get('/')
  const {
    date,
    etag,
    'content-length': _cl,
    'content-type': _ct,
    connection,
    'keep-alive': _ka,
    ...rest
  } = headers
  return rest
}

describe('helmet security headers', () => {
  it('enforces CSP without a report URI', async () => {
    expect(
      await headersFor('bucket.example', undefined, false),
    ).toMatchSnapshot()
  })

  it('report-only CSP with a report URI', async () => {
    expect(
      await headersFor('bucket.example', 'https://report.example/csp', true),
    ).toMatchSnapshot()
  })
})
