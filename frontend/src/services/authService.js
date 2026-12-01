import apiClient from './apiClient'

/*
  Every function returns plain data (response.data), never the Axios response,
  so components don't depend on Axios.
*/
export async function register({ email, password, fullName }) {
  const { data } = await apiClient.post('/auth/register', { email, password, full_name: fullName })
  return data // { access_token, token_type, expires_in, user }
}

export async function login({ email, password }) {
  const { data } = await apiClient.post('/auth/login', { email, password })
  return data
}

export async function getMe() {
  const { data } = await apiClient.get('/auth/me')
  return data
}

export async function updateProfile({ fullName, targetRole }) {
  const { data } = await apiClient.put('/auth/me', { full_name: fullName, target_role: targetRole || null })
  return data
}

export async function changePassword({ currentPassword, newPassword }) {
  await apiClient.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword })
}

export async function deleteAccount() {
  await apiClient.delete('/auth/me')
}
