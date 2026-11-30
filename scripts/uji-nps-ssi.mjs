/**
 * Skrip verifikasi mandiri halaman Portal NPS & SSI (tanpa puppeteer/playwright).
 * Pendekatan:
 * 1. Verifikasi generator template Excel (xlsx) langsung dari fungsi UI (npsSsiHelper.js).
 * 2. Verifikasi parser Excel nyata (generate workbook .xlsx via xlsx, baca kembali dengan
 *    parseExcelBuffer):
 *    a. Template asli diisi 3 baris (1 valid, 1 duplikat, 1 score invalid), termasuk sel Date,
 *       baris tanpa tanggal, pemetaan berdasar nama header acak + kolom tidak dikenal, dan SSI header " faktor ".
 *    b. Berkas tanpa header sesuai urutan MiVision (header_mismatch -> forceTemplateOrder).
 *    c. Berkas dengan header berbeda total (ditolak / ditawarkan sesuai jumlah kolom).
 * 3. Verifikasi HTTP endpoint portal (/auth/login check, /portal/nps/*, /portal/ssi/*)
 *    termasuk POST upload (valid + duplikat + invalid), summary, dan list.
 * 4. Verifikasi UI nyata pada Vite dev server menggunakan Chrome DevTools Protocol (CDP)
 *    murni lewat WebSocket bawaan Node 22: cek lazy fetch, navigasi bulan global, klik semua
 *    tab/sub-tab, modal upload Excel (termasuk input file nyata via CDP, tidak ada textarea/Tempel)
 *    + Escape, console errors, dan overflow responsif (desktop/tablet/mobile).
 * 5. Pembersihan data uji (prefix rangka TESTUJI99) di DB lokal XAMPP.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
import {
  buildTemplateWorkbook,
  parseExcelBuffer,
  stripUploadRowMeta,
  getCurrentYearMonth,
  shiftYearMonth
} from '../src/portal/utils/npsSsiHelper.js'

const API_BASE = process.env.TEST_API_BASE || 'http://localhost/OldSunny/api/public/api'
const DEV_URL = process.env.TEST_DEV_URL || 'http://127.0.0.1:5173'
const CDP_PORT = Number(process.env.TEST_CDP_PORT || 9229)

const TEST_PREFIX = 'TESTUJI99'
const CURRENT_YM = getCurrentYearMonth()
const FROM_YM = shiftYearMonth(CURRENT_YM, -11)
const TEST_DATE_1 = `${CURRENT_YM}-10`
const TEST_DATE_2 = `${CURRENT_YM}-12`

function logSection(title) {
  console.log(`\n=== ${title} ===`)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function findChromeBinary() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ]
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  return null
}

class SimpleCdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true })
      this.ws.addEventListener('error', reject, { once: true })
    })
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)))
        else resolve(msg.result)
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) {
          fn(msg.params)
        }
      }
    })
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, [])
    this.listeners.get(method).push(fn)
  }

  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (res.exceptionDetails) {
      throw new Error(`Browser eval error: ${JSON.stringify(res.exceptionDetails)}`)
    }
    return res.result?.value
  }

  async waitFor(fnExpr, timeoutMs = 15000, label = 'condition') {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const ok = await this.evalJs(fnExpr)
      if (ok) return ok
      await sleep(200)
    }
    const diag = await this.evalJs(`({
      href: location.href,
      text: document.body?.innerText?.slice(0, 300) || ''
    })`)
    throw new Error(`Timeout waiting for ${label}. Diagnostics: ${JSON.stringify(diag)}`)
  }

  close() {
    if (this.ws) this.ws.close()
  }
}

async function verifyExcelTemplates() {
  logSection('1. Verifikasi Template Excel (xlsx)')

  const expectedHeaders = {
    nps: ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Score', 'Note'],
    ssi: ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Faktor', 'Score', 'Note']
  }

  for (const mode of ['nps', 'ssi']) {
    const wb = buildTemplateWorkbook(mode)
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
    const readBack = XLSX.read(buffer, { type: 'buffer' })
    const sheetName = readBack.SheetNames[0]
    const sheet = readBack.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })

    console.log(`[${mode.toUpperCase()}] Sheet: "${sheetName}"`)
    console.log(`[${mode.toUpperCase()}] Header:`, JSON.stringify(rows[0]))
    console.log(`[${mode.toUpperCase()}] Sample row 1:`, JSON.stringify(rows[1]))
    console.log(`[${mode.toUpperCase()}] Sample row 2:`, JSON.stringify(rows[2]))

    assert.deepEqual(rows[0], expectedHeaders[mode], `Header ${mode} tidak cocok`)
    assert.equal(rows.length, 3, `Template ${mode} harus berisi 1 header + 2 baris contoh`)
  }
  console.log('PASS: Kedua template Excel (NPS & SSI) memiliki header persis dan 2 baris contoh.')
}

function buildWorkbookArrayBufferFromAoa(aoa, sheetName = 'Sheet1') {
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
}

function makeLocalDateFromIso(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d)
}

async function verifyExcelParserCases() {
  logSection('1b. Verifikasi Parser Excel Nyata (Workbook .xlsx)')

  // Kasus 2a: Template NPS asli diisi 3 baris (1 valid dengan sel Date nyata, 1 duplikat, 1 score invalid)
  const npsTemplateBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Score', 'Note'],
      ['Budi Santoso', `${TEST_PREFIX}XLN01`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI XPANDER', 10, 'Sel tanggal Date'],
      ['Budi Duplikat', `${TEST_PREFIX}XLN01`, TEST_DATE_1, 'MITSUBISHI XPANDER', 9, 'Baris duplikat'],
      ['Siti Invalid', `${TEST_PREFIX}XLN02`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI XFORCE', 15, 'Score diluar batas']
    ],
    'Template NPS'
  )
  const npsTemplateParsed = parseExcelBuffer(npsTemplateBuf, 'nps')
  console.log('[Kasus 2a - Template NPS 3 baris]:', {
    status: npsTemplateParsed.status,
    totalRead: npsTemplateParsed.totalRead,
    uniqueValidCount: npsTemplateParsed.uniqueValidCount,
    duplicateCount: npsTemplateParsed.duplicateCount,
    invalidCount: npsTemplateParsed.invalidCount,
    firstSurveyDate: npsTemplateParsed.validRows[0]?.survey_date,
    invalidRows: npsTemplateParsed.invalidRows
  })
  assert.equal(npsTemplateParsed.status, 'parsed')
  assert.equal(npsTemplateParsed.headerMatches, true)
  assert.equal(npsTemplateParsed.totalRead, 3)
  assert.equal(npsTemplateParsed.uniqueValidCount, 1)
  assert.equal(npsTemplateParsed.duplicateCount, 1)
  assert.equal(npsTemplateParsed.invalidCount, 1)
  assert.equal(npsTemplateParsed.validRows[0].survey_date, TEST_DATE_1)

  // Kasus tambahan 2a-2: Header diacak + kolom tidak dikenal (diperingatkan & diabaikan) + baris tanpa tanggal + SSI variasi header "  faktor  "
  const ssiShuffledBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Cabang', 'Score', '  faktor  ', 'Survey Date', 'Rangka', 'Nama', 'Note', 'Kendaraan', 'Kolom Ekstra'],
      ['Bekasi', 960, 'Proses Penyerahan', makeLocalDateFromIso(TEST_DATE_1), `${TEST_PREFIX}XLS01`, 'Dewi Acak', 'OK', 'XPANDER', 'abaikan'],
      ['Bekasi', 950, 'Proses Penyerahan', TEST_DATE_1, `${TEST_PREFIX}XLS01`, 'Dewi Duplikat', 'Duplikat', 'XPANDER', 'abaikan'],
      ['Bekasi', 900, 'Salesman', '', `${TEST_PREFIX}XLS02`, 'Tanpa Tanggal', 'Harus invalid', 'XFORCE', 'abaikan']
    ],
    'SSI Acak'
  )
  const ssiShuffledParsed = parseExcelBuffer(ssiShuffledBuf, 'ssi')
  console.log('[Kasus 2a-2 - SSI header acak + "  faktor  " + kolom asing + tanpa tanggal]:', {
    status: ssiShuffledParsed.status,
    unknownHeaders: ssiShuffledParsed.unknownHeaders,
    totalRead: ssiShuffledParsed.totalRead,
    uniqueValidCount: ssiShuffledParsed.uniqueValidCount,
    duplicateCount: ssiShuffledParsed.duplicateCount,
    invalidCount: ssiShuffledParsed.invalidCount,
    firstFaktor: ssiShuffledParsed.validRows[0]?.faktor,
    invalidRows: ssiShuffledParsed.invalidRows
  })
  assert.equal(ssiShuffledParsed.status, 'parsed')
  assert.equal(ssiShuffledParsed.headerMatches, true)
  assert.deepEqual(ssiShuffledParsed.unknownHeaders, ['Cabang', 'Kolom Ekstra'])
  assert.equal(ssiShuffledParsed.totalRead, 3)
  assert.equal(ssiShuffledParsed.uniqueValidCount, 1)
  assert.equal(ssiShuffledParsed.duplicateCount, 1)
  assert.equal(ssiShuffledParsed.invalidCount, 1)
  assert.equal(ssiShuffledParsed.validRows[0].faktor, 'Proses Penyerahan')
  assert.ok(ssiShuffledParsed.invalidRows[0].reason.includes('Survey Date'))

  // Kasus 2b: Berkas tanpa header sesuai urutan MiVision (NPS 6 kolom & SSI 7 kolom)
  const mivisionNpsBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Andi MiVision', `${TEST_PREFIX}MIV01`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI PAJERO', 9, 'Baris 1 tanpa header'],
      ['Budi MiVision', `${TEST_PREFIX}MIV02`, TEST_DATE_2, 'MITSUBISHI XPANDER', 10, 'Baris 2 tanpa header']
    ],
    'MiVision Raw'
  )
  const mivisionMismatch = parseExcelBuffer(mivisionNpsBuf, 'nps')
  console.log('[Kasus 2b - Tanpa header MiVision (sebelum force)]:', {
    status: mivisionMismatch.status,
    canForceOrder: mivisionMismatch.canForceOrder,
    firstRowLooksLikeData: mivisionMismatch.firstRowLooksLikeData
  })
  assert.equal(mivisionMismatch.status, 'header_mismatch')
  assert.equal(mivisionMismatch.canForceOrder, true)
  assert.equal(mivisionMismatch.firstRowLooksLikeData, true)

  const mivisionForced = parseExcelBuffer(mivisionNpsBuf, 'nps', {
    forceTemplateOrder: true,
    skipFirstRowWhenForced: false
  })
  console.log('[Kasus 2b - Tanpa header MiVision (setelah force)]:', {
    status: mivisionForced.status,
    totalRead: mivisionForced.totalRead,
    uniqueValidCount: mivisionForced.uniqueValidCount,
    duplicateCount: mivisionForced.duplicateCount,
    invalidCount: mivisionForced.invalidCount
  })
  assert.equal(mivisionForced.status, 'parsed')
  assert.equal(mivisionForced.totalRead, 2)
  assert.equal(mivisionForced.uniqueValidCount, 2)
  assert.equal(mivisionForced.duplicateCount, 0)
  assert.equal(mivisionForced.invalidCount, 0)

  // Kasus 2c: Berkas dengan header berbeda total (harus ditolak / ditawarkan sesuai jumlah kolom)
  const totallyWrongColsBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Kode Barang', 'Nama Barang', 'Harga'],
      ['BRG01', 'Oli Mesin', 120000]
    ],
    'Stok'
  )
  const wrongColsParsed = parseExcelBuffer(totallyWrongColsBuf, 'nps')
  console.log('[Kasus 2c-1 - Header & jumlah kolom berbeda total (3 kolom)]:', {
    status: wrongColsParsed.status,
    canForceOrder: wrongColsParsed.canForceOrder,
    validCount: wrongColsParsed.validRows.length,
    warningMessage: wrongColsParsed.warningMessage
  })
  assert.equal(wrongColsParsed.status, 'header_mismatch')
  assert.equal(wrongColsParsed.canForceOrder, false)
  assert.equal(wrongColsParsed.validRows.length, 0)

  const totallyWrongSameCountBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['ID', 'Produk', 'Kategori', 'Harga', 'Stok', 'Gudang'],
      ['1', 'Kampas Rem', 'Sparepart', '250000', '12', 'Bekasi']
    ],
    'Inventori'
  )
  const wrongSameCountParsed = parseExcelBuffer(totallyWrongSameCountBuf, 'nps')
  console.log('[Kasus 2c-2 - Header berbeda total dengan 6 kolom]:', {
    status: wrongSameCountParsed.status,
    canForceOrder: wrongSameCountParsed.canForceOrder,
    firstRowLooksLikeData: wrongSameCountParsed.firstRowLooksLikeData,
    validCount: wrongSameCountParsed.validRows.length
  })
  assert.equal(wrongSameCountParsed.status, 'header_mismatch')
  assert.equal(wrongSameCountParsed.canForceOrder, true)
  assert.equal(wrongSameCountParsed.firstRowLooksLikeData, false)
  assert.equal(wrongSameCountParsed.validRows.length, 0)

  console.log('PASS: Semua kasus parser Excel nyata (2a, 2b, 2c, Date, header acak + kolom asing, SSI faktor) lulus.')
}

async function verifyParserAndApiUpload() {
  logSection('2. Verifikasi Auth Portal & Upload/Summary/List API')

  // 2a. Verifikasi endpoint login portal merespons validasi & ambil profil akun aktif lokal tanpa menampilkan kredensial
  const loginCheckRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ identifier: '', password: '' })
  })
  const loginCheckJson = await loginCheckRes.json()
  assert.equal(loginCheckRes.status, 422, 'Endpoint /auth/login harus menolak kredensial kosong dengan 422')
  console.log('Auth login endpoint aktif (empty check HTTP 422):', loginCheckJson.message)

  // Ambil daftar user via header role portal (pola yang sama dengan PortalAuthContext.jsx)
  const usersRes = await fetch(`${API_BASE}/users`, {
    headers: { Accept: 'application/json', 'X-User-Role': 'superadmin' }
  })
  const usersJson = await usersRes.json()
  assert.equal(usersRes.ok && usersJson.success, true, 'Endpoint /users portal gagal')
  const portalUser =
    (usersJson.data || []).find((u) => u.status === 'active') || {
      id: '1',
      name: 'Portal QA',
      role: 'superadmin',
      position: 'QA'
    }
  console.log(`Portal user session siap: role=${portalUser.role}, id=${portalUser.id}`)

  const portalHeaders = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-User-Role': portalUser.role || 'superadmin',
    'X-User-Id': String(portalUser.id || '1')
  }

  // 2b. Uji parser Excel NPS (1 valid, 1 duplikat dalam berkas, 1 invalid score 15)
  const npsExcelBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Score', 'Note'],
      ['Budi Santoso', `${TEST_PREFIX}NPS01`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI XPANDER', 10, 'Pelayanan cepat'],
      ['Budi Duplikat', `${TEST_PREFIX}NPS01`, TEST_DATE_1, 'MITSUBISHI XPANDER', 9, 'Baris duplikat'],
      ['Siti Invalid', `${TEST_PREFIX}NPS02`, TEST_DATE_1, 'MITSUBISHI XFORCE', 15, 'Score diluar batas']
    ],
    'Template NPS'
  )

  const npsParsed = parseExcelBuffer(npsExcelBuf, 'nps')
  console.log('Hasil parse klien NPS (Excel):', {
    status: npsParsed.status,
    totalRead: npsParsed.totalRead,
    uniqueValidCount: npsParsed.uniqueValidCount,
    duplicateCount: npsParsed.duplicateCount,
    invalidCount: npsParsed.invalidCount,
    invalidRows: npsParsed.invalidRows
  })
  assert.equal(npsParsed.status, 'parsed')
  assert.equal(npsParsed.totalRead, 3)
  assert.equal(npsParsed.uniqueValidCount, 1)
  assert.equal(npsParsed.duplicateCount, 1)
  assert.equal(npsParsed.invalidCount, 1)

  // Kirim payload hasil parse + 1 baris invalid ke endpoint /portal/nps/upload untuk menguji respons server penuh
  const npsUploadPayload = [
    ...stripUploadRowMeta(npsParsed.validRows),
    {
      survey_date: TEST_DATE_1,
      nama: 'Siti Invalid',
      rangka: `${TEST_PREFIX}NPS02`,
      kendaraan: 'MITSUBISHI XFORCE',
      score: 15,
      note: 'Score invalid server check'
    }
  ]

  const npsUpRes = await fetch(`${API_BASE}/portal/nps/upload`, {
    method: 'POST',
    headers: portalHeaders,
    body: JSON.stringify({ rows: npsUploadPayload })
  })
  const npsUpJson = await npsUpRes.json()
  console.log('Respons POST /portal/nps/upload:', JSON.stringify(npsUpJson))
  assert.equal(npsUpRes.ok && npsUpJson.success, true)
  assert.equal(npsUpJson.inserted, 1)
  assert.equal(npsUpJson.skipped_duplicate, 1)
  assert.equal(npsUpJson.skipped_invalid, 1)

  // 2c. Uji parser Excel & upload SSI (2 valid dengan 2 faktor berbeda, 1 duplikat, 1 invalid score 1500)
  const ssiExcelBuf = buildWorkbookArrayBufferFromAoa(
    [
      ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Faktor', 'Score', 'Note'],
      ['Dewi Lestari', `${TEST_PREFIX}SSI01`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI XPANDER', 'Proses Penyerahan', 960, 'Sangat baik'],
      ['Dewi Duplikat', `${TEST_PREFIX}SSI01`, TEST_DATE_1, 'MITSUBISHI XPANDER', 'Proses Penyerahan', 950, 'Duplikat faktor sama'],
      ['Rudi Hartono', `${TEST_PREFIX}SSI02`, makeLocalDateFromIso(TEST_DATE_2), 'MITSUBISHI PAJERO', 'Fasilitas Dealer', 890, 'Ruang tunggu ramai'],
      ['Agus Invalid', `${TEST_PREFIX}SSI03`, TEST_DATE_2, 'MITSUBISHI XFORCE', 'Salesman', 1500, 'Score diluar batas']
    ],
    'Template SSI'
  )

  const ssiParsed = parseExcelBuffer(ssiExcelBuf, 'ssi')
  console.log('Hasil parse klien SSI (Excel):', {
    status: ssiParsed.status,
    totalRead: ssiParsed.totalRead,
    uniqueValidCount: ssiParsed.uniqueValidCount,
    duplicateCount: ssiParsed.duplicateCount,
    invalidCount: ssiParsed.invalidCount,
    invalidRows: ssiParsed.invalidRows
  })
  assert.equal(ssiParsed.uniqueValidCount, 2)
  assert.equal(ssiParsed.duplicateCount, 1)
  assert.equal(ssiParsed.invalidCount, 1)

  const ssiUploadPayload = [
    ...stripUploadRowMeta(ssiParsed.validRows),
    {
      survey_date: TEST_DATE_2,
      nama: 'Agus Invalid',
      rangka: `${TEST_PREFIX}SSI03`,
      kendaraan: 'MITSUBISHI XFORCE',
      faktor: 'Salesman',
      score: 1500,
      note: 'Score invalid server check'
    }
  ]

  const ssiUpRes = await fetch(`${API_BASE}/portal/ssi/upload`, {
    method: 'POST',
    headers: portalHeaders,
    body: JSON.stringify({ rows: ssiUploadPayload })
  })
  const ssiUpJson = await ssiUpRes.json()
  console.log('Respons POST /portal/ssi/upload:', JSON.stringify(ssiUpJson))
  assert.equal(ssiUpRes.ok && ssiUpJson.success, true)
  assert.equal(ssiUpJson.inserted, 2)
  assert.equal(ssiUpJson.skipped_duplicate, 1)
  assert.equal(ssiUpJson.skipped_invalid, 1)

  // 2d. Verifikasi GET summary dan list keduanya (identik dengan request UI)
  const [npsSumRes, npsListRes, ssiSumRes, ssiListRes] = await Promise.all([
    fetch(`${API_BASE}/portal/nps/summary?from=${FROM_YM}&to=${CURRENT_YM}`, { headers: portalHeaders }),
    fetch(`${API_BASE}/portal/nps/list?month=${CURRENT_YM}&page=1&per_page=25`, { headers: portalHeaders }),
    fetch(`${API_BASE}/portal/ssi/summary?from=${FROM_YM}&to=${CURRENT_YM}`, { headers: portalHeaders }),
    fetch(
      `${API_BASE}/portal/ssi/list?month=${CURRENT_YM}&page=1&per_page=25&faktor=${encodeURIComponent('Fasilitas Dealer')}`,
      { headers: portalHeaders }
    )
  ])

  const [npsSumJson, npsListJson, ssiSumJson, ssiListJson] = await Promise.all([
    npsSumRes.json(),
    npsListRes.json(),
    ssiSumRes.json(),
    ssiListRes.json()
  ])

  console.log('GET /portal/nps/summary:', JSON.stringify(npsSumJson))
  console.log('GET /portal/nps/list (count):', npsListJson.total, 'first rangka:', npsListJson.data?.[0]?.rangka)
  console.log('GET /portal/ssi/summary:', JSON.stringify(ssiSumJson))
  console.log('GET /portal/ssi/list?faktor=Fasilitas Dealer (count):', ssiListJson.total)

  assert.equal(npsSumJson.success, true)
  assert.ok(npsListJson.total >= 1)
  assert.equal(ssiSumJson.success, true)
  assert.ok(ssiListJson.total >= 1)

  return portalUser
}

async function verifyUiViaCdp(portalUser) {
  logSection('3. Verifikasi UI Nyata pada Dev Server via Chrome CDP (Tanpa Puppeteer/Playwright)')

  const chromeBin = findChromeBinary()
  assert.ok(chromeBin, 'Chrome atau Edge tidak ditemukan untuk uji CDP')
  console.log('Browser CDP:', chromeBin)

  // Cek dev server aktif
  const ping = await fetch(DEV_URL).catch(() => null)
  assert.ok(ping && ping.ok, `Vite dev server tidak merespons di ${DEV_URL}`)

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nssi-cdp-'))
  const browserProc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ],
    { stdio: 'ignore' }
  )

  let cdp = null
  try {
    let wsUrl = null
    for (let i = 0; i < 30; i += 1) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)
        const targets = await listRes.json()
        const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
        if (pageTarget) {
          wsUrl = pageTarget.webSocketDebuggerUrl
          break
        }
      } catch {
        // wait
      }
      await sleep(250)
    }
    assert.ok(wsUrl, 'Gagal terhubung ke endpoint CDP browser')

    cdp = new SimpleCdpClient(wsUrl)
    await cdp.connect()

    const consoleErrors = []
    const pageExceptions = []
    const apiRequests = []

    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Network.enable')
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 860,
      deviceScaleFactor: 1,
      mobile: false
    })

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push(p.args.map((a) => a.value ?? a.description).join(' '))
      }
    })
    cdp.on('Runtime.exceptionThrown', (p) => {
      pageExceptions.push(p.exceptionDetails?.text || 'Uncaught exception')
    })
    cdp.on('Network.requestWillBeSent', (p) => {
      if (p.request.url.includes('/portal/nps/') || p.request.url.includes('/portal/ssi/')) {
        apiRequests.push(p.request.url)
      }
    })

    // Seed session portal di origin dev server
    await cdp.send('Page.navigate', { url: `${DEV_URL}/portal/login` })
    await cdp.waitFor(`document.readyState === 'complete' && document.querySelector('#root')?.childElementCount > 0`, 15000, 'login page mount')
    await cdp.evalJs(`
      localStorage.setItem('sunny_portal_auth', 'true');
      localStorage.setItem('sunny_portal_current_user', ${JSON.stringify(JSON.stringify(portalUser))});
    `)

    // Buka halaman target /portal/sales/nps-ssi
    apiRequests.length = 0
    await cdp.send('Page.navigate', { url: `${DEV_URL}/portal/sales/nps-ssi` })
    await cdp.waitFor(`Boolean(document.querySelector('.nssi-title') && document.querySelector('svg.nssi-svg-canvas'))`, 15000, 'NPS & SSI grafik render')
    await sleep(400)

    const initialState = await cdp.evalJs(`({
      title: document.querySelector('.nssi-title')?.textContent?.trim(),
      placeholderGone: !document.body.innerText.includes('siap dikembangkan'),
      monthText: document.querySelector('.nssi-month-display')?.textContent?.trim(),
      heroNum: document.querySelector('.nssi-hero-kpi-num')?.textContent?.trim(),
      targetText: document.querySelector('.nssi-target-pill')?.textContent?.trim(),
      svgCount: document.querySelectorAll('svg.nssi-svg-canvas').length
    })`)
    console.log('State awal (NPS > Grafik):', initialState)
    console.log('Lazy API calls saat awal dibuka:', apiRequests)

    assert.equal(initialState.title, 'NPS & SSI')
    assert.equal(initialState.placeholderGone, true, 'Placeholder lama masih tampil')
    assert.equal(initialState.targetText, 'Target 84')
    assert.equal(initialState.svgCount, 1)
    assert.ok(
      apiRequests.some((u) => u.includes('/portal/nps/summary')),
      'NPS summary seharusnya di-fetch saat NPS > Grafik aktif'
    )
    assert.ok(
      !apiRequests.some((u) => u.includes('/portal/nps/list') || u.includes('/portal/ssi/')),
      'Sub-tab lain tidak boleh di-fetch sebelum dibuka (lazy)'
    )

    // Uji navigasi bulan global + tidak reset saat pindah tab
    const monthBefore = initialState.monthText
    await cdp.evalJs(`document.querySelector('button[aria-label="Bulan sebelumnya"]').click()`)
    await sleep(700)
    const monthAfterPrev = await cdp.evalJs(`document.querySelector('.nssi-month-display')?.textContent?.trim()`)
    assert.notEqual(monthAfterPrev, monthBefore, 'Navigasi bulan sebelumnya harus mengubah bulan')

    // Pindah ke tab SSI, pastikan bulan TIDAK reset
    await cdp.evalJs(`document.getElementById('tab-ssi').click()`)
    await sleep(900)
    const monthOnSsi = await cdp.evalJs(`document.querySelector('.nssi-month-display')?.textContent?.trim()`)
    assert.equal(monthOnSsi, monthAfterPrev, 'Pindah ke tab SSI tidak boleh mereset bulan')

    // Kembali ke bulan berjalan via tombol "Bulan Ini"
    await cdp.evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Bulan Ini').click()`)
    await cdp.waitFor(`Boolean(document.querySelector('.nssi-weakest-name'))`, 10000, 'SSI weakest faktor render')

    // Verifikasi SSI > Grafik
    const ssiGrafik = await cdp.evalJs(`({
      heroText: document.querySelector('.nssi-hero-kpi-num')?.textContent?.trim(),
      targetText: document.querySelector('.nssi-target-pill')?.textContent?.trim(),
      weakest: document.querySelector('.nssi-weakest-name')?.textContent?.trim(),
      svgCount: document.querySelectorAll('svg.nssi-svg-canvas').length
    })`)
    console.log('SSI > Grafik:', ssiGrafik)
    assert.equal(ssiGrafik.targetText, 'Target 940')
    assert.equal(ssiGrafik.weakest, 'Fasilitas Dealer', 'Faktor terlemah harus Fasilitas Dealer (890 < 960)')
    assert.equal(ssiGrafik.svgCount, 1)

    // Klik sub-tab Data di SSI -> cek tabel & dropdown Faktor
    await cdp.evalJs(`Array.from(document.querySelectorAll('.nssi-subtab')).find(b => b.textContent.trim() === 'Data').click()`)
    await cdp.waitFor(`document.querySelectorAll('.nssi-table tbody tr').length >= 2`, 10000, 'SSI Data rows')
    const ssiDataState = await cdp.evalJs(`({
      rowCount: document.querySelectorAll('.nssi-table tbody tr').length,
      faktorOptions: Array.from(document.querySelectorAll('#nssi-faktor-filter option')).map(o => o.value)
    })`)
    console.log('SSI > Data:', ssiDataState)
    assert.ok(ssiDataState.rowCount >= 2)
    assert.ok(ssiDataState.faktorOptions.includes('Fasilitas Dealer'))

    // Kembali ke NPS > Data -> cek baris data & buka modal Upload + Escape
    await cdp.evalJs(`document.getElementById('tab-nps').click()`)
    await cdp.waitFor(`Boolean(document.querySelector('.nssi-table tbody tr .nssi-badge')?.textContent?.includes('Promoter'))`, 10000, 'NPS Data rows')
    const npsDataState = await cdp.evalJs(`({
      rowCount: document.querySelectorAll('.nssi-table tbody tr').length,
      firstScoreBadge: document.querySelector('.nssi-table tbody tr .nssi-badge')?.textContent?.trim()
    })`)
    console.log('NPS > Data:', npsDataState)
    assert.ok(npsDataState.rowCount >= 1)
    assert.ok(npsDataState.firstScoreBadge.includes('Promoter'))

    // Buka Modal Upload, cek input file Excel (tanpa textarea/Tempel), uji upload file nyata via CDP, lalu tutup via Escape
    await cdp.evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Upload Data')).click()`)
    await sleep(300)
    const modalOpenState = await cdp.evalJs(`({
      isOpen: Boolean(document.querySelector('.nssi-modal-box')),
      title: document.getElementById('nssi-upload-modal-title')?.textContent?.trim(),
      hasTextarea: Boolean(document.querySelector('.nssi-modal-box textarea')),
      hasTempelText: /tempel/i.test(document.querySelector('.nssi-modal-box')?.innerText || ''),
      hasFileInput: Boolean(document.querySelector('.nssi-modal-box input[type="file"][accept=".xlsx,.xls,.csv"]')),
      saveDisabled: Boolean(document.querySelector('.nssi-modal-foot .nssi-btn-primary')?.disabled)
    })`)
    console.log('Modal Upload dibuka:', modalOpenState)
    assert.equal(modalOpenState.isOpen, true)
    assert.equal(modalOpenState.hasTextarea, false, 'Modal tidak boleh memiliki textarea')
    assert.equal(modalOpenState.hasTempelText, false, 'Modal tidak boleh memuat teks Tempel')
    assert.equal(modalOpenState.hasFileInput, true, 'Modal harus memiliki input file Excel (.xlsx,.xls,.csv)')
    assert.equal(modalOpenState.saveDisabled, true)

    // Uji unggah berkas Excel nyata ke modal via CDP DOM.setFileInputFiles
    const tmpXlsxPath = path.join(userDataDir, 'uji-modal-nps.xlsx')
    const tmpWb = XLSX.utils.book_new()
    const tmpWs = XLSX.utils.aoa_to_sheet([
      ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Score', 'Note'],
      ['UI Modal Valid', `${TEST_PREFIX}UIN01`, makeLocalDateFromIso(TEST_DATE_1), 'MITSUBISHI XPANDER', 10, 'OK'],
      ['UI Modal Dup', `${TEST_PREFIX}UIN01`, TEST_DATE_1, 'MITSUBISHI XPANDER', 9, 'Duplikat'],
      ['UI Modal Invalid', `${TEST_PREFIX}UIN02`, TEST_DATE_1, 'MITSUBISHI XFORCE', 20, 'Invalid score']
    ])
    XLSX.utils.book_append_sheet(tmpWb, tmpWs, 'Template NPS')
    XLSX.writeFile(tmpWb, tmpXlsxPath)

    await cdp.send('DOM.enable')
    const doc = await cdp.send('DOM.getDocument', { depth: -1 })
    const fileInputNode = await cdp.send('DOM.querySelector', {
      nodeId: doc.root.nodeId,
      selector: '#nssi-excel-file-input'
    })
    assert.ok(fileInputNode.nodeId, 'Input file #nssi-excel-file-input tidak ditemukan')
    await cdp.send('DOM.setFileInputFiles', {
      nodeId: fileInputNode.nodeId,
      files: [tmpXlsxPath]
    })
    await cdp.waitFor(`Boolean(document.querySelector('.nssi-preview-panel'))`, 10000, 'Preview Excel modal render')
    const previewState = await cdp.evalJs(`({
      fileName: document.querySelector('.nssi-file-selected-name')?.textContent?.trim(),
      stats: Array.from(document.querySelectorAll('.nssi-preview-stat-val')).map(el => el.textContent.trim()),
      saveDisabled: Boolean(document.querySelector('.nssi-modal-foot .nssi-btn-primary')?.disabled)
    })`)
    console.log('Preview modal setelah upload file .xlsx nyata:', previewState)
    assert.equal(previewState.fileName, 'uji-modal-nps.xlsx')
    assert.deepEqual(previewState.stats, ['3', '1', '1', '1'])
    assert.equal(previewState.saveDisabled, false, 'Tombol Simpan harus aktif saat baris valid >= 1')

    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await sleep(250)
    const modalClosed = await cdp.evalJs(`!document.querySelector('.nssi-modal-box')`)
    assert.equal(modalClosed, true, 'Modal harus tertutup saat tombol Escape ditekan')
    console.log('PASS: Modal Upload Excel berfungsi (upload file nyata + preview + tombol Simpan aktif + tutup Escape).')

    // Cek responsif Desktop (1280), Tablet (820), Mobile (375) - nol horizontal overflow
    for (const vp of [
      { name: 'Desktop', width: 1280, height: 860, mobile: false },
      { name: 'Tablet', width: 820, height: 900, mobile: false },
      { name: 'Mobile', width: 375, height: 812, mobile: true }
    ]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile
      })
      await sleep(300)
      const overflow = await cdp.evalJs(`({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      })`)
      console.log(`Viewport ${vp.name} (${vp.width}px):`, overflow)
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth + 1,
        `Horizontal overflow pada viewport ${vp.name}: ${overflow.scrollWidth} > ${overflow.innerWidth}`
      )
    }

    assert.equal(consoleErrors.length, 0, `Console errors ditemukan: ${consoleErrors.join('; ')}`)
    assert.equal(pageExceptions.length, 0, `Page exceptions ditemukan: ${pageExceptions.join('; ')}`)
    console.log('PASS: Tidak ada console error maupun page exception.')
  } finally {
    if (cdp) cdp.close()
    browserProc.kill()
    await sleep(500)
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
    } catch {
      // Abaikan lock sementara CrashpadMetrics pada Windows di folder temp
    }
  }
}

function cleanupTestRows() {
  logSection('4. Pembersihan Data Uji di DB Lokal')
  const phpCode = `
    require 'api/vendor/autoload.php';
    $app = require_once 'api/bootstrap/app.php';
    $kernel = $app->make(Illuminate\\Contracts\\Console\\Kernel::class);
    $kernel->bootstrap();
    $delNps = Illuminate\\Support\\Facades\\DB::table('nps_data')->where('rangka', 'like', '${TEST_PREFIX}%')->delete();
    $delSsi = Illuminate\\Support\\Facades\\DB::table('ssi_data')->where('rangka', 'like', '${TEST_PREFIX}%')->delete();
    $remNps = Illuminate\\Support\\Facades\\DB::table('nps_data')->where('rangka', 'like', '${TEST_PREFIX}%')->count();
    $remSsi = Illuminate\\Support\\Facades\\DB::table('ssi_data')->where('rangka', 'like', '${TEST_PREFIX}%')->count();
    echo json_encode(['deleted_nps' => $delNps, 'deleted_ssi' => $delSsi, 'remaining_nps' => $remNps, 'remaining_ssi' => $remSsi]);
  `
  const out = execFileSync('php', ['-r', phpCode], { encoding: 'utf8' })
  const res = JSON.parse(out.trim())
  console.log('Cleanup DB lokal:', res)
  assert.equal(res.remaining_nps, 0)
  assert.equal(res.remaining_ssi, 0)
}

async function main() {
  try {
    await verifyExcelTemplates()
    await verifyExcelParserCases()
    const portalUser = await verifyParserAndApiUpload()
    await verifyUiViaCdp(portalUser)
  } finally {
    cleanupTestRows()
  }
  console.log('\nSEMUA PENGUJIAN NPS & SSI LULUS.')
}

main().catch((err) => {
  console.error('\nPENGUJIAN GAGAL:', err)
  process.exit(1)
})
