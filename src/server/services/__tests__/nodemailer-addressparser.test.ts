/// <reference types="vitest/globals" />
/// <reference types="node" />

type ParsedAddress = { address: string; name: string }
type AddressParser = (address: string) => ParsedAddress[]

const addressparser = (await import('nodemailer/lib/addressparser'))
  .default as AddressParser

/**
 * Regression tests for nodemailer addressparser.
 * Quoted nested addresses like `"user@gmail.com"@agency.gov.sg` previously
 * misparsed as delivering to gmail.com (fixed in nodemailer >= 7.0.7).
 * v10.6.7 (GHSA-2rr7-3r8j-j22f, GHSA-7j7x-qp4q-rwj3) names no mailbox when
 * parsers disagree on the domain or local part.
 */
describe('nodemailer addressparser', async () => {
  it('does not misroute quoted nested emails to an external domain', async () => {
    const payloads = [
      '"test@gmail.com"@tech.gov.sg',
      '"sample@gmail.com"@tech.gov.sg',
    ]

    payloads.forEach((payload) => {
      const parsed = addressparser(payload)

      expect(parsed).toHaveLength(1)
      expect(parsed[0].address).not.toMatch(/@(gmail|yahoo|outlook)\.com$/i)
      expect(parsed[0].address).toMatch(/@tech\.gov\.sg$/)
    })
  })

  it('parses a normal government email unchanged', async () => {
    const parsed = addressparser('user@tech.gov.sg')

    expect(parsed).toEqual([{ address: 'user@tech.gov.sg', name: '' }])
  })

  it('parses display-name form without changing the mailbox', async () => {
    const parsed = addressparser('Alexis <user@open.gov.sg>')

    expect(parsed).toEqual([{ address: 'user@open.gov.sg', name: 'Alexis' }])
  })

  it('names no mailbox for a second @ after the mailbox (10.6.7)', async () => {
    const parsed = addressparser('user@evil.com @company.com')

    expect(parsed).toHaveLength(1)
    expect(parsed[0].address).toBe('')
  })

  it('names no mailbox for two addresses without a comma (10.6.7)', async () => {
    const parsed = addressparser('user1@test.sg user2@test.sg')

    expect(parsed).toHaveLength(1)
    expect(parsed[0].address).toBe('')
  })
})
