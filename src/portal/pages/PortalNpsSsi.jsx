import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from 'react'
import {
  HiOutlineChartBarSquare,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlineCalendarDays,
  HiOutlineMagnifyingGlass,
  HiOutlineArrowUpTray,
  HiOutlineXMark,
  HiOutlineArrowPath,
  HiOutlineArrowTrendingUp,
  HiOutlineArrowTrendingDown,
  HiOutlineMinusSmall
} from 'react-icons/hi2'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import {
  NPS_TARGET,
  SSI_TARGET,
  NPS_TARGET_STORAGE_KEY,
  SSI_TARGET_STORAGE_KEY,
  MONTH_SHORT_ID,
  loadStoredTarget,
  saveStoredTarget,
  getCurrentYearMonth,
  shiftYearMonth,
  buildLast12Months,
  formatYearMonthLong,
  formatYearMonthShort,
  formatSurveyDateId,
  computeWeakestSsiFaktor,
  extractDistinctFaktors,
  groupSsiRowsByRangka
} from '../utils/npsSsiHelper.js'
import NpsStackedChart from '../components/npsSsi/NpsStackedChart.jsx'
import SsiTrendChart from '../components/npsSsi/SsiTrendChart.jsx'
import NpsSsiUploadModal from '../components/npsSsi/NpsSsiUploadModal.jsx'
import './PortalNpsSsi.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api').replace(/\/+$/, '')
const PER_PAGE = 25

function buildPaginationWindow(current, last) {
  if (last <= 7) {
    return Array.from({ length: last }, (_, idx) => idx + 1)
  }
  const pages = new Set([1, last, current, current - 1, current + 1])
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= last)
    .sort((a, b) => a - b)

  const out = []
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      out.push('ellipsis-' + i)
    }
    out.push(sorted[i])
  }
  return out
}

function renderDeltaBadge(currentVal, prevVal, prevMonthYm) {
  if (currentVal === null || currentVal === undefined) {
    return <span className="nssi-delta-badge is-neutral">Belum ada skor bulan ini</span>
  }
  if (prevVal === null || prevVal === undefined) {
    return (
      <span className="nssi-delta-badge is-neutral">
        Data {formatYearMonthShort(prevMonthYm)} belum tersedia
      </span>
    )
  }
  const diff = Math.round((Number(currentVal) - Number(prevVal)) * 10) / 10
  if (diff > 0) {
    return (
      <span className="nssi-delta-badge is-up">
        <HiOutlineArrowTrendingUp size={15} aria-hidden="true" />
        <span>+{diff.toFixed(1)} dibanding {formatYearMonthShort(prevMonthYm)}</span>
      </span>
    )
  }
  if (diff < 0) {
    return (
      <span className="nssi-delta-badge is-down">
        <HiOutlineArrowTrendingDown size={15} aria-hidden="true" />
        <span>{diff.toFixed(1)} dibanding {formatYearMonthShort(prevMonthYm)}</span>
      </span>
    )
  }
  return (
    <span className="nssi-delta-badge is-neutral">
      <HiOutlineMinusSmall size={15} aria-hidden="true" />
      <span>0.0 dibanding {formatYearMonthShort(prevMonthYm)}</span>
    </span>
  )
}

function renderNpsScoreBadge(score) {
  if (score === null || score === undefined || score === '') {
    return <span className="nssi-badge is-neutral">-</span>
  }
  const num = Number(score)
  if (num >= 9) {
    return (
      <span className="nssi-badge is-green" title="Promoter (9-10)">
        {num} · Promoter
      </span>
    )
  }
  if (num >= 7) {
    return (
      <span className="nssi-badge is-neutral" title="Passive (7-8)">
        {num} · Passive
      </span>
    )
  }
  return (
    <span className="nssi-badge is-red" title="Detractor (0-6)">
      {num} · Detractor
    </span>
  )
}

function renderSsiScoreBadge(score, target = SSI_TARGET) {
  if (score === null || score === undefined || score === '') {
    return <span className="nssi-badge is-neutral">-</span>
  }
  const num = Number(score)
  if (num >= target) {
    return <span className="nssi-badge is-green">{num}</span>
  }
  if (num >= 850) {
    return <span className="nssi-badge is-neutral">{num}</span>
  }
  return <span className="nssi-badge is-red">{num}</span>
}

