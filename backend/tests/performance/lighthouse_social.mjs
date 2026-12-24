/**
 * Mobile Lighthouse for the pages behind the login.
 *
 * Lighthouse alone only sees the login page. This script signs a test user in by
 * putting their token in the browser, then measures every page as a first visit
 * on a phone (empty cache). Start the perf stack and run seed_social.py first:
 *
 *   node backend/tests/performance/lighthouse_social.mjs --runs 3
 *
 * Only the median of each page is saved, to results/social/lighthouse.csv.
 * Needs Node 22+ and Chrome (set CHROME_PATH if it is somewhere unusual).
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIGHTHOUSE = 'lighthouse@13.9.1'
const PORT = 9333
const PAGES = [
  '/social',
  '/household',
  '/inventory',
  '/shopping',
  '/recipes',
  '/profile',
]
const METRICS = {
  fcp_ms: 'first-contentful-paint',
  lcp_ms: 'largest-contentful-paint',
  tbt_ms: 'total-blocking-time',
  cls: 'cumulative-layout-shift',
  transfer_kb: 'total-byte-weight',
}

const { values: options } = parseArgs({
  options: {
    'base-url': { type: 'string', default: 'http://localhost:8088' },
    runs: { type: 'string', default: '3' },
  },
})
const baseUrl = options['base-url']
const runs = Number(options.runs)

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ]
  const found = candidates.find((path) => path && existsSync(path))
  if (!found) throw new Error('Chrome not found. Set CHROME_PATH.')
  return found
}

/** Send DevTools commands to one browser tab, in order. */
async function devtools(webSocketUrl, commands) {
  const socket = new WebSocket(webSocketUrl)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = () => reject(new Error('Could not connect to Chrome.'))
  })
  let id = 0
  for (const [method, params = {}] of commands) {
    id += 1
    await new Promise((resolve, reject) => {
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data)
        if (message.id !== id) return
        if (message.error) reject(new Error(`${method}: ${message.error.message}`))
        else resolve()
      }
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  socket.close()
}

async function openTab() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      // A small static file, so no app code runs while the storage is prepared.
      const url = encodeURIComponent(`${baseUrl}/manifest.webmanifest`)
      const response = await fetch(`http://127.0.0.1:${PORT}/json/new?${url}`, { method: 'PUT' })
      return await response.json()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  }
  throw new Error('Chrome did not start.')
}

/** Empty cache, no service worker, signed in. */
async function prepareFirstVisit(token) {
  const tab = await openTab()
  await new Promise((resolve) => setTimeout(resolve, 500))
  await devtools(tab.webSocketDebuggerUrl, [
    ['Network.clearBrowserCache'],
    ['Storage.clearDataForOrigin', { origin: baseUrl, storageTypes: 'all' }],
    [
      'Runtime.evaluate',
      { expression: `localStorage.setItem('access_token', ${JSON.stringify(token)})` },
    ],
  ])
  await fetch(`http://127.0.0.1:${PORT}/json/close/${tab.id}`)
}

function lighthouse(path, reportFile) {
  const args = [
    '--yes', LIGHTHOUSE, `${baseUrl}${path}`, `--port=${PORT}`,
    '--disable-storage-reset', // keeps the user signed in
    '--only-categories=performance,accessibility', '--output=json',
    `--output-path=${reportFile}`, '--quiet',
  ].map((arg) => `"${arg}"`)
  return new Promise((resolve, reject) => {
    const child = spawn(`npx ${args.join(' ')}`, { shell: true, stdio: 'inherit' })
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`Lighthouse failed on ${path}.`)),
    )
  })
}

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)]

const { users } = JSON.parse(readFileSync(join(HERE, 'perf_social.json'), 'utf8'))
const workDir = mkdtempSync(join(tmpdir(), 'beechef-lighthouse-'))
const chrome = spawn(findChrome(), [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(workDir, 'chrome')}`,
  '--no-first-run', 'about:blank',
])

try {
  const rows = []
  for (const path of PAGES) {
    const results = []
    for (let run = 1; run <= runs; run += 1) {
      await prepareFirstVisit(users[0].token)
      const reportFile = join(workDir, 'report.json')
      await lighthouse(path, reportFile)
      const report = JSON.parse(readFileSync(reportFile, 'utf8'))
      const landedOn = new URL(report.finalDisplayedUrl).pathname
      if (landedOn !== path) throw new Error(`${path} opened ${landedOn}. Is the token expired?`)
      results.push({
        performance: Math.round(report.categories.performance.score * 100),
        accessibility: Math.round(report.categories.accessibility.score * 100),
        ...Object.fromEntries(
          Object.entries(METRICS).map(([name, audit]) => [name, report.audits[audit].numericValue]),
        ),
      })
    }
    const row = { page: path }
    for (const name of Object.keys(results[0])) {
      const value = median(results.map((result) => result[name]))
      if (name === 'cls') row[name] = value.toFixed(3)
      else row[name] = Math.round(name === 'transfer_kb' ? value / 1024 : value)
    }
    rows.push(row)
    console.log(JSON.stringify(row))
  }

  const output = join(HERE, 'results', 'social', 'lighthouse.csv')
  mkdirSync(dirname(output), { recursive: true })
  const lines = [Object.keys(rows[0]), ...rows.map(Object.values)].map((cells) => cells.join(','))
  writeFileSync(output, `${lines.join('\n')}\n`)
  console.log(`Saved the median of ${runs} run(s) per page to ${output}`)
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  rmSync(workDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
