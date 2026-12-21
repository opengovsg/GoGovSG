import {
  JobItemStatusEnum,
  JobStatusEnum,
} from '../../../../../shared/util/jobs'
import { NotFoundError } from '../../../../util/error'
import { JobManagementService } from '..'
import { JobInformation, JobItemCallbackStatus } from '../../interfaces'
import { JobItemType, JobType } from '../../../../models/job'

const mockJobRepository = {
  findById: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  findLatestJobForUser: vi.fn(),
  findJobForUser: vi.fn(),
}

const mockJobItemRepository = {
  findJobItemsByJobId: vi.fn(),
  findByJobItemId: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}

const mockUserRepository = {
  findById: vi.fn(),
  findByEmail: vi.fn(),
  findOrCreateWithEmail: vi.fn(),
  findOneUrlForUser: vi.fn(),
  findUserByUrl: vi.fn(),
  findUrlsForUser: vi.fn(),
  saveApiKeyHash: vi.fn(),
  findUserByApiKey: vi.fn(),
  hasApiKey: vi.fn(),
}

const mockMailer = {
  initMailer: vi.fn(),
  mailOTP: vi.fn(),
  mailJobFailure: vi.fn(),
  mailJobSuccess: vi.fn(),
  mailDeactivatedMaliciousShortUrl: vi.fn(),
}

const service = new JobManagementService(
  mockJobRepository,
  mockJobItemRepository,
  mockUserRepository,
  mockMailer,
)

