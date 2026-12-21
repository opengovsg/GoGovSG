import httpMocks from 'node-mocks-http'
import { LogoutController } from '..'

describe('LogoutController', () => {
  const controller = new LogoutController()
  it('should destroy session', () => {
    const destroySpy = vi.fn()
    destroySpy.mockImplementation((onDestroy) => onDestroy())
    const okSpy = vi.fn()
    const req = httpMocks.createRequest({
      session: {
        destroy: destroySpy,
      },
    })
    const res: any = httpMocks.createResponse()
    res.ok = okSpy
    controller.logOut(req, res)
    expect(destroySpy).toHaveBeenCalled()
    expect(okSpy).toHaveBeenCalledWith(
      expect.objectContaining({ oneGovSg: false }),
    )
  })

  it('should report a one.gov.sg session', () => {
    const okSpy = vi.fn()
    const req = httpMocks.createRequest({
      session: {
        oneGovSg: true,
        destroy: (onDestroy: () => void) => onDestroy(),
      },
    })
    const res: any = httpMocks.createResponse()
    res.ok = okSpy
    controller.logOut(req, res)
    expect(okSpy).toHaveBeenCalledWith(
      expect.objectContaining({ oneGovSg: true }),
    )
  })

  it('should send server error when no session', () => {
    const serverErrorSpy = vi.fn()
    const okSpy = vi.fn()
    const req = httpMocks.createRequest()
    const res: any = httpMocks.createResponse()
    res.serverError = serverErrorSpy
    res.ok = okSpy
    controller.logOut(req, res)
    expect(serverErrorSpy).toHaveBeenCalled()
    expect(okSpy).not.toHaveBeenCalled()
  })
})
