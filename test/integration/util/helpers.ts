import bcrypt from 'bcrypt'
import crypto from 'crypto'
import fs from 'fs'
import { customAlphabet } from 'nanoid'
import {
  getMaildevMessageIds,
  waitForOtpFromMaildev,
} from '../../shared/maildev'
import {
  API_KEY_SALT,
  API_LOGIN_OTP,
  API_LOGIN_VERIFY,
  EMAIL_RANDOM_STRING_LENGTH,
  LOCAL_EMAIL_URL,
} from '../config'
import { createDbUser, deleteDbUser } from './db'
import { postJson } from './requests'

export const DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z$/

export const generateRandomString = (length: number) => {
  const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'
  return customAlphabet(ALPHABET, length)()
}

export const createIntegrationTestUser: () => Promise<{
  email: string
  apiKey: string
}> = async () => {
  const randomEmailString = await generateRandomString(
    EMAIL_RANDOM_STRING_LENGTH,
  )
  const integrationTestEmail = `integration-${randomEmailString}@open.gov.sg`

  const randomApiString = crypto.randomBytes(32).toString('base64')
  const hash = await bcrypt.hash(randomApiString, API_KEY_SALT)
  const apiKey = `test_v1_${randomApiString}`
  const apiKeyHash = `test_v1_${hash.replace(API_KEY_SALT, '')}`

  await createDbUser(integrationTestEmail, apiKeyHash)
  return { email: integrationTestEmail, apiKey }
}

export const createIntegrationTestAdminUser: () => Promise<{
  email: string
  apiKey: string
}> = async () => {
  const testAdminEmail = 'integration-test-admin@open.gov.sg'

  const randomApiString = crypto.randomBytes(32).toString('base64')
  const hash = await bcrypt.hash(randomApiString, API_KEY_SALT)
  const apiKey = `test_v1_${randomApiString}`
  const apiKeyHash = `test_v1_${hash.replace(API_KEY_SALT, '')}`

  await createDbUser(testAdminEmail, apiKeyHash)
  return { email: testAdminEmail, apiKey }
}

export const deleteIntegrationTestUser: (
  email: string,
) => Promise<void> = async (email) => {
  await deleteDbUser(email)
}

export const getAuthCookie: (email: string) => Promise<string> = async (
  email,
) => {
  const afterMessageIds = await getMaildevMessageIds(LOCAL_EMAIL_URL)
  const otpRes = await postJson(API_LOGIN_OTP, {
    email,
  })
  if (!otpRes.ok) throw new Error('Failed to generate OTP')
  const emailOTP = await waitForOtpFromMaildev({
    to: email,
    afterMessageIds,
    maildevUrl: LOCAL_EMAIL_URL,
  })
  const verifyRes = await postJson(API_LOGIN_VERIFY, {
    email,
    otp: emailOTP,
  })
  if (!verifyRes.ok) throw new Error('Failed to verify OTP')
  const setCookie = verifyRes.headers.get('set-cookie')
  if (!setCookie) throw new Error('Failed to get auth cookie')
  const authCookie = setCookie.split(';')[0]
  return authCookie
}

export const readFile = (path: string) => {
  return new File([fs.readFileSync(path)], path.split('/').pop() ?? path)
}
