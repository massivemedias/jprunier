/**
 * Sign-in for the visual editor, with the same Sanity accounts as the Studio.
 * The token is kept where the Studio keeps it, so signing in on one signs in
 * on the other.
 */
import { createClient } from '@sanity/client'
import { PROJECT_ID, DATASET } from '../cms/model.js'

const TOKEN_KEY = `__studio_auth_token_${PROJECT_ID}`
const API = `https://${PROJECT_ID}.api.sanity.io/v2021-06-07`

const baseConfig = { projectId: PROJECT_ID, dataset: DATASET, apiVersion: '2025-01-01', useCdn: false }

export function storedToken() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null')?.token || null
  } catch {
    return null
  }
}
function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, authenticated: true }))
}
function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export const clientFor = (token) =>
  token
    ? createClient({ ...baseConfig, token, ignoreBrowserTokenWarning: true })
    : createClient({ ...baseConfig, withCredentials: true })

async function userOf(client) {
  const me = await client.request({ url: '/users/me' })
  return me && me.id ? me : null
}

/** Back from the sign-in page: the URL hash holds a token or a session id. */
async function takeCallback() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const token = hash.get('token')
  const sid = hash.get('sid')
  if (!token && !sid) return null
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  if (token) return token
  const res = await fetch(`${API}/auth/fetch?sid=${encodeURIComponent(sid)}`)
  if (!res.ok) throw new Error('La connexion a échoué. Réessaie.')
  return (await res.json()).token || null
}

/** The signed-in user and an authenticated client, or null. */
export async function restoreSession() {
  const fromCallback = await takeCallback()
  if (fromCallback) saveToken(fromCallback)
  const token = storedToken()
  if (token) {
    const client = clientFor(token)
    try {
      const user = await userOf(client)
      if (user) return { client, user }
    } catch {
      /* expired token: try the cookie, then ask to sign in */
    }
    clearToken()
  }
  try {
    const client = clientFor(null)
    const user = await userOf(client)
    if (user) return { client, user }
  } catch {
    /* no cookie session */
  }
  return null
}

const PROVIDER_LABELS = {
  google: 'Continuer avec Google',
  github: 'Continuer avec GitHub',
  sanity: 'Courriel et mot de passe',
}

export async function loginProviders() {
  const res = await fetch(`${API}/auth/providers`)
  const { providers = [] } = await res.json()
  const order = ['sanity', 'google', 'github']
  return providers
    .filter((p) => p.url)
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    .map((p) => {
      const q = new URLSearchParams({ origin: `${window.location.origin}/admin`, projectId: PROJECT_ID, withSid: 'true' })
      return { name: p.name, label: PROVIDER_LABELS[p.name] || p.title, href: `${p.url}?${q}` }
    })
}

export async function logout(client) {
  try {
    await client.request({ uri: '/auth/logout', method: 'POST' })
  } catch {
    /* already signed out */
  }
  clearToken()
}
