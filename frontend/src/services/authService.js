import apiClient from './apiClient'

/*
  Every function returns plain data (response.data), never the Axios response,
  so components don't depend on Axios.
*/
export async function register({ email, password, confirmPassword, fullName }) {
  const { data } = await apiClient.post('/auth/register', { email, password, confirm_password: confirmPassword ?? password, full_name: fullName })
  return data // { access_token, token_type, expires_in, user }
}

// portal: 'user' (POST /auth/login) or 'admin' (POST /auth/admin/login). The server decides who may use which.
export async function login({ email, password, remember = false }, { portal = 'user' } = {}) {
  const { data } = await apiClient.post(portal === 'admin' ? '/auth/admin/login' : '/auth/login', { email, password, remember_me: remember })
  return data
}

// Revokes every token of this account on the server (all devices).
export async function logout() {
  await apiClient.post('/auth/logout')
}

export async function forgotPassword(email) {
  const { data } = await apiClient.post('/auth/forgot-password', { email })
  return data // { message }
}

export async function resetPassword({ token, newPassword }) {
  const { data } = await apiClient.post('/auth/reset-password', { token, new_password: newPassword })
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

// Returns a fresh token: the server signs out every other session when the password changes.
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await apiClient.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword })
  return data
}

export async function deleteAccount() {
  await apiClient.delete('/auth/me')
}
