import * as XLSX from 'xlsx'

export const NPS_TARGET = 84
export const SSI_TARGET = 930
export const NPS_TARGET_STORAGE_KEY = 'portal_nps_target'
export const SSI_TARGET_STORAGE_KEY = 'portal_ssi_target'
export const MAX_PREVIEW_ERRORS = 10

export function loadStoredTarget(key, fallback, min, max) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback
    const raw = window.localStorage.getItem(key)
    if (raw === null || raw === '') return fallback
    const num = Number(raw)
    if (!Number.isFinite(num) || num < min || num > max) return fallback
    return Math.round(num)
  } catch {
    return fallback
  }
}

export function saveStoredTarget(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(key, String(value))
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]

export const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
]

export const TEMPLATE_CONFIG = {
  nps: {
    sheetName: 'Template NPS',
    fileNamePrefix: 'Template_Upload_NPS',
    headers: ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Score', 'Note'],
    fields: ['nama', 'rangka', 'survey_date', 'kendaraan', 'score', 'note'],
    scoreMin: 0,
    scoreMax: 10,
    sampleRows: [
      {
        Nama: 'CONTOH HAPUS 1',
        Rangka: 'MK2NCWPARNJ000001',
        'Survey Date': '2026-11-15',
        Kendaraan: 'MITSUBISHI XPANDER ULTIMATE',
        Score: 10,
        Note: 'Baris contoh, hapus sebelum upload'
      },
      {
        Nama: 'CONTOH HAPUS 2',
        Rangka: 'MK2NCWPARNJ000002',
        'Survey Date': '2026-11-18',
        Kendaraan: 'MITSUBISHI PAJERO SPORT DAKAR',
        Score: 8,
        Note: 'Baris contoh, hapus sebelum upload'
      }
    ]
  },
  ssi: {
    sheetName: 'Template SSI',
    fileNamePrefix: 'Template_Upload_SSI',
    headers: ['Nama', 'Rangka', 'Survey Date', 'Kendaraan', 'Faktor', 'Score', 'Note'],
    fields: ['nama', 'rangka', 'survey_date', 'kendaraan', 'faktor', 'score', 'note'],
    scoreMin: 0,
    scoreMax: 1000,
    sampleRows: [
      {
        Nama: 'CONTOH HAPUS 1',
        Rangka: 'MK2NCWPARNJ000001',
        'Survey Date': '2026-11-15',
        Kendaraan: 'MITSUBISHI XPANDER ULTIMATE',
        Faktor: 'Proses Penyerahan',
        Score: 960,
        Note: 'Baris contoh, hapus sebelum upload'
      },
      {
        Nama: 'CONTOH HAPUS 2',
        Rangka: 'MK2NCWPARNJ000002',
        'Survey Date': '2026-11-18',
        Kendaraan: 'MITSUBISHI PAJERO SPORT DAKAR',
        Faktor: 'Fasilitas Dealer',
        Score: 910,
        Note: 'Baris contoh, hapus sebelum upload'
      }
    ]
  }
}

export function getCurrentYearMonth(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function shiftYearMonth(ym, deltaMonths) {
  const [yStr, mStr] = String(ym).split('-')
  const year = Number(yStr)
  const monthIndex = Number(mStr) - 1
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return getCurrentYearMonth()
  }
  const dt = new Date(year, monthIndex + deltaMonths, 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
}

export function buildLast12Months(endYm) {
  const list = []
  for (let offset = -11; offset <= 0; offset += 1) {
    list.push(shiftYearMonth(endYm, offset))
  }
  return list
}

export function formatYearMonthLong(ym) {
  const [yStr, mStr] = String(ym || '').split('-')
  const y = Number(yStr)
  const m = Number(mStr) - 1
  if (!Number.isFinite(y) || m < 0 || m > 11) return String(ym || '-')
  return `${MONTH_NAMES_ID[m]} ${y}`
}

export function formatYearMonthShort(ym) {
  const [yStr, mStr] = String(ym || '').split('-')
  const y = Number(yStr)
  const m = Number(mStr) - 1
  if (!Number.isFinite(y) || m < 0 || m > 11) return String(ym || '-')
  return `${MONTH_SHORT_ID[m]} ${String(y).slice(-2)}`
}

export function formatSurveyDateId(iso) {
  if (!iso) return '-'
  const clean = String(iso).slice(0, 10)
  const parts = clean.split('-')
  if (parts.length !== 3) return clean
  const y = Number(parts[0])
  const m = Number(parts[1]) - 1
  const d = Number(parts[2])
  if (!Number.isFinite(y) || m < 0 || m > 11 || !Number.isFinite(d)) return clean
  return `${d} ${MONTH_SHORT_ID[m]} ${y}`
}

export function buildTemplateWorkbook(mode) {
  const cfg = TEMPLATE_CONFIG[mode]
  if (!cfg) {
    throw new Error(`Mode template tidak dikenal: ${mode}`)
  }
  const ws = XLSX.utils.json_to_sheet(cfg.sampleRows, { header: cfg.headers })
  ws['!cols'] = cfg.headers.map((h) => {
    if (h === 'Note') return { wch: 36 }
    if (h === 'Kendaraan') return { wch: 30 }
    if (h === 'Rangka') return { wch: 22 }
    if (h === 'Nama' || h === 'Faktor') return { wch: 22 }
    return { wch: 14 }
  })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, cfg.sheetName)
  return wb
}

