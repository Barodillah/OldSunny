import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  HiOutlineCalculator,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlineCalendarDays,
  HiOutlineArrowPath,
  HiOutlineExclamationTriangle
} from 'react-icons/hi2'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import {
  NPS_TARGET,
  NPS_TARGET_STORAGE_KEY,
  MONTH_SHORT_ID,
  loadStoredTarget,
  getCurrentYearMonth,
  shiftYearMonth,
  formatYearMonthLong
} from '../utils/npsSsiHelper.js'
import NpsMonthlyCalculator from '../components/npsCalculator/NpsMonthlyCalculator.jsx'
import NpsYearlyCalculator from '../components/npsCalculator/NpsYearlyCalculator.jsx'
import './PortalNpsCalculator.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api').replace(/\/+$/, '')
const FISCAL_START_STORAGE_KEY = 'calc_nps_yearly_fiscal_start'

function computeDefaultFiscalStartYear(fiscalStartMonth) {
  const now = new Date()
  const calYear = now.getFullYear()
  const calMonth = now.getMonth()
  return calMonth < fiscalStartMonth ? calYear - 1 : calYear
}

export default function PortalNpsCalculator() {
  const { user } = usePortalAuth()
  const currentMonth = useMemo(() => getCurrentYearMonth(), [])

  const [activeTab, setActiveTab] = useState('monthly') // 'monthly' | 'yearly'
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(() => Number(currentMonth.split('-')[0]))
  const monthPickerRef = useRef(null)

  const [fiscalStartMonth, setFiscalStartMonth] = useState(() => {
    try {
      const stored = localStorage.getItem(FISCAL_START_STORAGE_KEY)
      if (stored !== null && stored !== '') {
        const parsed = Number(stored)
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 11) return parsed
      }
    } catch {
      // ignore storage error
    }
    return 3 // April default
  })

  const defaultFiscalYear = useMemo(
    () => computeDefaultFiscalStartYear(fiscalStartMonth),
    [fiscalStartMonth]
  )
  const [fiscalStartYear, setFiscalStartYear] = useState(defaultFiscalYear)

  // Real NPS summary state from /portal/nps/summary
  const [monthsList, setMonthsList] = useState([])
  const [overallSummary, setOverallSummary] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [fetchError, setFetchError] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)

  const defaultTargetNps = useMemo(
    () => loadStoredTarget(NPS_TARGET_STORAGE_KEY, NPS_TARGET, 0, 100),
    []
  )

  const handleChangeFiscalStartMonth = useCallback((nextMonthIdx) => {
    setFiscalStartMonth(nextMonthIdx)
    setFiscalStartYear(computeDefaultFiscalStartYear(nextMonthIdx))
    try {
      localStorage.setItem(FISCAL_START_STORAGE_KEY, String(nextMonthIdx))
    } catch {
      // ignore storage error
    }
  }, [])

  const triggerReload = useCallback(() => {
    setIsLoading(true)
    setFetchError('')
    setReloadNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    const fetchNpsSummary = async () => {
      try {
        const headers = { Accept: 'application/json' }
        if (user?.role) headers['X-User-Role'] = user.role
        if (user?.id) headers['X-User-Id'] = String(user.id)

        const res = await fetch(`${API_BASE_URL}/portal/nps/summary`, { headers })
        const json = await res.json().catch(() => ({}))
        if (cancelled) return

        if (!res.ok || json.success === false) {
          throw new Error(json.message || `Gagal memuat data NPS (HTTP ${res.status})`)
        }

        setMonthsList(Array.isArray(json.months) ? json.months : [])
        setOverallSummary(json.overall || null)
      } catch (err) {
        if (!cancelled) {
          setFetchError(err.message || 'Gagal memuat data real NPS dari server.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    fetchNpsSummary()
    return () => {
      cancelled = true
    }
  }, [user, reloadNonce])

  // Close month picker on outside click or Escape
  useEffect(() => {
    if (!isMonthPickerOpen) return undefined
    const handlePointerDown = (e) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target)) {
        setIsMonthPickerOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMonthPickerOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMonthPickerOpen])

  const monthsMap = useMemo(() => {
    const map = {}
    for (const item of monthsList) {
      if (item?.month) map[item.month] = item
    }
    return map
  }, [monthsList])

  const latestAvailableMonth = useMemo(() => {
    const valid = monthsList.filter((m) => Number(m.scored || m.total || 0) > 0)
    if (valid.length === 0) return null
    return valid[valid.length - 1]
  }, [monthsList])

  const fyRangeLabel = useMemo(() => {
    const startDt = new Date(fiscalStartYear, fiscalStartMonth, 1)
    const endDt = new Date(fiscalStartYear, fiscalStartMonth + 11, 1)
    const startTxt = `${MONTH_SHORT_ID[startDt.getMonth()]} ${String(startDt.getFullYear()).slice(-2)}`
    const endTxt = `${MONTH_SHORT_ID[endDt.getMonth()]} ${String(endDt.getFullYear()).slice(-2)}`
    const fyTitle =
      fiscalStartMonth === 0 ? `Tahun ${fiscalStartYear}` : `FY ${fiscalStartYear}`
    return `${fyTitle} (${startTxt} – ${endTxt})`
  }, [fiscalStartYear, fiscalStartMonth])

  return (
    <div className="npscalc-page">
      {/* Header Bar */}
      <header className="npscalc-header">
        <div className="npscalc-header-left">
          <div className="npscalc-header-icon">
            <HiOutlineCalculator size={22} aria-hidden="true" />
          </div>
          <div className="npscalc-header-text">
            <h2 className="npscalc-title">NPS Calculator</h2>
            <p className="npscalc-subtitle">
              Simulasi pencapaian target NPS Bulanan dan Tahunan (FY) berdasarkan data real survei
              NPS.
            </p>
          </div>
        </div>

        <div className="npscalc-header-right">
          {overallSummary && (
            <div className="npscalc-sync-badge" title="Total data NPS dari database">
              <span className={`npscalc-sync-dot ${isLoading ? 'is-loading' : 'is-ready'}`} />
              <span>
                {overallSummary.scored || 0} survei NPS real
                {overallSummary.nps_score !== null && overallSummary.nps_score !== undefined
                  ? ` · Overall ${overallSummary.nps_score}%`
                  : ''}
              </span>
            </div>
          )}

          <button
            type="button"
            className="npscalc-btn npscalc-btn-secondary npscalc-btn-compact"
            onClick={triggerReload}
            disabled={isLoading}
          >
            <HiOutlineArrowPath
              size={16}
              className={isLoading ? 'npscalc-spin' : ''}
              aria-hidden="true"
            />
            <span>{isLoading ? 'Memuat...' : 'Muat Ulang Data'}</span>
          </button>
        </div>
      </header>

      {/* Error State Banner */}
      {fetchError && (
        <div className="npscalc-error-banner" role="alert">
          <div className="npscalc-error-msg">
            <HiOutlineExclamationTriangle size={18} aria-hidden="true" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            className="npscalc-btn npscalc-btn-secondary npscalc-btn-sm"
            onClick={triggerReload}
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Navigation Tabs & Contextual Period Controls */}
      <div className="npscalc-tabs-bar">
        <div className="npscalc-primary-tabs" role="tablist" aria-label="Mode kalkulator NPS">
          <button
            type="button"
            role="tab"
            id="tab-npscalc-monthly"
            aria-selected={activeTab === 'monthly'}
            className={`npscalc-primary-tab ${activeTab === 'monthly' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('monthly')}
          >
            Bulanan
          </button>
          <button
            type="button"
            role="tab"
            id="tab-npscalc-yearly"
            aria-selected={activeTab === 'yearly'}
            className={`npscalc-primary-tab ${activeTab === 'yearly' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('yearly')}
          >
            Tahunan (FY)
          </button>
        </div>

        {/* Period Navigation */}
        <div className="npscalc-period-controls">
          {activeTab === 'monthly' ? (
            <>
              <div className="npscalc-month-bar" ref={monthPickerRef}>
                <button
                  type="button"
                  className="npscalc-month-arrow"
                  onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, -1))}
                  aria-label="Bulan sebelumnya"
                >
                  <HiOutlineChevronLeft size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="npscalc-month-display"
                  onClick={() => {
                    setPickerYear(Number(selectedMonth.split('-')[0]))
                    setIsMonthPickerOpen((prev) => !prev)
                  }}
                  aria-expanded={isMonthPickerOpen}
                >
                  <HiOutlineCalendarDays size={16} className="npscalc-month-icon" aria-hidden="true" />
                  <span>{formatYearMonthLong(selectedMonth)}</span>
                  <HiOutlineChevronDown size={14} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="npscalc-month-arrow"
                  onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, 1))}
                  aria-label="Bulan berikutnya"
                >
                  <HiOutlineChevronRight size={16} aria-hidden="true" />
                </button>

                {isMonthPickerOpen && (
                  <div className="npscalc-month-popover" role="dialog" aria-label="Pilih bulan dan tahun">
                    <div className="npscalc-month-year-bar">
                      <button
                        type="button"
                        className="npscalc-month-arrow"
                        onClick={() => setPickerYear((y) => y - 1)}
                        aria-label="Tahun sebelumnya"
                      >
                        <HiOutlineChevronLeft size={15} aria-hidden="true" />
                      </button>
                      <span className="npscalc-month-year-label">{pickerYear}</span>
                      <button
                        type="button"
                        className="npscalc-month-arrow"
                        onClick={() => setPickerYear((y) => y + 1)}
                        aria-label="Tahun berikutnya"
                      >
                        <HiOutlineChevronRight size={15} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="npscalc-month-grid">
                      {MONTH_SHORT_ID.map((mName, idx) => {
                        const monthVal = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`
                        const isSelected = selectedMonth === monthVal
                        const hasData = Number(monthsMap[monthVal]?.scored || 0) > 0
                        return (
                          <button
                            key={mName}
                            type="button"
                            onClick={() => {
                              setSelectedMonth(monthVal)
                              setIsMonthPickerOpen(false)
                            }}
                            className={`npscalc-month-cell ${isSelected ? 'is-selected' : ''} ${hasData ? 'has-data' : ''}`}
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
                  className="npscalc-btn npscalc-btn-secondary npscalc-btn-compact"
                  onClick={() => {
                    setIsMonthPickerOpen(false)
                    setSelectedMonth(currentMonth)
                  }}
                >
                  Bulan Ini
                </button>
              )}
            </>
          ) : (
            <>
              <div className="npscalc-month-bar">
                <button
                  type="button"
                  className="npscalc-month-arrow"
                  onClick={() => setFiscalStartYear((y) => y - 1)}
                  aria-label="Tahun fiskal sebelumnya"
                >
                  <HiOutlineChevronLeft size={16} aria-hidden="true" />
                </button>

                <div className="npscalc-fy-display">
                  <HiOutlineCalendarDays size={16} className="npscalc-month-icon" aria-hidden="true" />
                  <span>{fyRangeLabel}</span>
                </div>

                <button
                  type="button"
                  className="npscalc-month-arrow"
                  onClick={() => setFiscalStartYear((y) => y + 1)}
                  aria-label="Tahun fiskal berikutnya"
                >
                  <HiOutlineChevronRight size={16} aria-hidden="true" />
                </button>
              </div>

              {fiscalStartYear !== defaultFiscalYear && (
                <button
                  type="button"
                  className="npscalc-btn npscalc-btn-secondary npscalc-btn-compact"
                  onClick={() => setFiscalStartYear(defaultFiscalYear)}
                >
                  FY Ini
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Active Calculator View */}
      {activeTab === 'monthly' ? (
        <NpsMonthlyCalculator
          selectedMonth={selectedMonth}
          realMonthData={monthsMap[selectedMonth] || null}
          latestAvailableMonth={latestAvailableMonth}
          onSelectMonth={setSelectedMonth}
          defaultTargetNps={defaultTargetNps}
          isLoading={isLoading}
        />
      ) : (
        <NpsYearlyCalculator
          fiscalStartYear={fiscalStartYear}
          fiscalStartMonth={fiscalStartMonth}
          onChangeFiscalStartMonth={handleChangeFiscalStartMonth}
          monthsMap={monthsMap}
          defaultTargetNps={defaultTargetNps}
        />
      )}
    </div>
  )
}
