import { MailBody } from '../email'
import {
  BULK_QR_DOWNLOAD_FORMATS,
  BULK_QR_DOWNLOAD_MAPPINGS,
} from '../../../shared/constants'

/**
 * Unit tests for Mailer.
 */
describe('Mailer tests', async () => {
  const testMailBody = {
    to: 'alexis@open.gov.sg',
    body: 'Hi',
    subject: 'Hi from postman',
    senderDomain: 'go.gov.sg',
  } as MailBody

  const mockFetch = vi.fn()

  beforeEach(async () => {
    vi.resetModules()
    mockFetch.mockReset()
  })

  afterAll(vi.resetModules)

  describe('sendPostmanMail', async () => {
    it('should throw error if postman api key is undefined', async () => {
      vi.doMock('../../config', async () => ({
        ...(await import('../../../../test/server/config')).configMock,
        logger: console,
        postmanApiKey: '',
      }))
      const { MailerNode } = await import('../email')
      const service = new MailerNode()

      await expect(service.sendPostmanMail(testMailBody)).rejects.toThrow()
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should throw error if postman api url is undefined', async () => {
      vi.doMock('../../config', async () => ({
        ...(await import('../../../../test/server/config')).configMock,
        logger: console,
        postmanApiUrl: '',
        postmanApiKey: 'hey',
      }))
      const { MailerNode } = await import('../email')
      const service = new MailerNode()

      await expect(service.sendPostmanMail(testMailBody)).rejects.toThrow()
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should throw error if postman fails to send mail', async () => {
      vi.doMock('cross-fetch', () => ({ default: mockFetch }))
      vi.doMock('../../config', async () => ({
        ...(await import('../../../../test/server/config')).configMock,
        logger: console,
        postmanApiKey: 'key',
        postmanApiUrl: 'url',
      }))
      const { MailerNode } = await import('../email')
      const service = new MailerNode()

      mockFetch.mockResolvedValue({ ok: false })

      await expect(service.sendPostmanMail(testMailBody)).rejects.toThrow()
      expect(mockFetch).toHaveBeenCalled()
    })
  })

  describe('sendTransporterMail', async () => {
    it('should throw error if transporter fails to send mail', async () => {
      const sendMailMock = vi.fn((_, callback) => {
        const err = new Error('error')
        callback(err, null)
      })
      vi.doMock('nodemailer', () => ({
        default: {
          createTransport: vi.fn().mockImplementation(() => ({
            sendMail: sendMailMock,
          })),
        },
      }))

      const { MailerNode } = await import('../email')
      const service = new MailerNode()
      service.initMailer()
      await expect(service.sendTransporterMail(testMailBody)).rejects.toThrow()
      expect(sendMailMock).toHaveBeenCalled()
    })
  })

  describe('sendMail', async () => {
    it('should send via nodemailer by default', async () => {
      const sendMailMock = vi.fn((_, callback) => callback())
      vi.doMock('nodemailer', () => ({
        default: {
          createTransport: vi.fn().mockImplementation(() => ({
            sendMail: sendMailMock,
          })),
        },
      }))

      const { MailerNode } = await import('../email')
      const service = new MailerNode()
      service.initMailer()
      await service.sendMail(testMailBody)
      expect(sendMailMock).toHaveBeenCalled()
    })

    it('should send via Postman if activatePostmanFallback is true', async () => {
      vi.doMock('cross-fetch', () => ({ default: mockFetch }))
      vi.doMock('../../config', async () => ({
        ...(await import('../../../../test/server/config')).configMock,
        logger: console,
        activatePostmanFallback: true,
        postmanApiKey: 'key',
        postmanApiUrl: 'url',
      }))
      const { MailerNode } = await import('../email')
      const service = new MailerNode()

      const postmanSpy = vi.spyOn(service, 'sendPostmanMail')
      mockFetch.mockResolvedValue({ ok: true })

      await service.sendMail(testMailBody)
      expect(postmanSpy).toHaveBeenCalledWith(testMailBody)
      expect(mockFetch).toHaveBeenCalled()
    })
  })

  describe('mailOTP', async () => {
    const ogUrl = 'gogo.sg'
    const otpExpiry = 300
    const domainVariant = 'go.gov.sg'

    vi.doMock('../../config', async () => ({
      ...(await import('../../../../test/server/config')).configMock,
      ogUrl,
      otpExpiry,
      logger: console,
    }))
    const { MailerNode } = await import('../email')
    const service = new MailerNode()
    const sendMailSpy = vi.spyOn(service, 'sendMail').mockReturnValue(undefined)

    beforeEach(async () => {
      sendMailSpy.mockClear()
    })

    it('should not send mail if otp is undefined', async () => {
      const testEmail = 'test@email.com'
      const testOtp = undefined
      const testIp = '1.1.1.1'

      await service.mailOTP(testEmail, testOtp, testIp)
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should not send mail if email is undefined', async () => {
      const testEmail = undefined
      const testOtp = '111111'
      const testIp = '1.1.1.1'

      await service.mailOTP(testEmail, testOtp, testIp)
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should send an email with the OTP and IP address', async () => {
      const testEmail = 'user@example.com'
      const testOtp = '111111'
      const testIp = '1.1.1.1'

      const expectedBody = `Your OTP is <b>111111</b>. It will expire in ${Math.floor(
        otpExpiry / 60,
      )} minutes.
    Please use this to login to your account.
    <p>If your OTP does not work, please request for a new one at ${ogUrl} on the internet.</p>
    <p>This login attempt was made from the IP: 1.1.1.1. If you did not attempt to log in, you may choose to ignore this email or investigate this IP address further.</p>`

      await service.mailOTP(testEmail, testOtp, testIp)
      expect(sendMailSpy).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: `One-Time Password (OTP) for ${domainVariant}`,
        body: expectedBody,
      })
    })
  })

  describe('mailJobSuccess', async () => {
    const { MailerNode } = await import('../email')
    const service = new MailerNode()
    const sendMailSpy = vi.spyOn(service, 'sendMail').mockReturnValue(undefined)
    const domainVariant = 'go.gov.sg'

    beforeEach(async () => {
      sendMailSpy.mockClear()
    })

    it('should not send mail if email is undefined', async () => {
      // Email not specified
      await service.mailJobSuccess(null, ['downloadLink1', 'downloadLink2'])
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should not send mail if download links is undefined', async () => {
      // Download links not specified
      await service.mailJobSuccess('test@email.com', null)
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should call sendMail with the correct email body if email and downloadLinks are specified', async () => {
      const downloadLinks = ['downloadLink1', 'downloadLink2']

      const expectedSubject = `[${domainVariant}] QR code generation for your links is successful`
      const expectedBody = `Your links have been successfully generated from your csv file.

        <p>Download QR codes for your links (PNG): ${downloadLinks.map(
          (downloadLink) =>
            `<a href="${downloadLink}/${
              BULK_QR_DOWNLOAD_MAPPINGS[BULK_QR_DOWNLOAD_FORMATS.PNG]
            }?x-source=email" target="_blank">here </a>`,
        )}</p>
        <p>Download QR codes for your links (SVG): ${downloadLinks.map(
          (downloadLink) =>
            `<a href="${downloadLink}/${
              BULK_QR_DOWNLOAD_MAPPINGS[BULK_QR_DOWNLOAD_FORMATS.SVG]
            }?x-source=email" target="_blank">here </a>`,
        )}</p>
      `

      await service.mailJobSuccess('test@email.com', downloadLinks)
      expect(sendMailSpy).toHaveBeenCalledWith({
        to: 'test@email.com',
        body: expectedBody,
        subject: expectedSubject,
      })
    })
  })

  describe('mailJobFailure', async () => {
    const { MailerNode } = await import('../email')
    const service = new MailerNode()
    const sendMailSpy = vi.spyOn(service, 'sendMail').mockReturnValue(undefined)
    const domainVariant = 'go.gov.sg'

    beforeEach(async () => {
      sendMailSpy.mockClear()
    })

    it('should not send mail if email is undefined', async () => {
      // Email not specified
      await service.mailJobFailure(null)
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should call sendMail with the correct email body if email is specified', async () => {
      const expectedSubject = `[${domainVariant}] QR code generation for your links has failed`
      const expectedBody = `Bulk generation of QR codes from your csv file has failed.

        <p>You can still login to <a href="https://${domainVariant}/#/login" target="_blank">${domainVariant}</a> and download the QR codes for your links individually.</p>
      `

      await service.mailJobFailure('test@email.com')
      expect(sendMailSpy).toHaveBeenCalledWith({
        to: 'test@email.com',
        body: expectedBody,
        subject: expectedSubject,
      })
    })
  })

  describe('mailDeactivatedMaliciousShortUrl', async () => {
    const { MailerNode } = await import('../email')
    const service = new MailerNode()
    const sendMailSpy = vi.spyOn(service, 'sendMail').mockReturnValue(undefined)

    beforeEach(async () => {
      sendMailSpy.mockClear()
    })

    it('should not send mail if email is undefined', async () => {
      // Arrange
      const email = null
      const shortUrl = 'shortUrl'

      // Act
      await service.mailDeactivatedMaliciousShortUrl(email, shortUrl)

      // Assert
      expect(sendMailSpy).not.toHaveBeenCalled()
    })

    it('should call sendMail with the correct email body if email and shortUrl are specified', async () => {
      // Arrange
      const shortUrl = 'shortUrl'
      const email = 'test@example.com'

      // Act
      await service.mailDeactivatedMaliciousShortUrl(email, shortUrl)

      // Assert
      expect(sendMailSpy).toHaveBeenCalledWith({
        to: email,
        body: expect.any(String),
        subject: expect.any(String),
      })
    })
  })
})