export function downloadTemplateExcel(mode) {
  const cfg = TEMPLATE_CONFIG[mode]
  const wb = buildTemplateWorkbook(mode)
  XLSX.writeFile(wb, `${cfg.fileNamePrefix}.xlsx`)
}

function isValidCalendarDate(year, month, day) {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const dt = new Date(Date.UTC(year, month - 1, day))
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  )
}

export function parseSurveyDateClient(raw) {
  if (raw === null || raw === undefined) return null

  if (raw instanceof Date) {
    if (!Number.isFinite(raw.getTime())) return null
    // Kompensasi drift sub-menit SheetJS (cellDates: true) pada epoch 1899 LMT
    const adjusted = new Date(raw.getTime() + 60000)
    const y = adjusted.getFullYear()
    const mo = adjusted.getMonth() + 1
    const d = adjusted.getDate()
    if (isValidCalendarDate(y, mo, d)) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    return null
  }

  if (typeof raw === 'number') {
    if (Number.isFinite(raw) && raw >= 20000 && raw <= 80000) {
      const ms = Math.round((raw - 25569) * 86400) * 1000
      const dt = new Date(ms)
      const y = dt.getUTCFullYear()
      const mo = dt.getUTCMonth() + 1
      const d = dt.getUTCDate()
      if (isValidCalendarDate(y, mo, d)) {
        return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      }
    }
    return null
  }

  const str = String(raw).trim()
  if (!str || str === '-' || str === '0000-00-00') return null

  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number(str)
    if (num >= 20000 && num <= 80000) {
      const ms = Math.round((num - 25569) * 86400) * 1000
      const dt = new Date(ms)
      const y = dt.getUTCFullYear()
      const mo = dt.getUTCMonth() + 1
      const d = dt.getUTCDate()
      if (isValidCalendarDate(y, mo, d)) {
        return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      }
    }
    return null
  }

  const ymd = str.match(/^(\d{4})[/-](\d{2})[/-](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/)
  if (ymd) {
    const y = Number(ymd[1])
    const mo = Number(ymd[2])
    const d = Number(ymd[3])
    if (isValidCalendarDate(y, mo, d)) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    return null
  }

  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmy) {
    let d = Number(dmy[1])
    let mo = Number(dmy[2])
    const y = Number(dmy[3])
    if (mo > 12 && d <= 12) {
      const tmp = d
      d = mo
      mo = tmp
    }
    if (isValidCalendarDate(y, mo, d)) {
      return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    return null
  }

  return null
}

function parseScoreClient(raw, min, max) {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null, reason: null }
  }
  const str = String(raw).trim()
  if (str === '') {
    return { valid: true, value: null, reason: null }
  }
  if (!/^-?\d+$/.test(str)) {
    return { valid: false, value: null, reason: `Score harus angka bulat ${min}-${max}.` }
  }
  const num = Number(str)
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { valid: false, value: null, reason: `Score di luar rentang ${min}-${max} (${str}).` }
  }
  return { valid: true, value: num, reason: null }
}

function isCellEmpty(val) {
  if (val === null || val === undefined) return true
  if (val instanceof Date) return !Number.isFinite(val.getTime())
  return String(val).trim() === ''
}

function formatCellText(val) {
  if (val === null || val === undefined) return ''
  if (val instanceof Date) {
    return parseSurveyDateClient(val) || ''
  }
  return String(val).trim()
}

