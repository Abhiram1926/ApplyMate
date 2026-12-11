import apiClient from './apiClient'

// My Profile: skills, education, experience and career preferences (job seekers only).
export async function getProfile() {
  const { data } = await apiClient.get('/profile')
  return data
}

export async function saveProfile(profile) {
  const { data } = await apiClient.put('/profile', profile)
  return data
}

// The announcement an administrator set in Platform settings (null when there is none).
export async function getPlatformNotice() {
  const { data } = await apiClient.get('/platform/notice')
  return data // { announcement }
}