describe('JobManagementService tests', async () => {
  describe('createJob', async () => {
    it('should throw error if user creating job does not exist', async () => {
      mockUserRepository.findById.mockResolvedValue(null)

      await expect(service.createJob(2)).rejects.toThrow(
        new NotFoundError('User not found'),
      )
      expect(mockJobRepository.create).not.toHaveBeenCalled()
    })

    it('should create job and return created job if success', async () => {
      const mockUserId = 1
      const mockUser = {
        userId: mockUserId,
      }
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
        status: JobStatusEnum.InProgress,
      }
      mockUserRepository.findById.mockResolvedValue(mockUser)
      mockJobRepository.create.mockResolvedValue(mockJob)

      expect(await service.createJob(mockUserId)).toStrictEqual(mockJob)
      expect(mockJobRepository.create).toHaveBeenCalled()
    })
  })

  describe('createJobItem', async () => {
    it('should throw error if job does not exist', async () => {
      const mockJobItemParams = {
        params: <JSON>(<unknown>{ testParams: 'hello world' }),
        jobId: 1,
        jobItemId: 'abc/0',
      }
      mockJobRepository.findById.mockResolvedValue(null)
      await expect(service.createJobItem(mockJobItemParams)).rejects.toThrow(
        new NotFoundError('Job not found'),
      )
      expect(mockJobItemRepository.create).not.toHaveBeenCalled()
    })

    it('should create job item and return created job item if success', async () => {
      const mockUserId = 1
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 1,
        status: JobStatusEnum.InProgress,
      }
      const mockJobItemParams = {
        params: <JSON>(<unknown>{ testParams: 'hello world' }),
        jobId: 1,
        jobItemId: 'abc/0',
      }
      const mockCreatedJobItem = {
        ...mockJobItemParams,
        status: JobItemStatusEnum.InProgress,
        message: '',
      }
      mockJobRepository.findById.mockResolvedValue(mockJob)
      mockJobItemRepository.create.mockResolvedValue(mockCreatedJobItem)

      expect(await service.createJobItem(mockJobItemParams)).toStrictEqual(
        mockCreatedJobItem,
      )
      expect(mockJobItemRepository.create).toHaveBeenCalled()
    })
  })

  describe('updateJobItemStatus', async () => {
    beforeEach(async () => {
      vi.clearAllMocks()
    })

    it('should throw error if job item does not exist', async () => {
      const jobItemId = 'abc/0'
      const updateJobItemStatus = {
        isSuccess: false,
        errorMessage: 'Unable to complete job',
      } as JobItemCallbackStatus
      mockJobItemRepository.findByJobItemId.mockResolvedValue(null)

      await expect(
        service.updateJobItemStatus(jobItemId, updateJobItemStatus),
      ).rejects.toThrow(new NotFoundError('Job item not found'))

      expect(mockJobItemRepository.findByJobItemId).toHaveBeenCalledWith(
        jobItemId,
      )
      expect(mockJobItemRepository.update).not.toHaveBeenCalled()
    })

    it('if jobItem exists and job item failed, update job item and return updated job item', async () => {
      const jobItemId = 'abc/0'
      const currJobItem = {
        status: JobItemStatusEnum.InProgress,
        message: '',
        params: <JSON>(<unknown>{ testParams: 'hello world' }),
        jobId: 1,
        jobItemId,
      }
      const updateStatus = {
        isSuccess: false,
        errorMessage: 'Unable to complete job',
      } as JobItemCallbackStatus

      const updateChanges = {
        status: JobItemStatusEnum.Failure,
        message: 'Unable to complete job',
      }
      const updatedJobItem = {
        ...currJobItem,
        ...updateChanges,
      }

      mockJobItemRepository.findByJobItemId.mockResolvedValue(currJobItem)
      mockJobItemRepository.update.mockResolvedValue(updatedJobItem)

      await expect(
        service.updateJobItemStatus(jobItemId, updateStatus),
      ).resolves.toEqual(updatedJobItem)
      expect(mockJobItemRepository.findByJobItemId).toHaveBeenCalledWith(
        jobItemId,
      )
      expect(mockJobItemRepository.update).toHaveBeenCalledWith(
        currJobItem,
        updateChanges,
      )
    })

    it('if jobItem exists and job item succeeded, update job item and return updated job item', async () => {
      const jobItemId = 'abc/0'
      const currJobItem = {
        status: JobItemStatusEnum.InProgress,
        message: '',
        params: <JSON>(<unknown>{ testParams: 'hello world' }),
        jobId: 1,
        jobItemId,
      }
      const updateStatus = {
        isSuccess: true,
      } as JobItemCallbackStatus

      const updateChanges = {
        status: JobItemStatusEnum.Success,
        message: '',
      }
      const updatedJobItem = {
        ...currJobItem,
        ...updateChanges,
      }

      mockJobItemRepository.findByJobItemId.mockResolvedValue(currJobItem)
      mockJobItemRepository.update.mockResolvedValue(updatedJobItem)

      await expect(
        service.updateJobItemStatus(jobItemId, updateStatus),
      ).resolves.toEqual(updatedJobItem)
      expect(mockJobItemRepository.findByJobItemId).toHaveBeenCalledWith(
        jobItemId,
      )
      expect(mockJobItemRepository.update).toHaveBeenCalledWith(
        currJobItem,
        updateChanges,
      )
    })
  })

  describe('computeJobStatus', async () => {
    it('should return JobStatusEnum.Failure if any job item fails', async () => {
      const mockJobItems = [
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: `abc/0`,
          id: 0,
        },
        {
          status: JobItemStatusEnum.InProgress,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: `abc/1`,
          id: 1,
        },
        {
          status: JobItemStatusEnum.Failure,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/2',
          id: 2,
        },
      ] as JobItemType[]

      expect(service.computeJobStatus(mockJobItems)).toStrictEqual(
        JobStatusEnum.Failure,
      )
    })

    it('should return JobStatus.InProgress if no job item has failed and at least one job item is still in progress', async () => {
      const mockJobItems = [
        {
          status: JobItemStatusEnum.InProgress,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/0',
          id: 0,
        },
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/1',
          id: 1,
        },
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/2',
          id: 2,
        },
      ] as JobItemType[]

      expect(service.computeJobStatus(mockJobItems)).toStrictEqual(
        JobItemStatusEnum.InProgress,
      )
    })

    it('should return JobStatus.Success only if all job items are successful', async () => {
      const mockJobItems = [
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/0',
          id: 0,
        },
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/1',
          id: 1,
        },
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 1,
          jobItemId: 'abc/2',
          id: 2,
        },
      ] as JobItemType[]

      expect(service.computeJobStatus(mockJobItems)).toStrictEqual(
        JobItemStatusEnum.Success,
      )
    })
  })

  describe('updateJobStatus', async () => {
    const spy = vi.spyOn(service, 'computeJobStatus')

    beforeAll(async () => {
      mockJobItemRepository.findByJobItemId.mockClear()
      mockJobRepository.findById.mockClear()
      spy.mockClear()
    })

    it('should throw error if job does not exist', async () => {
      mockJobRepository.findById.mockResolvedValue(null)

      await expect(service.updateJobStatus(2)).rejects.toThrow(
        new NotFoundError('Job not found'),
      )
      expect(mockJobItemRepository.findJobItemsByJobId).not.toHaveBeenCalled()
      expect(spy).not.toHaveBeenCalled()
    })

    it('should throw error if job has no job items', async () => {
      const mockUserId = 1
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
        status: JobStatusEnum.InProgress,
      }
      mockJobRepository.findById.mockResolvedValue(mockJob)
      mockJobItemRepository.findJobItemsByJobId.mockResolvedValue([])

      await expect(service.updateJobStatus(2)).rejects.toThrow(
        new Error('Job does not have any job items'),
      )
      expect(spy).not.toHaveBeenCalled()
    })

    it('should call computeJobStatus and update job status if job status has changed', async () => {
      const mockUserId = 1
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
        status: JobStatusEnum.InProgress,
      }
      const mockJobItems = [
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 2,
          jobItemId: 'abc/0',
          id: 0,
        },
      ] as JobItemType[]
      const updatedMockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
        status: JobStatusEnum.Success,
      }
      mockJobRepository.findById.mockResolvedValue(mockJob)
      mockJobItemRepository.findJobItemsByJobId.mockResolvedValue(mockJobItems)
      mockJobRepository.update.mockResolvedValue(updatedMockJob)

      await expect(service.updateJobStatus(2)).resolves.toStrictEqual(
        updatedMockJob,
      )

      expect(spy).toHaveBeenCalledTimes(1)
      expect(mockJobRepository.update).toHaveBeenCalledWith(mockJob, {
        status: JobStatusEnum.Success,
      })
    })
  })

  describe('getJobInformation', async () => {
    beforeEach(async () => {
      mockJobItemRepository.findJobItemsByJobId.mockClear()
      mockJobRepository.findById.mockClear()
    })

    it('should throw error if job does not exist', async () => {
      mockJobRepository.findById.mockResolvedValue(null)
      await expect(service.getJobInformation(2)).rejects.toThrow(
        new NotFoundError('Job not found'),
      )
      expect(mockJobItemRepository.findJobItemsByJobId).not.toHaveBeenCalled()
    })

    it('should throw error if job has no job items', async () => {
      const mockUserId = 1
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
      }
      mockJobRepository.findById.mockResolvedValue(mockJob)
      mockJobItemRepository.findJobItemsByJobId.mockResolvedValue([])
      await expect(service.getJobInformation(2)).rejects.toThrow(
        new Error('Job does not have any job items'),
      )
    })

    it('should return job and jobItemUrls if successfully retrieved', async () => {
      vi.resetModules()
      vi.doMock('../../../../config', async () => ({
        ...(await import('../../../../../../test/server/config')).configMock,
        qrCodeBucketUrl: 'https://bucket.com',
      }))

      const { JobManagementService } = await import('..')

      const service = new JobManagementService(
        mockJobRepository,
        mockJobItemRepository,
        mockUserRepository,
      )

      const mockUserId = 1
      const mockJob = {
        uuid: 'abc',
        userId: mockUserId,
        id: 2,
        status: JobStatusEnum.Success,
      }
      const mockJobItems = [
        {
          status: JobItemStatusEnum.Success,
          message: '',
          params: <JSON>(<unknown>{ testParams: 'hello' }),
          jobId: 2,
          jobItemId: 'abc/0',
          id: 1,
        },
      ]
      mockJobRepository.findById.mockResolvedValue(mockJob)
      mockJobItemRepository.findJobItemsByJobId.mockResolvedValue(mockJobItems)
      await expect(service.getJobInformation(2)).resolves.toStrictEqual({
        job: mockJob,
        jobItemUrls: ['https://bucket.com/abc/0'],
      })
    })
  })

  describe('getLatestJobForUser', async () => {
    const spy = vi.spyOn(service, 'getJobInformation')

    beforeEach(async () => {
      spy.mockClear()
    })

    it('should throw error if user has no jobs', async () => {
      mockJobRepository.findLatestJobForUser.mockResolvedValue(null)

      await expect(service.getLatestJobForUser(2)).rejects.toThrow(
        new NotFoundError('No jobs found'),
      )
      expect(spy).not.toHaveBeenCalled()
    })

    it('should retrieve job information and return successfully', async () => {
      const mockJob = {
        uuid: 'abc',
        userId: 2,
        id: 4,
        status: JobStatusEnum.Success,
      } as unknown as JobType
      const mockJobInformation = {
        job: mockJob,
        jobItemUrls: ['https://bucket.com/abc/0'],
      } as JobInformation
      mockJobRepository.findLatestJobForUser.mockResolvedValue(mockJob)
      spy.mockImplementation(() => Promise.resolve(mockJobInformation))

      await expect(service.getLatestJobForUser(2)).resolves.toStrictEqual(
        mockJobInformation,
      )
      expect(spy).toHaveBeenCalledWith(4)
    })
  })

  describe('pollJobStatusUpdate', async () => {
    it('should throw error if user has no jobs', async () => {
      mockJobRepository.findJobForUser.mockResolvedValue(null)

      await expect(service.pollJobStatusUpdate(2, 5)).rejects.toThrow(
        new NotFoundError('Job not found'),
      )
    })

    it('should throw an error if the max attempts are exceeded', async () => {
      vi.resetModules()
      vi.doMock('../../../../config', async () => ({
        ...(await import('../../../../../../test/server/config')).configMock,
        jobPollAttempts: 2,
        jobPollInterval: 1,
      }))
      const { JobManagementService } = await import('..')
      const service = new JobManagementService(
        mockJobRepository,
        mockJobItemRepository,
        mockUserRepository,
        mockMailer,
      )

      mockJobRepository.findJobForUser.mockReturnValueOnce({})
      const getJobInformationSpy = vi
        .spyOn(service, 'getJobInformation')
        .mockImplementation(() => ({
          job: { status: JobStatusEnum.InProgress },
          jobItemUrls: ['a', 'b'],
        }))

      await expect(service.pollJobStatusUpdate(1, 1)).rejects.toThrow(
        'Exceeded max attempts',
      )
      expect(getJobInformationSpy).toHaveBeenCalledTimes(2)
    })

    it('should resolve with the updated job information if the job status has changed', async () => {
      vi.resetModules()
      vi.doMock('../../../../config', async () => ({
        ...(await import('../../../../../../test/server/config')).configMock,
        jobPollAttempts: 2,
        jobPollInterval: 1,
      }))
      const { JobManagementService } = await import('..')
      const service = new JobManagementService(
        mockJobRepository,
        mockJobItemRepository,
        mockUserRepository,
        mockMailer,
      )

      mockJobRepository.findJobForUser.mockReturnValueOnce({})
      const getJobInformationSpy = vi
        .spyOn(service, 'getJobInformation')
        .mockImplementation(() => ({
          job: { status: JobStatusEnum.Success },
          jobItemUrls: ['a', 'b'],
        }))

      await expect(service.pollJobStatusUpdate(1, 1)).resolves.toEqual({
        job: { status: JobStatusEnum.Success },
        jobItemUrls: ['a', 'b'],
      })
      expect(getJobInformationSpy).toHaveBeenCalledTimes(1)
    })
  })

  describe('sendJobCompletionEmail', async () => {
    it('should throw a NotFoundError if the user is not found', async () => {
      vi.spyOn(service, 'getJobInformation').mockImplementation(
        async () =>
          ({
            job: { status: JobStatusEnum.Success },
            jobItemUrls: ['a', 'b'],
          }) as JobInformation,
      )
      mockUserRepository.findById.mockReturnValueOnce(null)

      await expect(service.sendJobCompletionEmail(1)).rejects.toThrow(
        `user not found for jobId 1`,
      )
    })

    it('should throw an error if there is an error mailing the job completion email', async () => {
      vi.spyOn(service, 'getJobInformation').mockImplementation(
        async () =>
          ({
            job: { status: JobStatusEnum.Success },
            jobItemUrls: ['a', 'b'],
          }) as JobInformation,
      )
      mockUserRepository.findById.mockReturnValueOnce({
        email: 'test@email.com',
      })
      mockMailer.mailJobSuccess.mockImplementationOnce(() => {
        throw new Error('Test error')
      })

      await expect(service.sendJobCompletionEmail(1)).rejects.toThrow(
        'Error mailing job completion email',
      )
    })

    it('should mail the job success email if the job status is Success', async () => {
      vi.spyOn(service, 'getJobInformation').mockImplementation(
        async () =>
          ({
            job: { status: JobStatusEnum.Success },
            jobItemUrls: ['a', 'b'],
          }) as JobInformation,
      )
      mockUserRepository.findById.mockReturnValueOnce({
        email: 'test@email.com',
      })

      await expect(service.sendJobCompletionEmail(1)).resolves.toBeUndefined()
      expect(mockMailer.mailJobSuccess).toHaveBeenCalledWith('test@email.com', [
        'a',
        'b',
      ])
    })

    it('should mail the job failure email if the job status is Failure', async () => {
      vi.spyOn(service, 'getJobInformation').mockImplementation(
        async () =>
          ({
            job: { status: JobStatusEnum.Failure },
            jobItemUrls: ['a', 'b'],
          }) as JobInformation,
      )
      mockUserRepository.findById.mockReturnValueOnce({
        email: 'test@email.com',
      })

      await expect(service.sendJobCompletionEmail(1)).resolves.toBeUndefined()
      expect(mockMailer.mailJobFailure).toHaveBeenCalledWith('test@email.com')
    })
  })
})
