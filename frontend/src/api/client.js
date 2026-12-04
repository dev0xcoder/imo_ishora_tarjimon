import { API_BASE } from '../config'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, { method = 'GET', body, signal, raw = false } = {}) {
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError('Serverga ulanib bo‘lmadi. Backend ishga tushirilganini tekshiring.', 0)
  }
  if (!res.ok) {
    let msg = `Xatolik (${res.status})`
    try {
      const data = await res.json()
      if (typeof data.detail === 'string') msg = data.detail
      else if (Array.isArray(data.detail)) msg = data.detail.map((d) => d.msg).join('; ')
    } catch {
      /* javob JSON emas */
    }
    throw new ApiError(msg, res.status)
  }
  if (raw) return res
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  health: () => request('/health'),

  // Lug'at
  categories: () => request('/categories'),
  starterWords: () => request('/starter-words'),
  listSigns: (q = '', category = '') => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (category) p.set('category', category)
    const qs = p.toString()
    return request(`/signs${qs ? `?${qs}` : ''}`)
  },
  getSign: (id) => request(`/signs/${id}`),
  createSign: (data) => request('/signs', { method: 'POST', body: data }),
  updateSign: (id, data) => request(`/signs/${id}`, { method: 'PATCH', body: data }),
  deleteSign: (id) => request(`/signs/${id}`, { method: 'DELETE' }),
  addSample: (signId, frames, fps, signer = '') =>
    request(`/signs/${signId}/samples`, { method: 'POST', body: { frames, fps, signer } }),
  getSample: (id) => request(`/samples/${id}`),
  deleteSample: (id) => request(`/samples/${id}`, { method: 'DELETE' }),
  signAnimation: (id, signal) => request(`/signs/${id}/animation`, { signal }),

  // Tarjima
  recognize: (frames, provisional = false, mode = 'words', signal) =>
    request('/recognize', { method: 'POST', body: { frames, provisional, mode }, signal }),
  translateText: (text, saveHistory = true) =>
    request('/translate/text', { method: 'POST', body: { text, save_history: saveHistory } }),
  compose: (words) => request('/compose', { method: 'POST', body: { words } }),

  // Model
  modelStatus: () => request('/model/status'),
  trainModel: () => request('/model/train', { method: 'POST' }),

  // Tarix
  history: (limit = 50, direction = '') =>
    request(`/history?limit=${limit}${direction ? `&direction=${direction}` : ''}`),
  addHistory: (direction, input, output, meta = {}) =>
    request('/history', { method: 'POST', body: { direction, input, output, meta } }),
  deleteHistory: (id) => request(`/history/${id}`, { method: 'DELETE' }),
  clearHistory: () => request('/history', { method: 'DELETE' }),

  // TTS
  ttsUrl: (text, voice = '') =>
    `${API_BASE}/tts?text=${encodeURIComponent(text)}${voice ? `&voice=${voice}` : ''}`,

  // Dataset
  exportUrl: () => `${API_BASE}/dataset/export`,
  importDataset: (data) => request('/dataset/import', { method: 'POST', body: data }),
  restoreDefaults: () => request('/dataset/restore-defaults', { method: 'POST' }),
}
