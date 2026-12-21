import SequelizeMock from 'sequelize-mock'
import { JobStatusEnum } from '../../../../../shared/util/jobs'

export const sequelizeMock = new SequelizeMock()

export const jobModelMock = {
  create: vi.fn(),
  scope: vi.fn(),
  findByPk: vi.fn(),
  findOne: vi.fn(),
}

vi.mock('../../../../models/job', () => ({
  Job: jobModelMock,
}))

describe('JobRepository', async () => {
  const userId = 2
  const { JobRepository } = await import('../JobRepository')
  const repository = new JobRepository()

  const create = vi.spyOn(jobModelMock, 'create')
  const scope = vi.spyOn(jobModelMock, 'scope')
  const findByPk = vi.spyOn(jobModelMock, 'findByPk')
  const findOne = vi.spyOn(jobModelMock, 'findOne')

  beforeEach(async () => {
    create.mockReset()
    scope.mockReset()
    findByPk.mockReset()
    findOne.mockReset()
  })

  describe('findById', async () => {
    it('findById calls Job.findByPk and returns if it exists', async () => {
      findByPk.mockImplementationOnce(() => ({ id: 1 }))
      await expect(repository.findById(1)).resolves.toEqual({ id: 1 })
      expect(findByPk).toHaveBeenCalledWith(1)
    })
  })

  describe('create', async () => {
    it('create calls Job.create and returns created job', async () => {
      create.mockImplementationOnce(() => ({ id: 1 }))
      await expect(repository.create(userId)).resolves.toEqual({ id: 1 })
    })
  })

  describe('update', async () => {
    const mockJob = {
      id: 1,
      update: vi.fn(),
      userId: 3,
      status: JobStatusEnum.InProgress,
    }
    const mockChanges = {
      status: JobStatusEnum.Success,
    }
    const update = vi.spyOn(mockJob, 'update')
    const findOne = vi.fn()

    it('update uses default scope, passes to findOne, calls Job.update, and returns updated job', async () => {
      scope.mockImplementationOnce(() => ({ findOne }))
      findOne.mockResolvedValueOnce(mockJob)
      update.mockImplementationOnce(() => ({ ...mockJob, ...mockChanges }))

      await expect(
        repository.update(mockJob, mockChanges),
      ).resolves.toStrictEqual({ ...mockJob, ...mockChanges })
      expect(scope).toHaveBeenCalledWith(['defaultScope'])
      expect(findOne).toHaveBeenCalledWith({ where: { id: 1 } })
      expect(update).toHaveBeenCalledWith(mockChanges)
    })
  })

  describe('findLatestJobForUser', async () => {
    const mockJob = {
      id: 1,
      update: vi.fn(),
      userId: 3,
      status: JobStatusEnum.InProgress,
    }

    it('findLatestJobForUser calls Job.findOne and returns output', async () => {
      findOne.mockImplementationOnce(() => mockJob)
      await expect(repository.findLatestJobForUser(userId)).resolves.toEqual(
        mockJob,
      )
      expect(findOne).toHaveBeenCalledWith({
        where: {
          userId,
        },
        order: [['createdAt', 'DESC']],
      })
    })
  })

  describe('findJobForUser', async () => {
    const mockJob = {
      id: 1,
      update: vi.fn(),
      userId: 3,
      status: JobStatusEnum.InProgress,
    }

    it('findJobForUser calls Job.findOne and returns output', async () => {
      findOne.mockImplementationOnce(() => mockJob)
      await expect(repository.findJobForUser(userId, 1)).resolves.toEqual(
        mockJob,
      )
      expect(findOne).toHaveBeenCalledWith({
        where: {
          userId,
          id: 1,
        },
      })
    })
  })
})
