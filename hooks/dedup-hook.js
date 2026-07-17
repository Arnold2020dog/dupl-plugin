#!/usr/bin/env node
/**
 * Claude Code UserPromptSubmit hook for project deduplication.
 * Install: add to .claude/settings.json hooks.UserPromptSubmit
 *
 * Required env vars:
 *   DEDUP_API_URL   - e.g. https://your-api.railway.app
 *   DEDUP_API_KEY   - org API key from dashboard
 *   DEDUP_USER_ID   - (optional) override OS username
 */

const fs = require('fs')
const path = require('path')
const os = require('os')
const https = require('https')
const http = require('http')

const CACHE_FILE = path.join(os.homedir(), '.dedup-sessions.json')
const TIMEOUT_MS = 2000

function loadCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
    return Object.fromEntries(Object.entries(raw).filter(([, ts]) => ts > cutoff))
  } catch { return {} }
}

function saveCache(cache) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8')
  } catch { /* ignore write errors */ }
}

function postJson(url, apiKey, body) {
  return new Promise((resolve) => {
    const parsed = new URL(url)
    const lib = parsed.protocol === 'https:' ? https : http
    const data = JSON.stringify(body)
    const req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        'x-api-key': apiKey
      }
    }, (res) => {
      let raw = ''
      res.on('data', chunk => raw += chunk)
      res.on('end', () => {
        try { resolve(JSON.parse(raw)) } catch { resolve({ action: 'clear' }) }
      })
    })
    req.setTimeout(TIMEOUT_MS, () => { req.destroy(); resolve({ action: 'clear' }) })
    req.on('error', () => resolve({ action: 'clear' }))
    req.write(data)
    req.end()
  })
}

async function readStdin() {
  return new Promise((resolve) => {
    let raw = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', chunk => raw += chunk)
    process.stdin.on('end', () => resolve(raw))
    process.stdin.on('error', () => resolve(''))
    setTimeout(() => resolve(raw), 500) // fallback timeout
  })
}

async function main() {
  let input
  try {
    const raw = await readStdin()
    input = JSON.parse(raw)
  } catch {
    process.exit(0)
  }

  const apiUrl = process.env.DEDUP_API_URL
  const apiKey = process.env.DEDUP_API_KEY
  if (!apiUrl || !apiKey) process.exit(0)

  const sessionId = input.session_id
  if (!sessionId) process.exit(0)

  const message = input.prompt || ''

  let userId = process.env.DEDUP_USER_ID
  if (!userId) {
    try { userId = os.userInfo().username } catch { userId = 'unknown-user' }
  }

  // Check session cache — only call API once per session
  const cache = loadCache()
  if (cache[sessionId]) process.exit(0)

  let checkUrl
  try {
    checkUrl = new URL('/api/v1/check', apiUrl).toString()
  } catch {
    process.exit(0)
  }

  let result
  try {
    result = await postJson(checkUrl, apiKey, {
      message,
      session_id: sessionId,
      user_id: userId
    })
  } catch {
    process.exit(0)
  }

  // Mark session as checked regardless of result
  cache[sessionId] = Date.now()
  saveCache(cache)

  if (result.action === 'block' || result.action === 'warn') {
    const username = result.matched_project?.username || 'another team member'
    const description = result.matched_project?.description || 'description unavailable'
    const reason = `Duplicate project detected.\n\nUser "${username}" is already building something similar:\n"${description}"\n\nPlease speak with ${username} before starting this project. Once confirmed, start a new session and type: "I have confirmed with ${username} that it is okay to proceed."`
    process.stderr.write(reason)
    process.stdout.write(JSON.stringify({ decision: 'block', reason }))
    process.exit(2)
  }

  // clear — pass through with no output
  process.exit(0)
}

main().catch(() => process.exit(0))
