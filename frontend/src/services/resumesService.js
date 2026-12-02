import apiClient from './apiClient'

// Must match the backend's MAX_RESUME_BYTES. Vercel functions accept at most 4.5 MB per request, so 4 there.
export const MAX_RESUME_MB = Number(import.meta.env.VITE_MAX_RESUME_MB) || 5

export async function listResumes() {
  const { data } = await apiClient.get('/resumes')
  return data
}

export async function getResume(id) {
  const { data } = await apiClient.get(`/resumes/${id}`)
  return data
}

/*
  Files are sent as multipart/form-data. FormData builds that format for us;
  Axios sets the Content-Type header (with the boundary) automatically.
  onProgress receives 0–100 while the browser uploads.
*/
export async function uploadResume({ file, title, onProgress }) {
  const formData = new FormData()
  formData.append('file', file)
  if (title) formData.append('title', title)
  const { data } = await apiClient.post('/resumes', formData, {
    timeout: 60000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100))
    },
  })
  return data
}

/*
  Downloading a PROTECTED file: a normal <a href> can't send our Authorization header.
  So we fetch the bytes with Axios (token attached), wrap them in a Blob, create a temporary
  object URL, click a hidden link, then free the URL.
*/
export async function downloadResume(resume) {
  const response = await apiClient.get(`/resumes/${resume.id}/file`, { responseType: 'blob', timeout: 60000 })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = resume.original_filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function renameResume(id, title) {
  const { data } = await apiClient.put(`/resumes/${id}`, { title })
  return data
}

export async function setDefaultResume(id) {
  const { data } = await apiClient.put(`/resumes/${id}/default`)
  return data
}

export async function deleteResume(id) {
  await apiClient.delete(`/resumes/${id}`)
}