function normalizeHeaderCell(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function isSyntheticEmptyHeader(key) {
  return /^__EMPTY(?:_\d+)?$/.test(String(key))
}

export function readExcelSheetFromBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const firstSheetName = workbook.SheetNames?.[0] || ''
  if (!firstSheetName) {
    return { sheetName: '', jsonRows: [], rawMatrix: [] }
  }
  const worksheet = workbook.Sheets[firstSheetName]
  if (!worksheet) {
    return { sheetName: firstSheetName, jsonRows: [], rawMatrix: [] }
  }
  const jsonRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' })
  const rawMatrix = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' })
  return {
    sheetName: firstSheetName,
    jsonRows,
    rawMatrix
  }
}

function buildEmptyParseResult(cfg, sheetName = '') {
  return {
    status: 'empty',
    sheetName,
    expectedHeaders: cfg.headers,
    detectedColumnCount: 0,
    headerMatches: false,
    canForceOrder: false,
    firstRowLooksLikeData: false,
    unknownHeaders: [],
    missingHeaders: [],
    totalRead: 0,
    validRows: [],
    uniqueValidCount: 0,
    duplicateCount: 0,
    invalidCount: 0,
    invalidRows: [],
    warningMessage: ''
  }
}

export function parseExcelSheet(sheetData, mode, options = {}) {
  const cfg = TEMPLATE_CONFIG[mode]
  if (!cfg) {
    throw new Error(`Mode tidak valid: ${mode}`)
  }

  const { forceTemplateOrder = false, skipFirstRowWhenForced = false } = options
  if (!sheetData) {
    return buildEmptyParseResult(cfg)
  }

  const sheetName = sheetData.sheetName || ''
  const jsonRows = Array.isArray(sheetData.jsonRows) ? sheetData.jsonRows : []
  const rawMatrix = Array.isArray(sheetData.rawMatrix) ? sheetData.rawMatrix : []

  const indexedMatrix = []
  rawMatrix.forEach((row, idx) => {
    if (!Array.isArray(row)) return
    if (row.some((cell) => !isCellEmpty(cell))) {
      indexedMatrix.push({ rowNumber: idx + 1, cells: row })
    }
  })

  if (indexedMatrix.length === 0) {
    return buildEmptyParseResult(cfg, sheetName)
  }

  let detectedColumnCount = 0
  for (const item of indexedMatrix) {
    for (let c = item.cells.length - 1; c >= 0; c -= 1) {
      if (!isCellEmpty(item.cells[c])) {
        if (c + 1 > detectedColumnCount) detectedColumnCount = c + 1
        break
      }
    }
  }

  const firstRow = indexedMatrix[0].cells.slice(0, detectedColumnCount)
  const expectedCount = cfg.headers.length
  const expectedFieldByNorm = new Map()
  const expectedHeaderByField = new Map()
  cfg.headers.forEach((header, idx) => {
    const field = cfg.fields[idx]
    expectedFieldByNorm.set(normalizeHeaderCell(header), field)
    expectedHeaderByField.set(field, header)
  })

  const useJsonRowsForHeaders = jsonRows.length > 0 && indexedMatrix[0].rowNumber === 1
  const rawHeaderKeys = useJsonRowsForHeaders
    ? Object.keys(jsonRows[0])
    : firstRow.map((cell, idx) => (isCellEmpty(cell) ? `__EMPTY_${idx}` : String(cell)))

  const headerKeyByField = {}
  const unknownHeaders = []

  rawHeaderKeys.forEach((rawKey) => {
    if (isSyntheticEmptyHeader(rawKey)) {
      if (useJsonRowsForHeaders) {
        const hasValues = jsonRows.some((row) => !isCellEmpty(row[rawKey]))
        if (hasValues) {
          unknownHeaders.push('(Kolom tanpa judul)')
        }
      }
      return
    }
    const norm = normalizeHeaderCell(rawKey)
    const matchedField = expectedFieldByNorm.get(norm)
    if (matchedField && !(matchedField in headerKeyByField)) {
      headerKeyByField[matchedField] = rawKey
    } else if (norm !== '') {
      unknownHeaders.push(String(rawKey).trim())
    }
  })

  const missingHeaders = cfg.fields
    .filter((field) => !(field in headerKeyByField))
    .map((field) => expectedHeaderByField.get(field))

  const headerMatches = missingHeaders.length === 0

  const surveyDateIndex = cfg.fields.indexOf('survey_date')
  const firstRowLooksLikeData =
    firstRow.length >= surveyDateIndex + 1 &&
    parseSurveyDateClient(firstRow[surveyDateIndex]) !== null

  const canForceOrder =
    detectedColumnCount === expectedCount ||
    (firstRowLooksLikeData && detectedColumnCount === expectedCount - 1)

  if (!headerMatches && !forceTemplateOrder) {
    let warningMessage
    if (firstRowLooksLikeData && canForceOrder) {
      warningMessage = `Berkas tidak memiliki baris header template (${cfg.headers.join(' | ')}). Baris pertama terdeteksi sebagai data dengan ${detectedColumnCount} kolom.`
    } else if (canForceOrder) {
      warningMessage = `Header tidak sesuai template (${cfg.headers.join(' | ')}). Kolom wajib belum ditemukan: ${missingHeaders.join(', ')}. Jumlah kolom cocok (${detectedColumnCount} kolom).`
    } else {
      warningMessage = `Header dan jumlah kolom tidak sesuai template: ditemukan ${detectedColumnCount} kolom, seharusnya ${expectedCount} kolom (${cfg.headers.join(' | ')}). Kolom wajib belum ditemukan: ${missingHeaders.join(', ')}.`
    }

    return {
      status: 'header_mismatch',
      sheetName,
      expectedHeaders: cfg.headers,
      detectedColumnCount,
      headerMatches: false,
      canForceOrder,
      firstRowLooksLikeData,
      unknownHeaders,
      missingHeaders,
      totalRead: 0,
      validRows: [],
      uniqueValidCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      invalidRows: [],
      warningMessage
    }
  }

  const candidateRows = []
  if (headerMatches) {
    if (useJsonRowsForHeaders) {
      jsonRows.forEach((rawObj, idx) => {
        const hasAnyValue = Object.values(rawObj).some((val) => !isCellEmpty(val))
        if (!hasAnyValue) return
        const extracted = {}
        cfg.fields.forEach((field) => {
          extracted[field] = rawObj[headerKeyByField[field]]
        })
        candidateRows.push({
          rowNumber: idx + 2,
          raw: extracted
        })
      })
    } else {
      const colIdxByField = {}
      firstRow.forEach((cell, cIdx) => {
        const matchedField = expectedFieldByNorm.get(normalizeHeaderCell(cell))
        if (matchedField && !(matchedField in colIdxByField)) {
          colIdxByField[matchedField] = cIdx
        }
      })
      indexedMatrix.slice(1).forEach((entry) => {
        const extracted = {}
        cfg.fields.forEach((field) => {
          const cIdx = colIdxByField[field]
          extracted[field] = cIdx !== undefined ? entry.cells[cIdx] : ''
        })
        candidateRows.push({
          rowNumber: entry.rowNumber,
          raw: extracted
        })
      })
    }
  } else {
    const startIndex = skipFirstRowWhenForced ? 1 : 0
    indexedMatrix.slice(startIndex).forEach((entry) => {
      const extracted = {}
      cfg.fields.forEach((field, fieldIdx) => {
        extracted[field] = entry.cells[fieldIdx] !== undefined ? entry.cells[fieldIdx] : ''
      })
      candidateRows.push({
        rowNumber: entry.rowNumber,
        raw: extracted
      })
    })
  }

  const seenKeys = new Set()
  const validRows = []
  const invalidRows = []
  let duplicateCount = 0
  let invalidCount = 0

  candidateRows.forEach(({ rowNumber, raw }) => {
    const nama = formatCellText(raw.nama)
    const rangka = formatCellText(raw.rangka)
    const kendaraan = formatCellText(raw.kendaraan)
    const faktor = mode === 'ssi' ? formatCellText(raw.faktor) : undefined
    const note = formatCellText(raw.note)
    const rawDateEmpty = isCellEmpty(raw.survey_date)
    const parsedDate = parseSurveyDateClient(raw.survey_date)
    const scoreCheck = parseScoreClient(raw.score, cfg.scoreMin, cfg.scoreMax)

    const reasons = []
    if (!nama) {
      reasons.push('Nama kosong')
    } else if (nama.length > 100) {
      reasons.push('Nama lebih dari 100 karakter')
    }
    if (!rangka) {
      reasons.push('Rangka kosong')
    } else if (rangka.length > 50) {
      reasons.push('Rangka lebih dari 50 karakter')
    }
    if (!parsedDate) {
      reasons.push(rawDateEmpty ? 'Survey Date kosong' : 'Survey Date tidak valid')
    }
    if (kendaraan.length > 100) {
      reasons.push('Kendaraan lebih dari 100 karakter')
    }
    if (mode === 'ssi' && faktor && faktor.length > 100) {
      reasons.push('Faktor lebih dari 100 karakter')
    }
    if (!scoreCheck.valid) {
      reasons.push(scoreCheck.reason)
    }

    if (reasons.length > 0) {
      invalidCount += 1
      if (invalidRows.length < MAX_PREVIEW_ERRORS) {
        invalidRows.push({
          row: rowNumber,
          nama: nama || '-',
          rangka: rangka || '-',
          reason: reasons.join('; ')
        })
      }
      return
    }

    const dedupeKey =
      mode === 'ssi'
        ? `${rangka.toUpperCase()}|${parsedDate}|${(faktor || '\0NULL').toUpperCase()}`
        : `${rangka.toUpperCase()}|${parsedDate}`

    const isDuplicateInFile = seenKeys.has(dedupeKey)
    if (isDuplicateInFile) {
      duplicateCount += 1
    } else {
      seenKeys.add(dedupeKey)
    }

    const payloadRow = {
      survey_date: parsedDate,
      nama,
      rangka,
      kendaraan: kendaraan || null,
      score: scoreCheck.value,
      note: note || null
    }
    if (mode === 'ssi') {
      payloadRow.faktor = faktor || null
    }

    validRows.push({
      ...payloadRow,
      _rowNumber: rowNumber,
      _isDuplicateInFile: isDuplicateInFile
    })
  })

  return {
    status: 'parsed',
    sheetName,
    expectedHeaders: cfg.headers,
    detectedColumnCount,
    headerMatches,
    canForceOrder,
    firstRowLooksLikeData,
    unknownHeaders: headerMatches ? unknownHeaders : [],
    missingHeaders: headerMatches ? [] : missingHeaders,
    totalRead: candidateRows.length,
    validRows,
    uniqueValidCount: validRows.filter((r) => !r._isDuplicateInFile).length,
    duplicateCount,
    invalidCount,
    invalidRows,
    warningMessage: ''
  }
}