export default function PortalNpsSsi() {
  const { user } = usePortalAuth()
  const currentMonth = useMemo(() => getCurrentYearMonth(), [])

  // Global month filter & month picker popover
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(() => Number(currentMonth.split('-')[0]))
  const monthPickerRef = useRef(null)

  // Editable targets persisted in localStorage
  const [npsTarget, setNpsTarget] = useState(() =>
    loadStoredTarget(NPS_TARGET_STORAGE_KEY, NPS_TARGET, 0, 100)
  )
  const [ssiTarget, setSsiTarget] = useState(() =>
    loadStoredTarget(SSI_TARGET_STORAGE_KEY, SSI_TARGET, 0, 1000)
  )

  const handleChangeNpsTarget = useCallback((nextVal) => {
    const num = Math.max(0, Math.min(100, Math.round(Number(nextVal) || 0)))
    setNpsTarget(num)
    saveStoredTarget(NPS_TARGET_STORAGE_KEY, num)
  }, [])

  const handleChangeSsiTarget = useCallback((nextVal) => {
    const num = Math.max(0, Math.min(1000, Math.round(Number(nextVal) || 0)))
    setSsiTarget(num)
    saveStoredTarget(SSI_TARGET_STORAGE_KEY, num)
  }, [])

  // Level-1 and Level-2 tabs
  const [activeTab, setActiveTab] = useState('nps') // 'nps' | 'ssi'
  const [activeSubTab, setActiveSubTab] = useState('grafik') // 'grafik' | 'data'

  // Search, filter, pagination & accordion per Data sub-tab
  const [npsSearchInput, setNpsSearchInput] = useState('')
  const [npsDebouncedSearch, setNpsDebouncedSearch] = useState('')
  const [npsPage, setNpsPage] = useState(1)

  const [ssiSearchInput, setSsiSearchInput] = useState('')
  const [ssiDebouncedSearch, setSsiDebouncedSearch] = useState('')
  const [ssiFaktorFilter, setSsiFaktorFilter] = useState('')
  const [ssiPage, setSsiPage] = useState(1)
  const [expandedSsiRangka, setExpandedSsiRangka] = useState(() => new Set())

  // In-memory state caches for lazy sub-tabs
  const [npsSummaryCache, setNpsSummaryCache] = useState({})
  const [npsSummaryLoading, setNpsSummaryLoading] = useState(false)
  const [npsSummaryError, setNpsSummaryError] = useState('')

  const [ssiSummaryCache, setSsiSummaryCache] = useState({})
  const [ssiSummaryLoading, setSsiSummaryLoading] = useState(false)
  const [ssiSummaryError, setSsiSummaryError] = useState('')

  const [npsListCache, setNpsListCache] = useState({})
  const [npsListLoading, setNpsListLoading] = useState(false)
  const [npsListError, setNpsListError] = useState('')

  const [ssiListCache, setSsiListCache] = useState({})
  const [ssiListLoading, setSsiListLoading] = useState(false)
  const [ssiListError, setSsiListError] = useState('')
  const [ssiFaktorsByMonth, setSsiFaktorsByMonth] = useState({})

  // Nonces to trigger forced reload after upload or retry
  const [reloadNonce, setReloadNonce] = useState({ nps: 0, ssi: 0 })

  // Shared upload modal state
  const [uploadModalMode, setUploadModalMode] = useState(null) // null | 'nps' | 'ssi'

  const handleSelectMonth = useCallback((nextOrUpdater) => {
    setSelectedMonth((prev) =>
      typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater
    )
    setNpsPage(1)
    setSsiPage(1)
    setSsiFaktorFilter('')
  }, [])

  const portalHeaders = useCallback(
    (includeJson = false) => {
      const headers = { Accept: 'application/json' }
      if (includeJson) {
        headers['Content-Type'] = 'application/json'
      }
      if (user?.role) headers['X-User-Role'] = user.role
      if (user?.id) headers['X-User-Id'] = String(user.id)
      return headers
    },
    [user]
  )

  const portalFetchJson = useCallback(
    async (path, options = {}) => {
      const isPost = options.method && options.method !== 'GET'
      const res = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
          ...portalHeaders(isPost),
          ...(options.headers || {})
        }
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json.success === false) {
        throw new Error(json.message || `Permintaan gagal (HTTP ${res.status})`)
      }
      return json
    },
    [portalHeaders]
  )

  // Close month picker on outside click or Escape
  useEffect(() => {
    if (!isMonthPickerOpen) return undefined
    const handlePointerDown = (e) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target)) {
        setIsMonthPickerOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMonthPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMonthPickerOpen])

  const ssiAccordionScope = `${selectedMonth}|${ssiDebouncedSearch}|${ssiFaktorFilter}|${ssiPage}`

  const toggleSsiGroup = useCallback(
    (groupKey) => {
      const scopedKey = `${ssiAccordionScope}|${groupKey}`
      setExpandedSsiRangka((prev) => {
        const next = new Set()
        for (const k of prev) {
          if (k.startsWith(`${ssiAccordionScope}|`)) {
            next.add(k)
          }
        }
        if (next.has(scopedKey)) {
          next.delete(scopedKey)
        } else {
          next.add(scopedKey)
        }
        return next
      })
    },
    [ssiAccordionScope]
  )

  // Debounce NPS search (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setNpsDebouncedSearch(npsSearchInput.trim())
      setNpsPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [npsSearchInput])

  // Debounce SSI search (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setSsiDebouncedSearch(ssiSearchInput.trim())
      setSsiPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [ssiSearchInput])

  const hasNpsSummary = Boolean(npsSummaryCache[selectedMonth])
  const hasSsiSummary = Boolean(ssiSummaryCache[selectedMonth])
  const npsListKey = `${selectedMonth}|${npsPage}|${npsDebouncedSearch}`
  const hasNpsList = Boolean(npsListCache[npsListKey])
  const ssiListKey = `${selectedMonth}|${ssiDebouncedSearch}|${ssiFaktorFilter}`
  const hasSsiList = Boolean(ssiListCache[ssiListKey])

  // Lazy Fetch 1: NPS > Grafik (12-month summary)
  useEffect(() => {
    if (activeTab !== 'nps' || activeSubTab !== 'grafik') return undefined
    if (hasNpsSummary) {
      return undefined
    }

    let cancelled = false
    const fromYm = shiftYearMonth(selectedMonth, -11)

    const loadNpsSummary = async () => {
      setNpsSummaryLoading(true)
      setNpsSummaryError('')
      try {
        const json = await portalFetchJson(
          `/portal/nps/summary?from=${encodeURIComponent(fromYm)}&to=${encodeURIComponent(selectedMonth)}`
        )
        if (cancelled) return
        const byMonth = {}
        for (const item of json.months || []) {
          byMonth[item.month] = item
        }
        setNpsSummaryCache((prev) => ({
          ...prev,
          [selectedMonth]: {
            byMonth,
            overall: json.overall || null
          }
        }))
      } catch (err) {
        if (!cancelled) {
          setNpsSummaryError(err.message || 'Gagal memuat ringkasan NPS.')
        }
      } finally {
        if (!cancelled) setNpsSummaryLoading(false)
      }
    }

    loadNpsSummary()
    return () => {
      cancelled = true
    }
  }, [activeTab, activeSubTab, selectedMonth, hasNpsSummary, reloadNonce.nps, portalFetchJson])

  // Lazy Fetch 2: SSI > Grafik (12-month summary + selected month's rows for weakest factor)
  useEffect(() => {
    if (activeTab !== 'ssi' || activeSubTab !== 'grafik') return undefined
    if (hasSsiSummary) {
      return undefined
    }

    let cancelled = false
    const fromYm = shiftYearMonth(selectedMonth, -11)

    const loadSsiGrafik = async () => {
      setSsiSummaryLoading(true)
      setSsiSummaryError('')
      try {
        const [summaryJson, firstListPage] = await Promise.all([
          portalFetchJson(
            `/portal/ssi/summary?from=${encodeURIComponent(fromYm)}&to=${encodeURIComponent(selectedMonth)}`
          ),
          portalFetchJson(
            `/portal/ssi/list?month=${encodeURIComponent(selectedMonth)}&per_page=100&page=1`
          )
        ])

        let monthRows = Array.isArray(firstListPage.data) ? [...firstListPage.data] : []
        const lastPage = Math.min(Number(firstListPage.last_page || 1), 10)
        if (lastPage > 1) {
          const extraPages = []
          for (let p = 2; p <= lastPage; p += 1) {
            extraPages.push(
              portalFetchJson(
                `/portal/ssi/list?month=${encodeURIComponent(selectedMonth)}&per_page=100&page=${p}`
              )
            )
          }
          const resolvedExtra = await Promise.all(extraPages)
          for (const pageJson of resolvedExtra) {
            if (Array.isArray(pageJson.data)) {
              monthRows = monthRows.concat(pageJson.data)
            }
          }
        }

        if (cancelled) return

        const byMonth = {}
        for (const item of summaryJson.months || []) {
          byMonth[item.month] = item
        }
        const weakestFaktor = computeWeakestSsiFaktor(monthRows)
        const faktors = extractDistinctFaktors(monthRows)

        setSsiSummaryCache((prev) => ({
          ...prev,
          [selectedMonth]: {
            byMonth,
            overall: summaryJson.overall || null,
            weakestFaktor
          }
        }))

        if (faktors.length > 0) {
          setSsiFaktorsByMonth((prev) => ({
            ...prev,
            [selectedMonth]: Array.from(new Set([...(prev[selectedMonth] || []), ...faktors])).sort((a, b) =>
              a.localeCompare(b, 'id-ID')
            )
          }))
        }
      } catch (err) {
        if (!cancelled) {
          setSsiSummaryError(err.message || 'Gagal memuat ringkasan SSI.')
        }
      } finally {
        if (!cancelled) setSsiSummaryLoading(false)
      }
    }

    loadSsiGrafik()
    return () => {
      cancelled = true
    }
  }, [activeTab, activeSubTab, selectedMonth, hasSsiSummary, reloadNonce.ssi, portalFetchJson])

  // Lazy Fetch 3: NPS > Data
  useEffect(() => {
    if (activeTab !== 'nps' || activeSubTab !== 'data') return undefined
    if (hasNpsList) {
      return undefined
    }

    let cancelled = false
    const params = new URLSearchParams({
      month: selectedMonth,
      page: String(npsPage),
      per_page: String(PER_PAGE)
    })
    if (npsDebouncedSearch) {
      params.set('search', npsDebouncedSearch)
    }

    const loadNpsList = async () => {
      setNpsListLoading(true)
      setNpsListError('')
      try {
        const json = await portalFetchJson(`/portal/nps/list?${params.toString()}`)
        if (cancelled) return
        setNpsListCache((prev) => ({
          ...prev,
          [npsListKey]: {
            data: Array.isArray(json.data) ? json.data : [],
            total: Number(json.total || 0),
            per_page: Number(json.per_page || PER_PAGE),
            current_page: Number(json.current_page || npsPage),
            last_page: Math.max(1, Number(json.last_page || 1))
          }
        }))
      } catch (err) {
        if (!cancelled) {
          setNpsListError(err.message || 'Gagal memuat daftar data NPS.')
        }
      } finally {
        if (!cancelled) setNpsListLoading(false)
      }
    }

    loadNpsList()
    return () => {
      cancelled = true
    }
  }, [activeTab, activeSubTab, npsListKey, hasNpsList, selectedMonth, npsPage, npsDebouncedSearch, reloadNonce.nps, portalFetchJson])

  // Lazy Fetch 4: SSI > Data (fetch all pages up to 10 pages so rangka grouping is complete)
  useEffect(() => {
    if (activeTab !== 'ssi' || activeSubTab !== 'data') return undefined
    if (hasSsiList) {
      return undefined
    }

    let cancelled = false
    const buildParams = (pageNum) => {
      const params = new URLSearchParams({
        month: selectedMonth,
        page: String(pageNum),
        per_page: '100'
      })
      if (ssiDebouncedSearch) {
        params.set('search', ssiDebouncedSearch)
      }
      if (ssiFaktorFilter) {
        params.set('faktor', ssiFaktorFilter)
      }
      return params.toString()
    }

    const loadSsiList = async () => {
      setSsiListLoading(true)
      setSsiListError('')
      try {
        const firstJson = await portalFetchJson(`/portal/ssi/list?${buildParams(1)}`)
        let allRows = Array.isArray(firstJson.data) ? [...firstJson.data] : []
        const lastPage = Math.min(Number(firstJson.last_page || 1), 10)
        if (lastPage > 1) {
          const extraRequests = []
          for (let p = 2; p <= lastPage; p += 1) {
            extraRequests.push(portalFetchJson(`/portal/ssi/list?${buildParams(p)}`))
          }
          const resolvedExtra = await Promise.all(extraRequests)
          for (const pageJson of resolvedExtra) {
            if (Array.isArray(pageJson.data)) {
              allRows = allRows.concat(pageJson.data)
            }
          }
        }
        if (cancelled) return

        setSsiListCache((prev) => ({
          ...prev,
          [ssiListKey]: {
            rows: allRows,
            totalRows: Number(firstJson.total || allRows.length)
          }
        }))

        const seenFaktors = extractDistinctFaktors(allRows)
        if (seenFaktors.length > 0) {
          setSsiFaktorsByMonth((prev) => ({
            ...prev,
            [selectedMonth]: Array.from(new Set([...(prev[selectedMonth] || []), ...seenFaktors])).sort((a, b) =>
              a.localeCompare(b, 'id-ID')
            )
          }))
        }
      } catch (err) {
        if (!cancelled) {
          setSsiListError(err.message || 'Gagal memuat daftar data SSI.')
        }
      } finally {
        if (!cancelled) setSsiListLoading(false)
      }
    }

    loadSsiList()
    return () => {
      cancelled = true
    }
  }, [
    activeTab,
    activeSubTab,
    ssiListKey,
    hasSsiList,
    selectedMonth,
    ssiDebouncedSearch,
    ssiFaktorFilter,
    reloadNonce.ssi,
    portalFetchJson
  ])

  const handleUploadSubmit = useCallback(
    async (rows) => {
      const mode = uploadModalMode || activeTab
      const endpoint = mode === 'ssi' ? '/portal/ssi/upload' : '/portal/nps/upload'
      const res = await portalFetchJson(endpoint, {
        method: 'POST',
        body: JSON.stringify({ rows })
      })

      if (mode === 'ssi') {
        setSsiSummaryCache({})
        setSsiListCache({})
        setSsiFaktorsByMonth({})
        setReloadNonce((prev) => ({ ...prev, ssi: prev.ssi + 1 }))
      } else {
        setNpsSummaryCache({})
        setNpsListCache({})
        setReloadNonce((prev) => ({ ...prev, nps: prev.nps + 1 }))
      }
      return res
    },
    [uploadModalMode, activeTab, portalFetchJson]
  )

  const handleRetryCurrent = () => {
    if (activeTab === 'nps') {
      if (activeSubTab === 'grafik') {
        setNpsSummaryCache((prev) => {
          const next = { ...prev }
          delete next[selectedMonth]
          return next
        })
      } else {
        setNpsListCache((prev) => {
          const next = { ...prev }
          delete next[npsListKey]
          return next
        })
      }
      setReloadNonce((prev) => ({ ...prev, nps: prev.nps + 1 }))
    } else {
      if (activeSubTab === 'grafik') {
        setSsiSummaryCache((prev) => {
          const next = { ...prev }
          delete next[selectedMonth]
          return next
        })
      } else {
        setSsiListCache((prev) => {
          const next = { ...prev }
          delete next[ssiListKey]
          return next
        })
      }
      setReloadNonce((prev) => ({ ...prev, ssi: prev.ssi + 1 }))
    }
  }

  // Derived 12-month series for NPS Grafik
  const prevMonthYm = useMemo(() => shiftYearMonth(selectedMonth, -1), [selectedMonth])
  const last12MonthKeys = useMemo(() => buildLast12Months(selectedMonth), [selectedMonth])

  const npsSummaryEntry = npsSummaryCache[selectedMonth] || null
  const npsSeries = useMemo(() => {
    const map = npsSummaryEntry?.byMonth || {}
    return last12MonthKeys.map((ym) => {
      const m = map[ym]
      return {
        month: ym,
        total: m ? Number(m.total || 0) : 0,
        scored: m ? Number(m.scored || 0) : 0,
        promoters: m ? Number(m.promoters || 0) : 0,
        passives: m ? Number(m.passives || 0) : 0,
        detractors: m ? Number(m.detractors || 0) : 0,
        nps_score: m && m.nps_score !== null && m.nps_score !== undefined ? Number(m.nps_score) : null,
        avg_score: m && m.avg_score !== null && m.avg_score !== undefined ? Number(m.avg_score) : null
      }
    })
  }, [npsSummaryEntry, last12MonthKeys])

  const npsCurrent = npsSeries[npsSeries.length - 1]
  const npsPrev = npsSeries[npsSeries.length - 2]

  // Derived 12-month series for SSI Grafik
  const ssiSummaryEntry = ssiSummaryCache[selectedMonth] || null
  const ssiSeries = useMemo(() => {
    const map = ssiSummaryEntry?.byMonth || {}
    return last12MonthKeys.map((ym) => {
      const m = map[ym]
      return {
        month: ym,
        total: m ? Number(m.total || 0) : 0,
        scored: m ? Number(m.scored || 0) : 0,
        avg_ssi: m && m.avg_ssi !== null && m.avg_ssi !== undefined ? Number(m.avg_ssi) : null
      }
    })
  }, [ssiSummaryEntry, last12MonthKeys])

  const ssiCurrent = ssiSeries[ssiSeries.length - 1]
  const ssiPrev = ssiSeries[ssiSeries.length - 2]

  const npsListEntry = npsListCache[npsListKey] || null
  const ssiListEntry = ssiListCache[ssiListKey] || null
  const ssiFaktorOptions = ssiFaktorsByMonth[selectedMonth] || []

  const groupedSsi = useMemo(
    () => groupSsiRowsByRangka(ssiListEntry?.rows || []),
    [ssiListEntry]
  )
  const totalSsiGroups = groupedSsi.groups.length
  const ssiLastPage = Math.max(1, Math.ceil(totalSsiGroups / PER_PAGE))
  const safeSsiPage = Math.min(ssiPage, ssiLastPage)
  const pagedSsiGroups = useMemo(
    () => groupedSsi.groups.slice((safeSsiPage - 1) * PER_PAGE, safeSsiPage * PER_PAGE),
    [groupedSsi.groups, safeSsiPage]
  )

  const pct = (part, whole) => {
    if (!whole || whole <= 0) return '0%'
    return `${Math.round((part / whole) * 100)}%`
  }

  return (
    <div className="nssi-page">
      {/* Global Page Header & Persistent Month Filter */}
      <header className="nssi-header">
        <div className="nssi-header-left">
          <div className="nssi-header-icon" aria-hidden="true">
            <HiOutlineChartBarSquare size={23} />
          </div>
          <div className="nssi-header-text">
            <h2 className="nssi-title">NPS &amp; SSI</h2>
            <p className="nssi-subtitle">
              Monitoring Net Promoter Score dan Sales Satisfaction Index per periode bulan.
            </p>
          </div>
        </div>

        <div className="nssi-header-actions">
          <div className="nssi-month-bar" ref={monthPickerRef} role="group" aria-label="Filter bulan global">
            <button
              type="button"
              className="nssi-month-arrow"
              onClick={() => {
                setIsMonthPickerOpen(false)
                handleSelectMonth((m) => shiftYearMonth(m, -1))
              }}
              aria-label="Bulan sebelumnya"
              title="Bulan sebelumnya"
            >
              <HiOutlineChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="nssi-month-display nssi-month-trigger"
              aria-expanded={isMonthPickerOpen}
              aria-haspopup="dialog"
              onClick={() => {
                const [year] = selectedMonth.split('-').map(Number)
                if (Number.isFinite(year)) setPickerYear(year)
                setIsMonthPickerOpen((prev) => !prev)
              }}
            >
              <HiOutlineCalendarDays size={16} className="nssi-month-icon" aria-hidden="true" />
              <span>{formatYearMonthLong(selectedMonth)}</span>
            </button>
            <button
              type="button"
              className="nssi-month-arrow"
              onClick={() => {
                setIsMonthPickerOpen(false)
                handleSelectMonth((m) => shiftYearMonth(m, 1))
              }}
              aria-label="Bulan berikutnya"
              title="Bulan berikutnya"
            >
              <HiOutlineChevronRight size={18} aria-hidden="true" />
            </button>

            {isMonthPickerOpen && (
              <div className="nssi-month-popover" role="dialog" aria-label="Pilih bulan dan tahun">
                <div className="nssi-month-year-bar">
                  <button
                    type="button"
                    className="nssi-month-arrow"
                    onClick={() => setPickerYear((y) => y - 1)}
                    aria-label="Tahun sebelumnya"
                  >
                    <HiOutlineChevronLeft size={15} aria-hidden="true" />
                  </button>
                  <span className="nssi-month-year-label">{pickerYear}</span>
                  <button
                    type="button"
                    className="nssi-month-arrow"
                    onClick={() => setPickerYear((y) => y + 1)}
                    aria-label="Tahun berikutnya"
                  >
                    <HiOutlineChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <div className="nssi-month-grid">
                  {MONTH_SHORT_ID.map((mName, idx) => {
                    const monthVal = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`
                    const isSelected = selectedMonth === monthVal
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          handleSelectMonth(monthVal)
                          setIsMonthPickerOpen(false)
                        }}
                        className={`nssi-month-cell ${isSelected ? 'is-selected' : ''}`}
                      >
                        {mName}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {selectedMonth !== currentMonth && (
            <button
              type="button"
              className="nssi-btn nssi-btn-secondary nssi-btn-compact"
              onClick={() => {
                setIsMonthPickerOpen(false)
                handleSelectMonth(currentMonth)
              }}
            >
              Bulan Ini
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace Shell with Level-1 Tabs and Level-2 Sub-Tabs */}
      <div className="nssi-workspace">
        <div className="nssi-tabs-header">
          <div className="nssi-primary-tabs" role="tablist" aria-label="Kategori survei">
            <button
              type="button"
              role="tab"
              id="tab-nps"
              aria-selected={activeTab === 'nps'}
              aria-controls="panel-nps"
              className={`nssi-primary-tab ${activeTab === 'nps' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('nps')}
            >
              NPS
            </button>
            <button
              type="button"
              role="tab"
              id="tab-ssi"
              aria-selected={activeTab === 'ssi'}
              aria-controls="panel-ssi"
              className={`nssi-primary-tab ${activeTab === 'ssi' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('ssi')}
            >
              SSI
            </button>
          </div>

          <div className="nssi-subtabs" role="tablist" aria-label="Tampilan grafik atau data">
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'grafik'}
              className={`nssi-subtab ${activeSubTab === 'grafik' ? 'is-active' : ''}`}
              onClick={() => setActiveSubTab('grafik')}
            >
              Grafik
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'data'}
              className={`nssi-subtab ${activeSubTab === 'data' ? 'is-active' : ''}`}
              onClick={() => setActiveSubTab('data')}
            >
              Data
            </button>
          </div>
        </div>

        {/* ============================================================
            TAB 1: NPS
            ============================================================ */}
        {activeTab === 'nps' && (
          <div id="panel-nps" role="tabpanel" aria-labelledby="tab-nps" className="nssi-panel-body">
            {activeSubTab === 'grafik' && (
              <>
                {(npsSummaryLoading || (!npsSummaryEntry && !npsSummaryError)) ? (
                  <div className="nssi-state-box" role="status">
                    <div className="nssi-spinner" aria-hidden="true" />
                    <p className="nssi-state-title">Memuat ringkasan NPS...</p>
                    <p className="nssi-state-sub">Mengambil agregasi 12 bulan hingga {formatYearMonthLong(selectedMonth)}.</p>
                  </div>
                ) : npsSummaryError && !npsSummaryEntry ? (
                  <div className="nssi-state-box is-error" role="alert">
                    <p className="nssi-state-title">Gagal memuat grafik NPS</p>
                    <p className="nssi-state-sub">{npsSummaryError}</p>
                    <button type="button" className="nssi-btn nssi-btn-secondary" onClick={handleRetryCurrent}>
                      <HiOutlineArrowPath size={16} aria-hidden="true" />
                      <span>Coba Lagi</span>
                    </button>
                  </div>
                ) : (
                  <div className="nssi-grafik-stack">
                    {/* Focal KPI + Supporting Metrics */}
                    <div className="nssi-kpi-layout nssi-kpi-layout-nps">
                      <article className="nssi-card nssi-hero-kpi">
                        <div className="nssi-hero-kpi-top">
                          <span className="nssi-kpi-label">NPS Score ({formatYearMonthShort(selectedMonth)})</span>
                          <span className="nssi-target-pill">Target {npsTarget}</span>
                        </div>
                        <div className="nssi-hero-kpi-num">
                          {npsCurrent.nps_score !== null ? npsCurrent.nps_score.toFixed(1) : '-'}
                        </div>
                        <div className="nssi-hero-kpi-meta">
                          {renderDeltaBadge(npsCurrent.nps_score, npsPrev.nps_score, prevMonthYm)}
                          {npsCurrent.nps_score !== null && (
                            <span className="nssi-target-status">
                              {npsCurrent.nps_score >= npsTarget
                                ? `Mencapai target (+${(npsCurrent.nps_score - npsTarget).toFixed(1)})`
                                : `Kurang ${(npsTarget - npsCurrent.nps_score).toFixed(1)} dari target ${npsTarget}`}
                            </span>
                          )}
                        </div>
                      </article>

                      <div className="nssi-support-grid nssi-support-grid-4">
                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Total Responden</span>
                          <div className="nssi-mini-kpi-val">{npsCurrent.total}</div>
                          <span className="nssi-mini-kpi-note">
                            {npsCurrent.total > 0
                              ? `${npsCurrent.scored} responden memiliki skor`
                              : 'Belum ada responden bulan ini'}
                          </span>
                        </article>

                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Promoter (9-10)</span>
                          <div className="nssi-mini-kpi-row">
                            <span className="nssi-mini-kpi-val is-green">{npsCurrent.promoters}</span>
                            <span className="nssi-mini-kpi-pct is-green">
                              {pct(npsCurrent.promoters, npsCurrent.scored)}
                            </span>
                          </div>
                          <span className="nssi-mini-kpi-note">Pelanggan sangat puas</span>
                        </article>

                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Passive (7-8)</span>
                          <div className="nssi-mini-kpi-row">
                            <span className="nssi-mini-kpi-val is-neutral">{npsCurrent.passives}</span>
                            <span className="nssi-mini-kpi-pct is-neutral">
                              {pct(npsCurrent.passives, npsCurrent.scored)}
                            </span>
                          </div>
                          <span className="nssi-mini-kpi-note">Cukup puas, belum loyal</span>
                        </article>

                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Detractor (0-6)</span>
                          <div className="nssi-mini-kpi-row">
                            <span className="nssi-mini-kpi-val is-red">{npsCurrent.detractors}</span>
                            <span className="nssi-mini-kpi-pct is-red">
                              {pct(npsCurrent.detractors, npsCurrent.scored)}
                            </span>
                          </div>
                          <span className="nssi-mini-kpi-note">Perlu tindak lanjut keluhan</span>
                        </article>
                      </div>
                    </div>

                    <NpsStackedChart
                      monthsSeries={npsSeries}
                      selectedMonth={selectedMonth}
                      onSelectMonth={handleSelectMonth}
                      target={npsTarget}
                      onChangeTarget={handleChangeNpsTarget}
                    />
                  </div>
                )}
              </>
            )}

            {activeSubTab === 'data' && (
              <section className="nssi-card nssi-data-card" aria-label="Daftar data NPS">
                <div className="nssi-toolbar">
                  <div className="nssi-toolbar-filters">
                    <div className="nssi-search-wrap">
                      <HiOutlineMagnifyingGlass size={17} className="nssi-search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        className="nssi-search-input"
                        value={npsSearchInput}
                        onChange={(e) => setNpsSearchInput(e.target.value)}
                        placeholder="Cari nama, rangka, kendaraan, atau catatan..."
                        aria-label="Cari data NPS"
                      />
                      {npsSearchInput && (
                        <button
                          type="button"
                          className="nssi-search-clear"
                          onClick={() => setNpsSearchInput('')}
                          aria-label="Hapus pencarian NPS"
                        >
                          <HiOutlineXMark size={16} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="nssi-btn nssi-btn-primary"
                    onClick={() => setUploadModalMode('nps')}
                  >
                    <HiOutlineArrowUpTray size={16} aria-hidden="true" />
                    <span>Upload Data</span>
                  </button>
                </div>

                {(npsListLoading || (!npsListEntry && !npsListError)) ? (
                  <div className="nssi-state-box" role="status">
                    <div className="nssi-spinner" aria-hidden="true" />
                    <p className="nssi-state-title">Memuat data NPS...</p>
                    <p className="nssi-state-sub">Mengambil daftar responden bulan {formatYearMonthLong(selectedMonth)}.</p>
                  </div>
                ) : npsListError && !npsListEntry ? (
                  <div className="nssi-state-box is-error" role="alert">
                    <p className="nssi-state-title">Gagal memuat data NPS</p>
                    <p className="nssi-state-sub">{npsListError}</p>
                    <button type="button" className="nssi-btn nssi-btn-secondary" onClick={handleRetryCurrent}>
                      <HiOutlineArrowPath size={16} aria-hidden="true" />
                      <span>Coba Lagi</span>
                    </button>
                  </div>
                ) : !npsListEntry || npsListEntry.data.length === 0 ? (
                  <div className="nssi-state-box">
                    <p className="nssi-state-title">
                      {npsDebouncedSearch
                        ? 'Tidak ada data NPS yang cocok dengan pencarian'
                        : `Belum ada data NPS pada ${formatYearMonthLong(selectedMonth)}`}
                    </p>
                    <p className="nssi-state-sub">
                      {npsDebouncedSearch
                        ? `Kata kunci "${npsDebouncedSearch}" tidak ditemukan di bulan ini.`
                        : 'Unggah data hasil survei menggunakan tombol Upload Data di kanan atas.'}
                    </p>
                    {npsDebouncedSearch ? (
                      <button
                        type="button"
                        className="nssi-btn nssi-btn-secondary"
                        onClick={() => setNpsSearchInput('')}
                      >
                        Reset Pencarian
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="nssi-btn nssi-btn-primary"
                        onClick={() => setUploadModalMode('nps')}
                      >
                        <HiOutlineArrowUpTray size={16} aria-hidden="true" />
                        <span>Upload Data NPS</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="nssi-table-scroll">
                      <table className="nssi-table">
                        <thead>
                          <tr>
                            <th>Survey Date</th>
                            <th>Nama</th>
                            <th>Rangka</th>
                            <th>Kendaraan</th>
                            <th>Score</th>
                            <th>Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {npsListEntry.data.map((row) => (
                            <tr key={row.id}>
                              <td className="is-nowrap is-mono">{formatSurveyDateId(row.survey_date)}</td>
                              <td className="nssi-cell-strong">{row.nama}</td>
                              <td className="is-mono is-nowrap">{row.rangka}</td>
                              <td>{row.kendaraan || '-'}</td>
                              <td className="is-nowrap">{renderNpsScoreBadge(row.score)}</td>
                              <td className="nssi-cell-note">{row.note || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="nssi-pagination">
                      <span className="nssi-page-info">
                        Menampilkan {(npsListEntry.current_page - 1) * npsListEntry.per_page + 1} -{' '}
                        {Math.min(npsListEntry.current_page * npsListEntry.per_page, npsListEntry.total)} dari{' '}
                        <strong>{npsListEntry.total}</strong> data
                      </span>
                      <div className="nssi-page-controls">
                        <button
                          type="button"
                          className="nssi-page-btn"
                          disabled={npsListEntry.current_page <= 1}
                          onClick={() => setNpsPage((p) => Math.max(1, p - 1))}
                          aria-label="Halaman sebelumnya"
                        >
                          <HiOutlineChevronLeft size={16} aria-hidden="true" />
                        </button>
                        {buildPaginationWindow(npsListEntry.current_page, npsListEntry.last_page).map((item) =>
                          typeof item === 'string' ? (
                            <span key={item} className="nssi-page-ellipsis">
                              ...
                            </span>
                          ) : (
                            <button
                              key={item}
                              type="button"
                              className={`nssi-page-btn ${item === npsListEntry.current_page ? 'is-active' : ''}`}
                              onClick={() => setNpsPage(item)}
                            >
                              {item}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          className="nssi-page-btn"
                          disabled={npsListEntry.current_page >= npsListEntry.last_page}
                          onClick={() => setNpsPage((p) => Math.min(npsListEntry.last_page, p + 1))}
                          aria-label="Halaman berikutnya"
                        >
                          <HiOutlineChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: SSI
            ============================================================ */}
        {activeTab === 'ssi' && (
          <div id="panel-ssi" role="tabpanel" aria-labelledby="tab-ssi" className="nssi-panel-body">
            {activeSubTab === 'grafik' && (
              <>
                {(ssiSummaryLoading || (!ssiSummaryEntry && !ssiSummaryError)) ? (
                  <div className="nssi-state-box" role="status">
                    <div className="nssi-spinner" aria-hidden="true" />
                    <p className="nssi-state-title">Memuat ringkasan SSI...</p>
                    <p className="nssi-state-sub">Mengambil tren 12 bulan dan analisis faktor bulan {formatYearMonthLong(selectedMonth)}.</p>
                  </div>
                ) : ssiSummaryError && !ssiSummaryEntry ? (
                  <div className="nssi-state-box is-error" role="alert">
                    <p className="nssi-state-title">Gagal memuat grafik SSI</p>
                    <p className="nssi-state-sub">{ssiSummaryError}</p>
                    <button type="button" className="nssi-btn nssi-btn-secondary" onClick={handleRetryCurrent}>
                      <HiOutlineArrowPath size={16} aria-hidden="true" />
                      <span>Coba Lagi</span>
                    </button>
                  </div>
                ) : (
                  <div className="nssi-grafik-stack">
                    <div className="nssi-kpi-layout nssi-kpi-layout-ssi">
                      <article className="nssi-card nssi-hero-kpi">
                        <div className="nssi-hero-kpi-top">
                          <span className="nssi-kpi-label">Avg SSI Score ({formatYearMonthShort(selectedMonth)})</span>
                          <span className="nssi-target-pill">Target {ssiTarget}</span>
                        </div>
                        <div className="nssi-hero-kpi-num">
                          {ssiCurrent.avg_ssi !== null ? ssiCurrent.avg_ssi.toFixed(1) : '-'}
                          <span className="nssi-hero-kpi-scale">/ 1000</span>
                        </div>
                        <div className="nssi-hero-kpi-meta">
                          {renderDeltaBadge(ssiCurrent.avg_ssi, ssiPrev.avg_ssi, prevMonthYm)}
                          {ssiCurrent.avg_ssi !== null && (
                            <span className="nssi-target-status">
                              {ssiCurrent.avg_ssi >= ssiTarget
                                ? `Mencapai target (+${(ssiCurrent.avg_ssi - ssiTarget).toFixed(1)})`
                                : `Kurang ${(ssiTarget - ssiCurrent.avg_ssi).toFixed(1)} dari target ${ssiTarget}`}
                            </span>
                          )}
                        </div>
                      </article>

                      <div className="nssi-support-grid nssi-support-grid-2">
                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Total Responden</span>
                          <div className="nssi-mini-kpi-val">{ssiCurrent.total}</div>
                          <span className="nssi-mini-kpi-note">
                            {ssiCurrent.total > 0
                              ? `${ssiCurrent.scored} data memiliki skor SSI`
                              : 'Belum ada responden bulan ini'}
                          </span>
                        </article>

                        <article className="nssi-card nssi-mini-kpi">
                          <span className="nssi-kpi-label">Faktor Terlemah Bulan Ini</span>
                          {ssiSummaryEntry?.weakestFaktor ? (
                            <>
                              <div className="nssi-weakest-name">
                                {ssiSummaryEntry.weakestFaktor.faktor}
                              </div>
                              <div className="nssi-mini-kpi-row">
                                <span className="nssi-badge is-red">
                                  Rata-rata {ssiSummaryEntry.weakestFaktor.avg.toFixed(1)}
                                </span>
                                <span className="nssi-mini-kpi-note">
                                  ({ssiSummaryEntry.weakestFaktor.count} responden)
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="nssi-mini-kpi-val is-neutral">-</div>
                              <span className="nssi-mini-kpi-note">Belum ada data faktor pada bulan ini</span>
                            </>
                          )}
                        </article>
                      </div>
                    </div>

                    <SsiTrendChart
                      monthsSeries={ssiSeries}
                      selectedMonth={selectedMonth}
                      onSelectMonth={handleSelectMonth}
                      target={ssiTarget}
                      onChangeTarget={handleChangeSsiTarget}
                    />
                  </div>
                )}
              </>
            )}

            {activeSubTab === 'data' && (
              <section className="nssi-card nssi-data-card" aria-label="Daftar data SSI">
                <div className="nssi-toolbar">
                  <div className="nssi-toolbar-filters">
                    <div className="nssi-search-wrap">
                      <HiOutlineMagnifyingGlass size={17} className="nssi-search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        className="nssi-search-input"
                        value={ssiSearchInput}
                        onChange={(e) => setSsiSearchInput(e.target.value)}
                        placeholder="Cari nama, rangka, kendaraan, faktor, atau catatan..."
                        aria-label="Cari data SSI"
                      />
                      {ssiSearchInput && (
                        <button
                          type="button"
                          className="nssi-search-clear"
                          onClick={() => setSsiSearchInput('')}
                          aria-label="Hapus pencarian SSI"
                        >
                          <HiOutlineXMark size={16} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="nssi-select-wrap">
                      <label htmlFor="nssi-faktor-filter" className="nssi-sr-only">
                        Filter Faktor SSI
                      </label>
                      <select
                        id="nssi-faktor-filter"
                        className="nssi-select"
                        value={ssiFaktorFilter}
                        onChange={(e) => {
                          setSsiFaktorFilter(e.target.value)
                          setSsiPage(1)
                        }}
                      >
                        <option value="">Semua Faktor</option>
                        {ssiFaktorOptions.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="nssi-btn nssi-btn-primary"
                    onClick={() => setUploadModalMode('ssi')}
                  >
                    <HiOutlineArrowUpTray size={16} aria-hidden="true" />
                    <span>Upload Data</span>
                  </button>
                </div>

                {(ssiListLoading || (!ssiListEntry && !ssiListError)) ? (
                  <div className="nssi-state-box" role="status">
                    <div className="nssi-spinner" aria-hidden="true" />
                    <p className="nssi-state-title">Memuat data SSI...</p>
                    <p className="nssi-state-sub">Mengambil daftar survei SSI bulan {formatYearMonthLong(selectedMonth)}.</p>
                  </div>
                ) : ssiListError && !ssiListEntry ? (
                  <div className="nssi-state-box is-error" role="alert">
                    <p className="nssi-state-title">Gagal memuat data SSI</p>
                    <p className="nssi-state-sub">{ssiListError}</p>
                    <button type="button" className="nssi-btn nssi-btn-secondary" onClick={handleRetryCurrent}>
                      <HiOutlineArrowPath size={16} aria-hidden="true" />
                      <span>Coba Lagi</span>
                    </button>
                  </div>
                ) : !ssiListEntry || ssiListEntry.rows.length === 0 ? (
                  <div className="nssi-state-box">
                    <p className="nssi-state-title">
                      {ssiDebouncedSearch || ssiFaktorFilter
                        ? 'Tidak ada data SSI yang sesuai filter'
                        : `Belum ada data SSI pada ${formatYearMonthLong(selectedMonth)}`}
                    </p>
                    <p className="nssi-state-sub">
                      {ssiDebouncedSearch || ssiFaktorFilter
                        ? 'Ubah kata kunci pencarian atau pilih "Semua Faktor" untuk melihat data lain.'
                        : 'Unggah data hasil survei SSI menggunakan tombol Upload Data di kanan atas.'}
                    </p>
                    {ssiDebouncedSearch || ssiFaktorFilter ? (
                      <button
                        type="button"
                        className="nssi-btn nssi-btn-secondary"
                        onClick={() => {
                          setSsiSearchInput('')
                          setSsiFaktorFilter('')
                        }}
                      >
                        Reset Filter
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="nssi-btn nssi-btn-primary"
                        onClick={() => setUploadModalMode('ssi')}
                      >
                        <HiOutlineArrowUpTray size={16} aria-hidden="true" />
                        <span>Upload Data SSI</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="nssi-table-scroll">
                      <table className="nssi-table nssi-acc-table">
                        <thead>
                          <tr>
                            <th className="nssi-acc-col" aria-label="Detail" />
                            <th>Survey Date</th>
                            <th>Nama</th>
                            <th>Rangka</th>
                            {groupedSsi.faktorColumns.map((faktor) => (
                              <th key={faktor}>{faktor}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {pagedSsiGroups.map((group) => {
                            const isExpanded = expandedSsiRangka.has(`${ssiAccordionScope}|${group.key}`)
                            const colSpanCount = 4 + groupedSsi.faktorColumns.length
                            return (
                              <Fragment key={group.key}>
                                <tr
                                  className={`nssi-acc-summary-row ${isExpanded ? 'is-expanded' : ''}`}
                                  onClick={() => toggleSsiGroup(group.key)}
                                >
                                  <td className="nssi-acc-col">
                                    <button
                                      type="button"
                                      className="nssi-acc-toggle"
                                      aria-expanded={isExpanded}
                                      aria-label={`${isExpanded ? 'Tutup' : 'Buka'} detail rangka ${group.rangka}`}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        toggleSsiGroup(group.key)
                                      }}
                                    >
                                      {isExpanded ? (
                                        <HiOutlineChevronDown size={16} aria-hidden="true" />
                                      ) : (
                                        <HiOutlineChevronRight size={16} aria-hidden="true" />
                                      )}
                                    </button>
                                  </td>
                                  <td className="is-nowrap is-mono">
                                    {formatSurveyDateId(group.survey_date)}
                                  </td>
                                  <td className="nssi-cell-strong">{group.nama}</td>
                                  <td className="is-mono is-nowrap">{group.rangka}</td>
                                  {groupedSsi.faktorColumns.map((faktor) => (
                                    <td key={faktor} className="is-nowrap">
                                      {group.scoresByFaktor.has(faktor) ? (
                                        renderSsiScoreBadge(group.scoresByFaktor.get(faktor), ssiTarget)
                                      ) : (
                                        <span className="nssi-muted-dash">-</span>
                                      )}
                                    </td>
                                  ))}
                                </tr>
                                {isExpanded && (
                                  <tr className="nssi-acc-detail-row">
                                    <td colSpan={colSpanCount} className="nssi-acc-detail-cell">
                                      <div className="nssi-acc-detail-box">
                                        <table className="nssi-table nssi-acc-subtable">
                                          <thead>
                                            <tr>
                                              <th>Kendaraan</th>
                                              <th>Faktor</th>
                                              <th>Score</th>
                                              <th>Note</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {group.rows.map((row, rowIdx) => (
                                              <tr key={row.id}>
                                                {rowIdx === 0 && (
                                                  <td
                                                    rowSpan={group.rows.length}
                                                    className="nssi-acc-kendaraan-cell"
                                                  >
                                                    {group.rows.find((r) => r.kendaraan)?.kendaraan ||
                                                      group.kendaraan ||
                                                      '-'}
                                                  </td>
                                                )}
                                                <td>{row.faktor || '-'}</td>
                                                <td className="is-nowrap">
                                                  {renderSsiScoreBadge(row.score, ssiTarget)}
                                                </td>
                                                <td className="nssi-cell-note">{row.note || '-'}</td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="nssi-pagination">
                      <span className="nssi-page-info">
                        Menampilkan {(safeSsiPage - 1) * PER_PAGE + 1} -{' '}
                        {Math.min(safeSsiPage * PER_PAGE, totalSsiGroups)} dari{' '}
                        <strong>{totalSsiGroups}</strong> rangka ({ssiListEntry.totalRows} data)
                      </span>
                      <div className="nssi-page-controls">
                        <button
                          type="button"
                          className="nssi-page-btn"
                          disabled={safeSsiPage <= 1}
                          onClick={() => setSsiPage((p) => Math.max(1, p - 1))}
                          aria-label="Halaman sebelumnya"
                        >
                          <HiOutlineChevronLeft size={16} aria-hidden="true" />
                        </button>
                        {buildPaginationWindow(safeSsiPage, ssiLastPage).map((item) =>
                          typeof item === 'string' ? (
                            <span key={item} className="nssi-page-ellipsis">
                              ...
                            </span>
                          ) : (
                            <button
                              key={item}
                              type="button"
                              className={`nssi-page-btn ${item === safeSsiPage ? 'is-active' : ''}`}
                              onClick={() => setSsiPage(item)}
                            >
                              {item}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          className="nssi-page-btn"
                          disabled={safeSsiPage >= ssiLastPage}
                          onClick={() => setSsiPage((p) => Math.min(ssiLastPage, p + 1))}
                          aria-label="Halaman berikutnya"
                        >
                          <HiOutlineChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Shared Upload Modal */}
      {uploadModalMode !== null && (
        <NpsSsiUploadModal
          key={uploadModalMode}
          isOpen
          mode={uploadModalMode}
          onClose={() => setUploadModalMode(null)}
          onSubmitRows={handleUploadSubmit}
        />
      )}
    </div>
  )
}
