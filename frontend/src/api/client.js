import { API_BASE } from '../config'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

// Xotiradagi tezkor kesh (sahifalar orasida o'tganda 0ms da yuklanish uchun)
const cache = {
  signs: null,
  signsPromise: null,
  modelStatus: null,
  modelStatusPromise: null,
  animations: new Map(),
}

function invalidateSignsCache() {
  cache.signs = null
  cache.signsPromise = null
  cache.animations.clear()
}

function invalidateModelCache() {
  cache.modelStatus = null
  cache.modelStatusPromise = null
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

  // Keshni sinxron o'qish (birinchi kadrda 0ms ko'rsatish uchun)
  peekSigns: () => cache.signs,
  peekModelStatus: () => cache.modelStatus,

  // Fonda jimjit oldindan yuklab qo'yish (O'rganish sahifasiga o'tganda kechikish bo'lmasligi uchun)
  prefetchCore: () => {
    if (!cache.signs && !cache.signsPromise) {
      api.listSigns().catch(() => {})
    }
    if (!cache.modelStatus && !cache.modelStatusPromise) {
      api.modelStatus().catch(() => {})
    }
  },

  // Lug'at
  categories: () => request('/categories'),
  starterWords: () => request('/starter-words'),
  listSigns: (q = '', category = '') => {
    if (!q && !category) {
      if (cache.signs) return Promise.resolve(cache.signs)
      if (cache.signsPromise) return cache.signsPromise
      cache.signsPromise = request('/signs')
        .then((data) => {
          cache.signs = data
          cache.signsPromise = null
          return data
        })
        .catch((err) => {
          cache.signsPromise = null
          throw err
        })
      return cache.signsPromise
    }
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (category) p.set('category', category)
    const qs = p.toString()
    return request(`/signs${qs ? `?${qs}` : ''}`)
  },
  getSign: (id) => request(`/signs/${id}`),
  createSign: async (data) => {
    const res = await request('/signs', { method: 'POST', body: data })
    invalidateSignsCache()
    return res
  },
  updateSign: async (id, data) => {
    const res = await request(`/signs/${id}`, { method: 'PATCH', body: data })
    invalidateSignsCache()
    return res
  },
  deleteSign: async (id) => {
    const res = await request(`/signs/${id}`, { method: 'DELETE' })
    invalidateSignsCache()
    invalidateModelCache()
    return res
  },
  addSample: async (signId, frames, fps, signer = '') => {
    const res = await request(`/signs/${signId}/samples`, { method: 'POST', body: { frames, fps, signer } })
    invalidateSignsCache()
    return res
  },
  getSample: (id) => request(`/samples/${id}`),
  deleteSample: async (id) => {
    const res = await request(`/samples/${id}`, { method: 'DELETE' })
    invalidateSignsCache()
    return res
  },
  signAnimation: (id, signal) => {
    if (cache.animations.has(id)) {
      return Promise.resolve(cache.animations.get(id))
    }
    return request(`/signs/${id}/animation`, { signal }).then((data) => {
      cache.animations.set(id, data)
      return data
    })
  },

  // Tarjima
  recognize: (frames, provisional = false, mode = 'words', signal) =>
    request('/recognize', { method: 'POST', body: { frames, provisional, mode }, signal }),
  translateText: (text, saveHistory = true) =>
    request('/translate/text', { method: 'POST', body: { text, save_history: saveHistory } }),
  compose: (words) => request('/compose', { method: 'POST', body: { words } }),

  // Model
  modelStatus: () => {
    if (cache.modelStatus) return Promise.resolve(cache.modelStatus)
    if (cache.modelStatusPromise) return cache.modelStatusPromise
    cache.modelStatusPromise = request('/model/status')
      .then((data) => {
        cache.modelStatus = data
        cache.modelStatusPromise = null
        return data
      })
      .catch((err) => {
        cache.modelStatusPromise = null
        throw err
      })
    return cache.modelStatusPromise
  },
  trainModel: async () => {
    const res = await request('/model/train', { method: 'POST' })
    invalidateModelCache()
    return res
  },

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
  importDataset: async (data) => {
    const res = await request('/dataset/import', { method: 'POST', body: data })
    invalidateSignsCache()
    invalidateModelCache()
    return res
  },
  restoreDefaults: async () => {
    const res = await request('/dataset/restore-defaults', { method: 'POST' })
    invalidateSignsCache()
    invalidateModelCache()
    return res
  },
}