export function parseExcelBuffer(buffer, mode, options = {}) {
  const sheetData = readExcelSheetFromBuffer(buffer)
  return parseExcelSheet(sheetData, mode, options)
}

export function stripUploadRowMeta(rows) {
  return rows.map((row) => {
    const clean = {
      survey_date: row.survey_date,
      nama: row.nama,
      rangka: row.rangka,
      kendaraan: row.kendaraan,
      score: row.score,
      note: row.note
    }
    if ('faktor' in row) {
      clean.faktor = row.faktor
    }
    return clean
  })
}

export function computeWeakestSsiFaktor(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return null
  const map = new Map()
  for (const row of rows) {
    const faktor = row?.faktor ? String(row.faktor).trim() : ''
    const score = row?.score
    if (!faktor || score === null || score === undefined || score === '') continue
    const num = Number(score)
    if (!Number.isFinite(num)) continue
    const entry = map.get(faktor) || { faktor, sum: 0, count: 0 }
    entry.sum += num
    entry.count += 1
    map.set(faktor, entry)
  }

  let weakest = null
  for (const entry of map.values()) {
    const avg = Math.round((entry.sum / entry.count) * 100) / 100
    if (!weakest || avg < weakest.avg) {
      weakest = { faktor: entry.faktor, avg, count: entry.count }
    }
  }
  return weakest
}

