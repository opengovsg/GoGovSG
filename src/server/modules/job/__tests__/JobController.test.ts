import httpMocks from 'node-mocks-http'
import _ from 'lodash'
import express from 'express'

import { JobItemStatusEnum, JobStatusEnum } from '../../../../shared/util/jobs'
import { NotFoundError } from '../../../util/error'
import { JobInformation } from '../interfaces'
import { UserType } from '../../../models/user'

const jobManagementService = {
  createJob: vi.fn(),
  createJobItem: vi.fn(),
  updateJobItemStatus: vi.fn(),
  computeJobStatus: vi.fn(),
  updateJobStatus: vi.fn(),
  getLatestJobForUser: vi.fn(),
  pollJobStatusUpdate: vi.fn(),
  sendJobCompletionEmail: vi.fn(),
}

const sqsService = {
  sendMessage: vi.fn(),
}

const getMockMessageParams = (
  jobUuid: string,
  idx: number,
  params: { shortUrl: string; longUrl: string }[],
) => {
  return {
    jobItemId: `${jobUuid}/${idx}`,
    mappings: params,
  }
}

const { JobController } = await import('..')

const controller = new JobController(jobManagementService, sqsService)

describe('JobController unit test', async () => {
  afterAll(vi.resetModules)

  describe('createAndStartJob tests', async () => {
    const userId = 1
    const longUrl = 'https://google.com'
    const jobParamsList = [
      {
        shortUrl: 'n2io3n110',
        longUrl,
      },
      {
        shortUrl: 'n2io3n121',
        longUrl,
      },
      {
        shortUrl: 'n2io3n122',
        longUrl,
      },
    ]
    const serverError = vi.fn()

    beforeEach(async () => {
      jobManagementService.createJob.mockReset()
      jobManagementService.createJobItem.mockReset()
      sqsService.sendMessage.mockReset()
      serverError.mockClear()
    })

    it('createAndStartJob works with 1 batch', async () => {
      vi.resetModules()
      vi.doMock('../../../config', async () => ({
        ...(await import('../../../../../test/server/config')).configMock,
        qrCodeJobBatchSize: 5,
        logger: {
          error: vi.fn(),
        },
      }))

      const { JobController } = await import('..')

      const controller = new JobController(jobManagementService, sqsService)

      const mockJob = {
        id: userId,
        uuid: 'abc',
      }
      const expectedMockMessageParams = getMockMessageParams(
        mockJob.uuid,
        0,
        jobParamsList,
      )

      const req = httpMocks.createRequest({
        body: { userId, jobParamsList },
      })
      const res = httpMocks.createResponse() as any
      res.serverError = serverError

      jobManagementService.createJob.mockResolvedValue(mockJob)
      jobManagementService.createJobItem.mockResolvedValue({})
      sqsService.sendMessage.mockResolvedValue({})

      await controller.createAndStartJob(req, res)

      expect(jobManagementService.createJob).toHaveBeenCalledWith(userId)
      expect(jobManagementService.createJobItem).toHaveBeenCalledWith({
        jobItemId: `${mockJob.uuid}/0`,
        params: <JSON>(<unknown>expectedMockMessageParams),
        jobId: mockJob.id,
      })
      expect(sqsService.sendMessage).toHaveBeenCalledWith(
        expectedMockMessageParams,
      )
    })

    it('createAndStartJob works with multiple batch', async () => {
      const qrCodeJobBatchSize = 1
      vi.resetModules()
      vi.doMock('../../../config', async () => ({
        ...(await import('../../../../../test/server/config')).configMock,
        qrCodeJobBatchSize,
        logger: {
          error: vi.fn(),
        },
      }))

      const { JobController } = await import('..')

      const controller = new JobController(jobManagementService, sqsService)

      const mockJob = {
        id: userId,
        uuid: 'abc',
      }

      const jobBatches = _.chunk(jobParamsList, qrCodeJobBatchSize)

      const expectedCreateJobItemArgs = jobBatches.map((jobBatch, idx) => {
        return {
          params: <JSON>(
            (<unknown>getMockMessageParams(mockJob.uuid, idx, jobBatch))
          ),
          jobId: mockJob.id,
          jobItemId: `${mockJob.uuid}/${idx}`,
        }
      })

      const expectedSendMessageArgs = jobBatches.map((jobBatch, idx) =>
        getMockMessageParams(mockJob.uuid, idx, jobBatch),
      )

      const req = httpMocks.createRequest({
        body: { userId, jobParamsList },
      })
      const res = httpMocks.createResponse() as any
      res.serverError = serverError

      jobManagementService.createJob.mockResolvedValue(mockJob)
      jobManagementService.createJobItem.mockResolvedValue({})
      sqsService.sendMessage.mockResolvedValue({})

      await controller.createAndStartJob(req, res)

      expect(jobManagementService.createJob).toHaveBeenCalledWith(userId)
      expect(jobManagementService.createJobItem).toHaveBeenCalledTimes(
        jobBatches.length,
      )
      expectedCreateJobItemArgs.forEach((arg, index) =>
        expect(jobManagementService.createJobItem).toHaveBeenNthCalledWith(
          index + 1,
          arg,
        ),
      ) // toHaveBeenNthCalledWith is 1 indexed
      expect(sqsService.sendMessage).toHaveBeenCalledTimes(jobBatches.length)
      expectedSendMessageArgs.forEach((arg, index) =>
        expect(sqsService.sendMessage).toHaveBeenNthCalledWith(index + 1, arg),
      ) // toHaveBeenNthCalledWith is 1 indexed
    })

    it('createAndStartJob does not start job if jobParamsList is empty', async () => {
      const req = httpMocks.createRequest({
        body: { userId, jobParamsList: [] },
      })

      const res = httpMocks.createResponse() as any
      res.serverError = serverError
      await controller.createAndStartJob(req, res)

      expect(jobManagementService.createJob).not.toHaveBeenCalled()
      expect(jobManagementService.createJobItem).not.toHaveBeenCalled()
      expect(sqsService.sendMessage).not.toHaveBeenCalled()
    })

    it('createAndStartJob does not start job if no jobParamsList', async () => {
      const req = httpMocks.createRequest({
        body: { userId },
      })

      const res = httpMocks.createResponse() as any
      res.serverError = serverError
      await controller.createAndStartJob(req, res)

      expect(jobManagementService.createJob).not.toHaveBeenCalled()
      expect(jobManagementService.createJobItem).not.toHaveBeenCalled()
      expect(sqsService.sendMessage).not.toHaveBeenCalled()
    })
  })

  describe('updateJobItem', async () => {
    const badRequest = vi.fn()
    const ok = vi.fn()

    beforeEach(async () => {
      badRequest.mockClear()
      ok.mockClear()
    })

    it('updateJobItem adds jobItem to req body if update is successful', async () => {
      const req = httpMocks.createRequest({
        body: { jobItemId: 1, status: { isSuccess: true, errorMessage: ' ' } },
      })
      const res = httpMocks.createResponse() as any
      const next = vi.fn() as unknown as express.NextFunction
      res.badRequest = badRequest
      res.ok = ok

      const mockUpdatedJobItem = {
        status: JobItemStatusEnum.Success,
        message: '',
        params: <JSON>(<unknown>{ testParams: 'hello' }),
        jobId: 2,
        jobItemId: 'abc/0',
        id: 0,
      }

      jobManagementService.updateJobItemStatus.mockReturnValue(
        mockUpdatedJobItem,
      )

      await controller.updateJobItem(req, res, next)

      expect(jobManagementService.updateJobItemStatus).toHaveBeenCalled()
      expect(req.body.jobId).toStrictEqual(mockUpdatedJobItem.jobId)
      expect(res.ok).toHaveBeenCalled()
      expect(res.badRequest).not.toHaveBeenCalled()
    })

    it('updateJobItem does not add jobItem to req body if update is not successful', async () => {
      const req = httpMocks.createRequest({
        body: { jobItemId: 24, status: { isSuccess: true, errorMessage: ' ' } },
      })
      const res = httpMocks.createResponse() as any
      const next = vi.fn() as unknown as express.NextFunction
      res.badRequest = badRequest
      res.ok = ok
      const responseSpy = vi.spyOn(res, 'status')

      jobManagementService.updateJobItemStatus.mockRejectedValue(
        new NotFoundError('Job item not found'),
      )

      await controller.updateJobItem(req, res, next)

      expect(jobManagementService.updateJobItemStatus).toHaveBeenCalled()
      expect(req.body).not.toHaveProperty('jobId')
      expect(res.ok).not.toHaveBeenCalled()
      expect(responseSpy).toHaveBeenCalledWith(404)
    })
  })

  describe('updateJob', async () => {
    beforeEach(async () => {
      jobManagementService.updateJobStatus.mockClear()
      jobManagementService.sendJobCompletionEmail.mockClear()
    })

    it('should call jobManagementService.sendJobCompletionEmail if job status changes', async () => {
      const req = httpMocks.createRequest({
        body: { jobId: 1 },
      })
      const updatedJob = {
        id: 1,
        uuid: 'abc',
        status: JobStatusEnum.Success,
        userId: 1,
      }
      jobManagementService.updateJobStatus.mockResolvedValue(updatedJob)
      jobManagementService.sendJobCompletionEmail.mockResolvedValue(undefined)

      await controller.updateJob(req)

      expect(jobManagementService.updateJobStatus).toHaveBeenCalledWith(1)
      expect(jobManagementService.sendJobCompletionEmail).toHaveBeenCalledWith(
        1,
      )
    })

    it('should not call jobManagementService.sendJobCompletionEmail if job status does not change', async () => {
      const req = httpMocks.createRequest({
        body: { jobId: 1 },
      })
      const updatedJob = {
        id: 1,
        uuid: 'abc',
        status: JobStatusEnum.InProgress,
        userId: 1,
      }
      jobManagementService.updateJobStatus.mockResolvedValue(updatedJob)

      await controller.updateJob(req)

      expect(jobManagementService.updateJobStatus).toHaveBeenCalledWith(1)
      expect(
        jobManagementService.sendJobCompletionEmail,
      ).not.toHaveBeenCalledWith(1)
    })

    it('should fail and log error if jobManagementService.updateJobStatus fails', async () => {
      const req = httpMocks.createRequest({
        body: { jobId: 1 },
      })
      jobManagementService.updateJobStatus.mockRejectedValue(
        new NotFoundError('Job not found'),
      )

      await controller.updateJob(req)

      expect(jobManagementService.updateJobStatus).toHaveBeenCalledWith(1)
      expect(jobManagementService.sendJobCompletionEmail).not.toHaveBeenCalled()
    })

    describe('getLatestJob', async () => {
      const ok = vi.fn()
      const serverError = vi.fn()

      beforeEach(async () => {
        ok.mockClear()
        serverError.mockClear()
      })

      it('should succeed and respond with jobInformation if jobManagementService.getLatestJob returns information', async () => {
        const userId = 2
        const req = httpMocks.createRequest({
          body: { userId },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.serverError = serverError

        const mockJobInformation = {
          job: {
            id: 1,
            uuid: 'abc',
            status: JobStatusEnum.Success,
            userId: 2,
          },
          jobItemUrls: ['https://bucket.com/abc/0', 'https://bucket.com/abc/1'],
        } as unknown as JobInformation
        jobManagementService.getLatestJobForUser.mockResolvedValue(
          mockJobInformation,
        )

        await controller.getLatestJob(req, res)
        expect(jobManagementService.getLatestJobForUser).toHaveBeenCalledWith(
          userId,
        )
        expect(res.ok).toHaveBeenCalledWith(mockJobInformation)
        expect(res.serverError).not.toHaveBeenCalled()
      })

      it('should respond with res.ok if jobManagementService.getLatestJob is unable to find a job for user', async () => {
        const userId = 2
        const req = httpMocks.createRequest({
          body: { userId },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.serverError = serverError

        jobManagementService.getLatestJobForUser.mockRejectedValue(
          new NotFoundError('No jobs found'),
        )

        await controller.getLatestJob(req, res)
        expect(jobManagementService.getLatestJobForUser).toHaveBeenCalledWith(
          userId,
        )
        expect(res.ok).toHaveBeenCalled()
        expect(res.serverError).not.toHaveBeenCalled()
      })

      it('should respond with badRequest if jobManagementService.getLatestJob fails', async () => {
        const controller = new JobController(jobManagementService, sqsService)
        const userId = 2
        const req = httpMocks.createRequest({
          body: { userId },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.serverError = serverError

        jobManagementService.getLatestJobForUser.mockRejectedValue(new Error())

        await controller.getLatestJob(req, res)
        expect(jobManagementService.getLatestJobForUser).toHaveBeenCalledWith(
          userId,
        )
        expect(res.ok).not.toHaveBeenCalled()
        expect(res.serverError).toHaveBeenCalled()
      })
    })

    describe('pollJobStatusUpdate', async () => {
      const ok = vi.fn()
      const notFound = vi.fn()
      const userCredentials = {
        id: 2,
        email: 'hello@open.gov.sg',
      } as UserType

      beforeEach(async () => {
        ok.mockClear()
        notFound.mockClear()
      })

      it('should respond with jobInformation if jobManagementService.pollJobStatusUpdate succeeds', async () => {
        const jobId = 4
        const req = httpMocks.createRequest({
          query: { jobId },
          session: { user: userCredentials },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.notFound = notFound

        const mockJobInformation = {
          job: {
            id: 1,
            uuid: 'abc',
            status: JobStatusEnum.Success,
            userId: 2,
          },
          jobItemUrls: ['https://bucket.com/abc/0', 'https://bucket.com/abc/1'],
        } as unknown as JobInformation

        jobManagementService.pollJobStatusUpdate.mockResolvedValue(
          mockJobInformation,
        )

        await controller.pollJobStatusUpdate(req, res)
        expect(jobManagementService.pollJobStatusUpdate).toHaveBeenCalledWith(
          userCredentials.id,
          jobId,
        )
        expect(res.ok).toHaveBeenCalledWith(mockJobInformation)
        expect(res.notFound).not.toHaveBeenCalled()
      })

      it('should respond with notFound if jobManagementService.pollJobStatusUpdate is unable to find job', async () => {
        const jobId = 4
        const req = httpMocks.createRequest({
          query: { jobId },
          session: { user: userCredentials },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.notFound = notFound

        jobManagementService.pollJobStatusUpdate.mockRejectedValue(
          new NotFoundError(''),
        )

        await controller.pollJobStatusUpdate(req, res)
        expect(res.notFound).toHaveBeenCalled()
        expect(res.ok).not.toHaveBeenCalled()
      })

      it('should throw 408 if jobManagementService.pollJobStatusUpdate exceeds long polling timeout', async () => {
        const jobId = 4
        const req = httpMocks.createRequest({
          query: { jobId },
          session: { user: userCredentials },
        })
        const res = httpMocks.createResponse() as any
        res.ok = ok
        res.send = vi.fn()
        res.status = vi.fn(() => res)
        res.notFound = notFound

        jobManagementService.pollJobStatusUpdate.mockRejectedValue(
          new Error('Exceeded max attempts'),
        )

        await controller.pollJobStatusUpdate(req, res)
        expect(jobManagementService.pollJobStatusUpdate).toHaveBeenCalledWith(
          userCredentials.id,
          jobId,
        )
        expect(res.status).toHaveBeenCalledWith(408)
        expect(res.ok).not.toHaveBeenCalled()
        expect(res.notFound).not.toHaveBeenCalled()
      })
    })
  })
})