export function extractDistinctFaktors(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return []
  const set = new Set()
  for (const row of rows) {
    const f = row?.faktor ? String(row.faktor).trim() : ''
    if (f) set.add(f)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID'))
}

export function groupSsiRowsByRangka(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { groups: [], faktorColumns: [] }
  }

  const groupMap = new Map()
  const faktorSet = new Set()

  for (const row of rows) {
    const rawRangka = row?.rangka ? String(row.rangka).trim() : ''
    const key = rawRangka ? rawRangka.toUpperCase() : `__NO_RANGKA_${row?.id ?? groupMap.size}`
    const faktorLabel = row?.faktor && String(row.faktor).trim() !== ''
      ? String(row.faktor).trim()
      : 'Tanpa Faktor'

    faktorSet.add(faktorLabel)

    let group = groupMap.get(key)
    if (!group) {
      group = {
        key,
        rangka: rawRangka || '-',
        nama: row?.nama || '-',
        survey_date: row?.survey_date || null,
        kendaraan: row?.kendaraan || '-',
        rows: [],
        scoresByFaktor: new Map()
      }
      groupMap.set(key, group)
    }

    group.rows.push(row)
    if (!group.scoresByFaktor.has(faktorLabel)) {
      group.scoresByFaktor.set(faktorLabel, row?.score ?? null)
    }
  }

  const faktorColumns = Array.from(faktorSet).sort((a, b) => {
    if (a === 'Tanpa Faktor') return 1
    if (b === 'Tanpa Faktor') return -1
    return a.localeCompare(b, 'id-ID')
  })

  return {
    groups: Array.from(groupMap.values()),
    faktorColumns
  }
}
