import { useState, useEffect, useRef, useMemo } from 'react'
import {
  HiOutlineArrowTrendingUp,
  HiOutlineCalendarDays,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineCheck,
  HiOutlineUserGroup,
  HiOutlineUserPlus,
  HiOutlineUserMinus,
  HiOutlineUsers,
  HiOutlinePencilSquare,
  HiOutlineArrowPath
} from 'react-icons/hi2'
import { MONTH_NAMES_ID, MONTH_SHORT_ID } from '../../utils/npsSsiHelper.js'

const YEARLY_WORKING_DAYS_KEY = 'calc_nps_yearly_working_days'
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function parseNonNegativeInt(rawValue) {
  const cleaned = String(rawValue || '').replace(/\D/g, '')
  if (!cleaned) return 0
  const parsed = parseInt(cleaned, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

function buildFiscalMonths(fiscalStartYear, fiscalStartMonth, monthsMap) {
  return Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(fiscalStartYear, fiscalStartMonth + i, 1)
    const y = dt.getFullYear()
    const m = dt.getMonth()
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`
    const real = monthsMap[ym]
    return {
      ym,
      calYear: y,
      calMonthIdx: m,
      label: `${MONTH_SHORT_ID[m]} ${String(y).slice(-2)}`,
      promoters: Number(real?.promoters || 0),
      passives: Number(real?.passives || 0),
      detractors: Number(real?.detractors || 0)
    }
  })
}

function toYearlyChartCoordPct(val) {
  // Maps -100..100 onto 100%..0%
  const clamped = Math.max(-100, Math.min(100, val))
  return 100 - ((clamped + 100) / 200) * 100
}

export default function NpsYearlyCalculator({
  fiscalStartYear,
  fiscalStartMonth,
  onChangeFiscalStartMonth,
  monthsMap,
  defaultTargetNps = 84
}) {
  const realBaseline = useMemo(
    () => buildFiscalMonths(fiscalStartYear, fiscalStartMonth, monthsMap),
    [fiscalStartYear, fiscalStartMonth, monthsMap]
  )
  const baselineKey = useMemo(
    () => realBaseline.map((r) => `${r.ym}:${r.promoters},${r.passives},${r.detractors}`).join('|'),
    [realBaseline]
  )

  const [todayRaw] = useState(() => new Date())
  const [targetNps, setTargetNps] = useState(defaultTargetNps)
  const [draftMonthly, setDraftMonthly] = useState(null)
  const monthlyData =
    draftMonthly && draftMonthly.key === baselineKey ? draftMonthly.data : realBaseline

  const [showRealisticTarget, setShowRealisticTarget] = useState(true)
  const [showMonthlyTable, setShowMonthlyTable] = useState(false)

  const [workingDays, setWorkingDays] = useState(() => {
    try {
      const stored = localStorage.getItem(YEARLY_WORKING_DAYS_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && typeof parsed === 'object') return parsed
      }
    } catch {
      // ignore invalid JSON
    }
    return { 0: false, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true }
  })

  const [isDaysDropdownOpen, setIsDaysDropdownOpen] = useState(false)
  const [isFiscalDropdownOpen, setIsFiscalDropdownOpen] = useState(false)
  const [hoverIndex, setHoverIndex] = useState(null)

  const dropdownRef = useRef(null)
  const fiscalDropdownRef = useRef(null)

  // Persist workingDays preference
  useEffect(() => {
    try {
      localStorage.setItem(YEARLY_WORKING_DAYS_KEY, JSON.stringify(workingDays))
    } catch {
      // ignore storage errors
    }
  }, [workingDays])

  // Handle outside click & Escape for popovers
  useEffect(() => {
    if (!isDaysDropdownOpen && !isFiscalDropdownOpen) return undefined
    const handlePointerDown = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDaysDropdownOpen(false)
      }
      if (fiscalDropdownRef.current && !fiscalDropdownRef.current.contains(e.target)) {
        setIsFiscalDropdownOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsDaysDropdownOpen(false)
        setIsFiscalDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDaysDropdownOpen, isFiscalDropdownOpen])

  const toggleWorkingDay = (dayIndex) => {
    setWorkingDays((prev) => ({ ...prev, [dayIndex]: !prev[dayIndex] }))
  }

  const handleResetToReal = () => {
    setTargetNps(defaultTargetNps)
    setDraftMonthly(null)
  }

  const isSimulated =
    targetNps !== defaultTargetNps ||
    monthlyData.some((row, idx) => {
      const base = realBaseline[idx]
      return (
        row.promoters !== base.promoters ||
        row.passives !== base.passives ||
        row.detractors !== base.detractors
      )
    })

  // Fiscal dates & elapsed/remaining working days
  const todayDate = new Date(todayRaw.getFullYear(), todayRaw.getMonth(), todayRaw.getDate())
  const fiscalStartDate = new Date(fiscalStartYear, fiscalStartMonth, 1)
  const fiscalEndDate = new Date(fiscalStartYear + 1, fiscalStartMonth, 0)

  const countWorkingDays = (startDate, endDate) => {
    if (startDate > endDate) return 0
    let count = 0
    const d = new Date(startDate)
    d.setHours(0, 0, 0, 0)
    const end = new Date(endDate)
    end.setHours(0, 0, 0, 0)
    while (d <= end) {
      if (workingDays[d.getDay()]) count += 1
      d.setDate(d.getDate() + 1)
    }
    return count
  }

  let currentFiscalMonth = 0 // 0..12
  let elapsedDays = 0
  let remainingDays = 0

  if (todayDate > fiscalEndDate) {
    currentFiscalMonth = 12
    elapsedDays = countWorkingDays(fiscalStartDate, fiscalEndDate)
    remainingDays = 0
  } else if (todayDate < fiscalStartDate) {
    currentFiscalMonth = 0
    elapsedDays = 0
    remainingDays = countWorkingDays(fiscalStartDate, fiscalEndDate)
  } else {
    currentFiscalMonth =
      (todayDate.getFullYear() - fiscalStartYear) * 12 +
      (todayDate.getMonth() - fiscalStartMonth) +
      1
    elapsedDays = countWorkingDays(fiscalStartDate, todayDate)
    const tomorrow = new Date(todayDate)
    tomorrow.setDate(tomorrow.getDate() + 1)
    remainingDays = Math.max(0, countWorkingDays(tomorrow, fiscalEndDate))
  }

  const remainingMonths = Math.max(0, 12 - currentFiscalMonth)
  const ytdCount = currentFiscalMonth > 0 ? currentFiscalMonth : 12

  // YTD Aggregation (sum over active YTD fiscal months, or all 12 if future FY)
  const ytdSlice = currentFiscalMonth > 0 ? monthlyData.slice(0, currentFiscalMonth) : monthlyData
  const promotersYTD = ytdSlice.reduce((sum, m) => sum + m.promoters, 0)
  const passivesYTD = ytdSlice.reduce((sum, m) => sum + m.passives, 0)
  const detractorsYTD = ytdSlice.reduce((sum, m) => sum + m.detractors, 0)

  const handleYtdChange = (field, rawVal) => {
    const newVal = parseNonNegativeInt(rawVal)
    const span = currentFiscalMonth > 0 ? currentFiscalMonth : 1
    const base = Math.floor(newVal / span)
    const remainder = newVal % span

    setDraftMonthly((prev) => {
      const source = prev && prev.key === baselineKey ? prev.data : realBaseline
      const next = source.map((m, i) => {
        if (i < span) {
          return { ...m, [field]: base + (i < remainder ? 1 : 0) }
        }
        return m
      })
      return { key: baselineKey, data: next }
    })
  }

  const handleMonthlyDataChange = (monthIdx, field, rawVal) => {
    const newVal = parseNonNegativeInt(rawVal)
    setDraftMonthly((prev) => {
      const source = prev && prev.key === baselineKey ? prev.data : realBaseline
      const next = [...source]
      next[monthIdx] = { ...next[monthIdx], [field]: newVal }
      return { key: baselineKey, data: next }
    })
  }

  // Basic YTD metrics
  const totalSurveysYTD = promotersYTD + passivesYTD + detractorsYTD
  const exactNpsYTD =
    totalSurveysYTD > 0 ? ((promotersYTD - detractorsYTD) / totalSurveysYTD) * 100 : 0
  const currentNpsYTD = totalSurveysYTD > 0 ? Math.round(exactNpsYTD) : 0

  const npsStatusClass =
    totalSurveysYTD === 0 ? 'is-muted' : currentNpsYTD >= targetNps ? 'is-good' : 'is-warn'

  // Required Pure Promoters
  let requiredPurePromoters = 0
  let isImpossible = false

  if (totalSurveysYTD > 0 && currentNpsYTD < targetNps) {
    if (targetNps === 100 && (passivesYTD > 0 || detractorsYTD > 0)) {
      isImpossible = true
    } else if (targetNps < 100) {
      requiredPurePromoters = Math.max(
        0,
        Math.ceil(
          (targetNps * totalSurveysYTD - 100 * (promotersYTD - detractorsYTD)) / (100 - targetNps)
        )
      )
    }
  }

  const avgSurveysPerDay = elapsedDays > 0 ? (totalSurveysYTD / elapsedDays).toFixed(1) : '0.0'
  const estimatedRemainingSurveys = Math.round(Number(avgSurveysPerDay) * remainingDays)
  const estimatedTotalSurveys = totalSurveysYTD + estimatedRemainingSurveys

  const promoterRate = totalSurveysYTD > 0 ? promotersYTD / totalSurveysYTD : 0
  const passiveRate = totalSurveysYTD > 0 ? passivesYTD / totalSurveysYTD : 0
  const detractorRate = totalSurveysYTD > 0 ? detractorsYTD / totalSurveysYTD : 0

  const requiredPerMonth = remainingMonths > 0 ? Math.ceil(requiredPurePromoters / remainingMonths) : 0
  const requiredPerDay = remainingDays > 0 ? Math.ceil(requiredPurePromoters / remainingDays) : 0

  // Min promoters from remaining surveys
  let minPromotersFromRemaining = 0
  let projectionImpossible = false

  if (estimatedRemainingSurveys > 0) {
    minPromotersFromRemaining = Math.ceil(
      (targetNps * estimatedTotalSurveys - 100 * (promotersYTD - detractorsYTD)) / 100
    )
    if (minPromotersFromRemaining > estimatedRemainingSurveys) {
      projectionImpossible = true
    }
    if (minPromotersFromRemaining < 0) minPromotersFromRemaining = 0
  } else if (remainingDays === 0 && totalSurveysYTD > 0 && currentNpsYTD < targetNps) {
    projectionImpossible = true
  }

  const isCurrentFiscalYear = todayDate >= fiscalStartDate && todayDate <= fiscalEndDate
  const nowMonthIndex = isCurrentFiscalYear ? currentFiscalMonth - 1 : -1

  const getMonthWorkingDayBreakdown = (year, monthIdx, isNowMonth, isStrictPastMonth) => {
    let totalWDays = 0
    let remWDays = 0
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()
    const cutoffDay = todayDate.getDate()
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, monthIdx, d)
      if (workingDays[dateObj.getDay()]) {
        totalWDays += 1
        if (isNowMonth && d > cutoffDay) {
          remWDays += 1
        }
      }
    }
    if (!isNowMonth) {
      remWDays = isStrictPastMonth ? 0 : totalWDays
    }
    return {
      totalWDays,
      remWDays,
      elapsedWDays: totalWDays - remWDays
    }
  }

  const requiredMonthlyNps =
    estimatedRemainingSurveys > 0
      ? Math.min(100, (minPromotersFromRemaining / estimatedRemainingSurveys) * 100)
      : targetNps

  const xAxisLabels = monthlyData.map((m) => m.label)

  const chartPoints = monthlyData.map((data, i) => {
    const isNow = i === nowMonthIndex
    const isStrictPast = nowMonthIndex >= 0 ? i < nowMonthIndex : currentFiscalMonth === 12
    const isEst = nowMonthIndex >= 0 ? i > nowMonthIndex : currentFiscalMonth === 0
    const isPast = isStrictPast || isNow

    const actProm = data.promoters
    const actPas = data.passives
    const actDet = data.detractors
    const monthTotal = actProm + actPas + actDet
    const monthNps = monthTotal > 0 ? ((actProm - actDet) / monthTotal) * 100 : 0

    const { totalWDays, remWDays, elapsedWDays } = getMonthWorkingDayBreakdown(
      data.calYear,
      data.calMonthIdx,
      isNow,
      isStrictPast
    )

    const cumSlice = monthlyData.slice(0, i + 1)
    const cumProm = cumSlice.reduce((s, m) => s + m.promoters, 0)
    const cumDet = cumSlice.reduce((s, m) => s + m.detractors, 0)
    const cumTotal = cumSlice.reduce((s, m) => s + m.promoters + m.passives + m.detractors, 0)
    const ytdNps = cumTotal > 0 ? ((cumProm - cumDet) / cumTotal) * 100 : 0

    let projNps = 0
    let reqNps = 0
    let projYtdNps = ytdNps
    let reqYtdNps = ytdNps

    // Precomputed combined / estimated tooltip values
    let estRemTotal = 0
    let combProjTotal = monthTotal
    let combProjProm = actProm
    let combProjPas = actPas
    let combProjDet = actDet
    let reqRemProm = 0
    let combReqProm = actProm

    let estTotal = 0
    let estProm = 0
    let estPas = 0
    let estDet = 0
    let reqProm = 0

    if (isNow) {
      estRemTotal = Math.round(Number(avgSurveysPerDay) * remWDays)
      const estRemProm = Math.round(estRemTotal * promoterRate)
      const estRemPas = Math.round(estRemTotal * passiveRate)
      const estRemDet = Math.round(estRemTotal * detractorRate)

      combProjProm = actProm + estRemProm
      combProjPas = actPas + estRemPas
      combProjDet = actDet + estRemDet
      combProjTotal = combProjProm + combProjPas + combProjDet

      projNps =
        combProjTotal > 0 ? ((combProjProm - combProjDet) / combProjTotal) * 100 : currentNpsYTD

      reqRemProm = Math.max(0, Math.ceil(estRemTotal * (requiredMonthlyNps / 100)))
      const combReqTotal = monthTotal + estRemTotal
      combReqProm = actProm + reqRemProm
      reqNps =
        combReqTotal > 0
          ? Math.min(100, ((combReqProm - actDet) / combReqTotal) * 100)
          : requiredMonthlyNps
    } else if (isEst) {
      projNps = currentNpsYTD
      reqNps = requiredMonthlyNps
      projYtdNps = currentNpsYTD
      const monthsLeft = Math.max(1, 12 - currentFiscalMonth)
      const steps = i - currentFiscalMonth + 1
      reqYtdNps = currentNpsYTD + ((targetNps - currentNpsYTD) / monthsLeft) * steps

      estTotal = Math.round(Number(avgSurveysPerDay) * totalWDays)
      estProm = Math.round(estTotal * promoterRate)
      estPas = Math.round(estTotal * passiveRate)
      estDet = Math.round(estTotal * detractorRate)
      reqProm = Math.max(0, Math.ceil(estTotal * (reqNps / 100)))
    }

    return {
      monthIndex: i,
      isNow,
      isStrictPast,
      isEst,
      isPast,
      actProm,
      actPas,
      actDet,
      monthTotal,
      monthNps,
      ytdNps,
      projNps,
      reqNps,
      projYtdNps,
      reqYtdNps,
      wDays: totalWDays,
      elapsedWDays,
      remWDays,
      estRemTotal,
      combProjTotal,
      combProjProm,
      combProjPas,
      combProjDet,
      reqRemProm,
      combReqProm,
      estTotal,
      estProm,
      estPas,
      estDet,
      reqProm
    }
  })

  const fyLabel =
    fiscalStartMonth === 0
      ? `${fiscalStartYear}`
      : `${fiscalStartYear}/${String(fiscalStartYear + 1).slice(-2)}`

  const svgW = 1000
  const svgH = 220
  const toSvgY = (val) => (toYearlyChartCoordPct(val) / 100) * svgH

  return (
    <div className="npscalc-stack">
      {/* Main Yearly Calculator Card */}
      <section className="npscalc-card" aria-label="Kalkulator Target NPS Tahunan">
        <div className="npscalc-hero-row">
          <div className="npscalc-hero-main">
            <div className="npscalc-hero-top">
              <div>
                <div className="npscalc-kicker-row">
                  <span className="npscalc-kicker">
                    <HiOutlineArrowTrendingUp size={15} aria-hidden="true" />
                    <span>Aktual NPS YTD / Target Tahunan (FY {fyLabel})</span>
                  </span>
                  {isSimulated ? (
                    <span className="npscalc-mode-pill is-sim">Mode Simulasi</span>
                  ) : (
                    <span className="npscalc-mode-pill is-real">Data Real Database</span>
                  )}
                </div>

                <div className="npscalc-score-pair">
                  <div className="npscalc-score-actual-wrap">
                    <span className={`npscalc-score-actual ${npsStatusClass}`}>{currentNpsYTD}</span>
                    <span className="npscalc-score-unit">%</span>
                  </div>
                  <span className="npscalc-score-slash">/</span>
                  <div className="npscalc-score-target-wrap">
                    <div className="npscalc-score-target-input-row">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={targetNps}
                        onChange={(e) => setTargetNps(Math.min(100, parseNonNegativeInt(e.target.value)))}
                        className="npscalc-target-input"
                        title="Edit Target NPS Tahunan (%)"
                        aria-label="Target NPS Tahunan dalam persen"
                      />
                      <span className="npscalc-target-unit">%</span>
                    </div>
                    <span className="npscalc-target-caption">Target Tahunan</span>
                  </div>
                </div>

                {totalSurveysYTD > 0 && (
                  <p className="npscalc-exact-caption">
                    Skor YTD presisi: <strong>{exactNpsYTD.toFixed(2)}%</strong> · Total{' '}
                    <strong>{totalSurveysYTD}</strong> responden ({ytdCount} bln FY)
                  </p>
                )}
              </div>

              <div className="npscalc-controls-col">
                <div className="npscalc-days-pill">
                  Sisa {remainingMonths} Bulan ({remainingDays} Hr)
                </div>

                <div className="npscalc-inline-controls">
                  {isSimulated && (
                    <button
                      type="button"
                      className="npscalc-link-btn is-reset"
                      onClick={handleResetToReal}
                    >
                      <HiOutlineArrowPath size={13} aria-hidden="true" />
                      <span>Reset ke Data Real</span>
                    </button>
                  )}

                  {/* Working Days Dropdown */}
                  <div className="npscalc-popover-wrap" ref={dropdownRef}>
                    <button
                      type="button"
                      className="npscalc-link-btn"
                      onClick={() => {
                        setIsFiscalDropdownOpen(false)
                        setIsDaysDropdownOpen((prev) => !prev)
                      }}
                      aria-expanded={isDaysDropdownOpen}
                    >
                      <span>Hari Aktif</span>
                      <HiOutlineChevronDown size={13} aria-hidden="true" />
                    </button>

                    {isDaysDropdownOpen && (
                      <div className="npscalc-popover" role="dialog" aria-label="Pilih hari kerja aktif">
                        <span className="npscalc-popover-title">Pilih Hari Kerja</span>
                        <div className="npscalc-checklist">
                          {DAY_NAMES.map((dayName, idx) => {
                            const checked = Boolean(workingDays[idx])
                            return (
                              <label key={dayName} className="npscalc-check-item">
                                <input
                                  type="checkbox"
                                  className="npscalc-sr-only"
                                  checked={checked}
                                  onChange={() => toggleWorkingDay(idx)}
                                />
                                <span className={`npscalc-checkbox-box ${checked ? 'is-checked' : ''}`}>
                                  {checked && <HiOutlineCheck size={12} aria-hidden="true" />}
                                </span>
                                <span className={`npscalc-check-label ${checked ? 'is-active' : ''}`}>
                                  {dayName}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <span className="npscalc-ctrl-sep" aria-hidden="true" />

                  {/* Fiscal Start Month Dropdown */}
                  <div className="npscalc-popover-wrap" ref={fiscalDropdownRef}>
                    <button
                      type="button"
                      className="npscalc-link-btn"
                      onClick={() => {
                        setIsDaysDropdownOpen(false)
                        setIsFiscalDropdownOpen((prev) => !prev)
                      }}
                      aria-expanded={isFiscalDropdownOpen}
                    >
                      <span>Mulai: {MONTH_SHORT_ID[fiscalStartMonth]}</span>
                      <HiOutlineChevronDown size={13} aria-hidden="true" />
                    </button>

                    {isFiscalDropdownOpen && (
                      <div className="npscalc-popover is-scrollable" role="dialog" aria-label="Pilih bulan awal fiscal">
                        <span className="npscalc-popover-title">Bulan Awal Fiscal</span>
                        <div className="npscalc-month-opt-list">
                          {MONTH_NAMES_ID.map((mName, idx) => (
                            <button
                              key={mName}
                              type="button"
                              onClick={() => {
                                onChangeFiscalStartMonth(idx)
                                setIsFiscalDropdownOpen(false)
                              }}
                              className={`npscalc-month-opt-btn ${fiscalStartMonth === idx ? 'is-selected' : ''}`}
                            >
                              {mName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Editable YTD Input Cards */}
            <div className="npscalc-inputs-grid">
              <div className="npscalc-input-box is-promoter">
                <label htmlFor="yearly-promoters" className="npscalc-input-label">
                  <HiOutlineUserGroup size={13} aria-hidden="true" />
                  <span>Promoters YTD</span>
                </label>
                <input
                  id="yearly-promoters"
                  type="text"
                  inputMode="numeric"
                  value={promotersYTD}
                  onChange={(e) => handleYtdChange('promoters', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">
                  {(promoterRate * 100).toFixed(1)}% dari YTD
                </span>
              </div>

              <div className="npscalc-input-box is-passive">
                <label htmlFor="yearly-passives" className="npscalc-input-label">
                  <HiOutlineUserMinus size={13} aria-hidden="true" />
                  <span>Passives YTD</span>
                </label>
                <input
                  id="yearly-passives"
                  type="text"
                  inputMode="numeric"
                  value={passivesYTD}
                  onChange={(e) => handleYtdChange('passives', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">
                  {(passiveRate * 100).toFixed(1)}% dari YTD
                </span>
              </div>

              <div className="npscalc-input-box is-detractor">
                <label htmlFor="yearly-detractors" className="npscalc-input-label">
                  <HiOutlineUsers size={13} aria-hidden="true" />
                  <span>Detractors YTD</span>
                </label>
                <input
                  id="yearly-detractors"
                  type="text"
                  inputMode="numeric"
                  value={detractorsYTD}
                  onChange={(e) => handleYtdChange('detractors', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">
                  {(detractorRate * 100).toFixed(1)}% dari YTD
                </span>
              </div>
            </div>
          </div>

          {/* Required Pure Promoters Result Box */}
          <div className="npscalc-required-panel">
            <span className="npscalc-required-title">
              Required Target
              <br />
              (Tambahan Minimal)
            </span>

            {totalSurveysYTD === 0 ? (
              <div className="npscalc-required-state">
                <span className="npscalc-required-empty-num">-</span>
                <span className="npscalc-required-status is-neutral">Belum Ada Data</span>
                <span className="npscalc-required-hint">Isi data YTD atau rincian bulanan</span>
              </div>
            ) : currentNpsYTD >= targetNps ? (
              <div className="npscalc-required-state">
                <div className="npscalc-check-circle">
                  <HiOutlineCheck size={24} aria-hidden="true" />
                </div>
                <span className="npscalc-required-status is-good">Aman!</span>
                <span className="npscalc-required-hint">YTD melampaui target {targetNps}%</span>
              </div>
            ) : isImpossible ? (
              <div className="npscalc-required-state">
                <span className="npscalc-required-status is-bad">MUSTAHIL</span>
                <span className="npscalc-required-hint">Target 100% gagal karena ada Pas/Det</span>
              </div>
            ) : (
              <div className="npscalc-required-state is-full">
                <span className="npscalc-required-value">{requiredPurePromoters}</span>
                <span className="npscalc-required-pill">
                  <HiOutlineUserPlus size={12} aria-hidden="true" />
                  <span>Promotor Murni Total</span>
                </span>

                <div className="npscalc-required-subbox">
                  <div className="npscalc-required-subcol">
                    <span>Per Bulan</span>
                    <strong>{requiredPerMonth}</strong>
                  </div>
                  <div className="npscalc-required-subcol">
                    <span>Per Hari</span>
                    <strong>{requiredPerDay}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Toggle Monthly Breakdown Table */}
        <div className="npscalc-table-toggle-wrap">
          <button
            type="button"
            className="npscalc-pill-toggle-btn"
            onClick={() => setShowMonthlyTable((prev) => !prev)}
            aria-expanded={showMonthlyTable}
          >
            <HiOutlinePencilSquare size={14} aria-hidden="true" />
            <span>Edit Rincian Bulanan</span>
            {showMonthlyTable ? (
              <HiOutlineChevronUp size={14} aria-hidden="true" />
            ) : (
              <HiOutlineChevronDown size={14} aria-hidden="true" />
            )}
          </button>
        </div>

        {showMonthlyTable && (
          <div className="npscalc-monthly-table-wrap">
            <table className="npscalc-monthly-table">
              <thead>
                <tr>
                  <th>Bulan</th>
                  <th className="is-center is-pro">Promoters</th>
                  <th className="is-center">Passives</th>
                  <th className="is-center is-det">Detractors</th>
                  <th className="is-center">Total / NPS</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((data, i) => {
                  const isEst = i >= currentFiscalMonth
                  const mTotal = data.promoters + data.passives + data.detractors
                  const mNps = mTotal > 0 ? Math.round(((data.promoters - data.detractors) / mTotal) * 100) : null

                  let estProm = 0
                  let estPas = 0
                  let estDet = 0
                  let reqProm = 0

                  if (isEst) {
                    const estTotal = chartPoints[i].estTotal
                    estProm = chartPoints[i].estProm
                    estPas = chartPoints[i].estPas
                    estDet = chartPoints[i].estDet
                    reqProm = Math.max(0, Math.ceil(estTotal * (chartPoints[i].reqNps / 100)))
                  }

                  return (
                    <tr key={data.ym} className={isEst ? 'is-est-row' : ''}>
                      <td className="npscalc-td-month">
                        <span>{data.label}</span>
                        {isEst && <span className="npscalc-est-badge">Est</span>}
                      </td>
                      <td className="is-center">
                        {!isEst ? (
                          <input
                            type="number"
                            min="0"
                            value={data.promoters}
                            onChange={(e) => handleMonthlyDataChange(i, 'promoters', e.target.value)}
                            className="npscalc-table-input"
                            aria-label={`Promoters ${data.label}`}
                          />
                        ) : (
                          <div className="npscalc-est-cell-badges">
                            <span className="npscalc-mini-pill is-amber" title="Proyeksi Tren">
                              Proj: {estProm}
                            </span>
                            <span className="npscalc-mini-pill is-green" title="Required Target">
                              Req: {reqProm}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="is-center">
                        {!isEst ? (
                          <input
                            type="number"
                            min="0"
                            value={data.passives}
                            onChange={(e) => handleMonthlyDataChange(i, 'passives', e.target.value)}
                            className="npscalc-table-input"
                            aria-label={`Passives ${data.label}`}
                          />
                        ) : (
                          <span className="npscalc-mini-pill is-neutral" title="Proyeksi Tren">
                            Proj: {estPas}
                          </span>
                        )}
                      </td>
                      <td className="is-center">
                        {!isEst ? (
                          <input
                            type="number"
                            min="0"
                            value={data.detractors}
                            onChange={(e) => handleMonthlyDataChange(i, 'detractors', e.target.value)}
                            className="npscalc-table-input"
                            aria-label={`Detractors ${data.label}`}
                          />
                        ) : (
                          <span className="npscalc-mini-pill is-neutral" title="Proyeksi Tren">
                            Proj: {estDet}
                          </span>
                        )}
                      </td>
                      <td className="is-center npscalc-td-summary">
                        {!isEst ? (
                          mTotal > 0 ? (
                            <span className={mNps >= targetNps ? 'is-good' : 'is-warn'}>
                              {mTotal} · {mNps}%
                            </span>
                          ) : (
                            <span className="is-muted">-</span>
                          )
                        ) : (
                          <span className="is-muted">Est</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Realistic End-of-Year Projection & 1-Year Chart */}
        <div className="npscalc-section-divider">
          <button
            type="button"
            className="npscalc-collapse-btn"
            onClick={() => setShowRealisticTarget((prev) => !prev)}
            aria-expanded={showRealisticTarget}
          >
            <HiOutlineArrowTrendingUp size={16} aria-hidden="true" />
            <span>Proyeksi Realistis Akhir Tahun</span>
            {showRealisticTarget ? (
              <HiOutlineChevronUp size={16} aria-hidden="true" />
            ) : (
              <HiOutlineChevronDown size={16} aria-hidden="true" />
            )}
          </button>

          {showRealisticTarget && (
            <div className="npscalc-yearly-proj-body">
              <div className="npscalc-proj-grid">
                {/* Rata-rata Responden YTD */}
                <div className="npscalc-proj-card is-blue">
                  <span className="npscalc-proj-label">Rata-rata Responden YTD</span>
                  <div className="npscalc-proj-main">
                    <span className="npscalc-proj-num">{avgSurveysPerDay}</span>
                    <span className="npscalc-proj-unit">survei/hari</span>
                  </div>
                  <div className="npscalc-proj-rate-bar">
                    <span className="is-pro">{(promoterRate * 100).toFixed(1)}% P</span>
                    <span className="is-pas">{(passiveRate * 100).toFixed(1)}% Pas</span>
                    <span className="is-det">{(detractorRate * 100).toFixed(1)}% D</span>
                  </div>
                  <span className="npscalc-proj-sub">
                    Total {totalSurveysYTD} survei dalam {elapsedDays} hari kerja
                  </span>
                </div>

                {/* Estimasi Survei Sisa Tahun */}
                <div className="npscalc-proj-card is-amber">
                  <span className="npscalc-proj-label">
                    <HiOutlineCalendarDays size={13} aria-hidden="true" />
                    <span>Estimasi Survei Sisa Tahun</span>
                  </span>
                  <div className="npscalc-proj-main">
                    <span className="npscalc-proj-num">{estimatedRemainingSurveys}</span>
                    <span className="npscalc-proj-unit">survei baru</span>
                  </div>
                  <div className="npscalc-proj-rate-bar">
                    <span className="is-pro">{Math.round(estimatedRemainingSurveys * promoterRate)} P</span>
                    <span className="is-pas">{Math.round(estimatedRemainingSurveys * passiveRate)} Pas</span>
                    <span className="is-det">{Math.round(estimatedRemainingSurveys * detractorRate)} D</span>
                  </div>
                  <span className="npscalc-proj-sub">
                    ({avgSurveysPerDay} rata-rata × {remainingDays} sisa hari kerja)
                  </span>
                </div>

                {/* Aksi Dibutuhkan Akhir Tahun */}
                <div className={`npscalc-proj-card ${projectionImpossible ? 'is-red' : 'is-slate'}`}>
                  <span className="npscalc-proj-label">Aksi Dibutuhkan (Akhir Tahun)</span>

                  {totalSurveysYTD === 0 ? (
                    <div className="npscalc-proj-center">
                      <strong className="npscalc-proj-state-text is-neutral">Menunggu Data Survei</strong>
                      <span className="npscalc-proj-sub">
                        Masukkan minimal 1 data survei untuk menghitung proyeksi akhir tahun.
                      </span>
                    </div>
                  ) : currentNpsYTD >= targetNps && estimatedRemainingSurveys === 0 ? (
                    <div className="npscalc-proj-center">
                      <strong className="npscalc-proj-state-text is-good">Target Sudah Tercapai!</strong>
                    </div>
                  ) : projectionImpossible ? (
                    <div className="npscalc-proj-center">
                      <strong className="npscalc-proj-state-text is-bad">Mustahil Kejar Target</strong>
                      <span className="npscalc-proj-sub">
                        Kebutuhan Promotor melebihi estimasi {estimatedRemainingSurveys} survei sisa.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="npscalc-proj-main">
                        <span className="npscalc-proj-num">{minPromotersFromRemaining}</span>
                        <span className="npscalc-proj-unit">Promotor Minimal</span>
                      </div>
                      <span className="npscalc-proj-sub">
                        Dari {estimatedRemainingSurveys} estimasi survei sisa tahun ini, minimal{' '}
                        <strong>{minPromotersFromRemaining}</strong> harus Promotor untuk capai target tahunan.
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Chart 1: Proyeksi Target NPS 1 Tahun (from TargetNpsYearly.jsx) */}
              <div className="npscalc-yearly-chart-box">
                <div className="npscalc-chart-header">
                  <div>
                    <h3 className="npscalc-chart-title">Proyeksi Target NPS 1 Tahun</h3>
                    <p className="npscalc-chart-subtitle">
                      Estimasi pencapaian akhir tahun berdasarkan YTD vs Target Required.
                    </p>
                  </div>

                  <div className="npscalc-legend">
                    <span className="npscalc-legend-item">
                      <span className="npscalc-legend-line is-red-dash" />
                      <span>Target Tahunan</span>
                    </span>
                    <span className="npscalc-legend-item">
                      <span className="npscalc-legend-dot is-navy" />
                      <span>Aktual Bulanan</span>
                    </span>
                    <span className="npscalc-legend-item">
                      <span className="npscalc-legend-dot is-amber" />
                      <span>Proyeksi Tren (YTD)</span>
                    </span>
                    <span className="npscalc-legend-item">
                      <span className="npscalc-legend-dot is-green" />
                      <span>Required Rate</span>
                    </span>
                  </div>
                </div>

                <div className="npscalc-yearly-chart-shell">
                  <div className="npscalc-yearly-plot">
                    {/* Grid -100..100 */}
                    <div className="npscalc-grid-lines" aria-hidden="true">
                      {[100, 50, 0, -50, -100].map((val) => (
                        <div key={val} className="npscalc-grid-row">
                          <span className="npscalc-grid-label">{val}</span>
                          <div className="npscalc-grid-rule" />
                        </div>
                      ))}
                    </div>

                    {/* SVG Lines */}
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="npscalc-chart-svg"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <line
                        x1="0"
                        y1={toSvgY(targetNps)}
                        x2={svgW}
                        y2={toSvgY(targetNps)}
                        stroke="#ef4444"
                        strokeWidth="2"
                        strokeDasharray="5,5"
                        vectorEffect="non-scaling-stroke"
                      />

                      {chartPoints.map((p, i) => {
                        if (i === 0) return null
                        const prev = chartPoints[i - 1]
                        const x1 = (prev.monthIndex / 11) * svgW
                        const x2 = (p.monthIndex / 11) * svgW
                        const showProjLine = p.isNow || p.isEst
                        const projStartY = prev.isStrictPast ? toSvgY(prev.monthNps) : toSvgY(prev.projNps)
                        const reqStartY = prev.isStrictPast ? toSvgY(prev.monthNps) : toSvgY(prev.reqNps)

                        return (
                          <g key={`yl-${p.monthIndex}`}>
                            {(p.isStrictPast || p.isNow) && (
                              <line
                                x1={x1}
                                y1={toSvgY(prev.monthNps)}
                                x2={x2}
                                y2={toSvgY(p.monthNps)}
                                stroke="#0f172a"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                              />
                            )}
                            {showProjLine && (
                              <>
                                <line
                                  x1={x1}
                                  y1={projStartY}
                                  x2={x2}
                                  y2={toSvgY(p.projNps)}
                                  stroke="#f59e0b"
                                  strokeWidth="2"
                                  strokeDasharray="4,4"
                                  vectorEffect="non-scaling-stroke"
                                />
                                <line
                                  x1={x1}
                                  y1={reqStartY}
                                  x2={x2}
                                  y2={toSvgY(p.reqNps)}
                                  stroke="#16a34a"
                                  strokeWidth="2"
                                  strokeDasharray="4,4"
                                  vectorEffect="non-scaling-stroke"
                                />
                              </>
                            )}
                          </g>
                        )
                      })}
                    </svg>

                    {/* Crisp HTML Dots */}
                    <div className="npscalc-dots-layer" aria-hidden="true">
                      {chartPoints.map((p, i) => {
                        const leftPct = `${(i / 11) * 100}%`
                        const isHovered = hoverIndex === i
                        return (
                          <div key={`ydots-${p.monthIndex}`}>
                            {(p.isStrictPast || p.isNow) && (
                              <span
                                className={`npscalc-dot is-navy ${isHovered ? 'is-lg' : ''}`}
                                style={{ left: leftPct, top: `${toYearlyChartCoordPct(p.monthNps)}%` }}
                              />
                            )}
                            {(p.isNow || p.isEst) && (
                              <>
                                <span
                                  className={`npscalc-dot is-amber ${isHovered ? 'is-lg' : ''}`}
                                  style={{ left: leftPct, top: `${toYearlyChartCoordPct(p.projNps)}%` }}
                                />
                                <span
                                  className={`npscalc-dot is-green ${isHovered ? 'is-lg' : ''}`}
                                  style={{ left: leftPct, top: `${toYearlyChartCoordPct(p.reqNps)}%` }}
                                />
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {/* Hover/Focus Overlay Columns */}
                    <div className="npscalc-hover-layer">
                      {chartPoints.map((p, i) => {
                        const isOpen = hoverIndex === i
                        const edgeClass = i <= 1 ? 'is-edge-left' : i >= 9 ? 'is-edge-right' : ''
                        const modeLabel = p.isNow
                          ? '(Now · Aktual + Est)'
                          : p.isStrictPast
                            ? '(Aktual)'
                            : '(Proyeksi)'

                        return (
                          <button
                            key={`yhover-${xAxisLabels[i]}`}
                            type="button"
                            className={`npscalc-hover-col ${isOpen ? 'is-hovered' : ''}`}
                            style={{ left: `${(i / 11) * 100}%` }}
                            onMouseEnter={() => setHoverIndex(i)}
                            onMouseLeave={() => setHoverIndex(null)}
                            onFocus={() => setHoverIndex(i)}
                            onBlur={() => setHoverIndex(null)}
                            aria-label={`${xAxisLabels[i]} ${modeLabel}`}
                          >
                            {isOpen && (
                              <div
                                className={`npscalc-chart-tooltip ${p.isNow ? 'is-now-tooltip' : 'is-wide'} ${edgeClass}`}
                                role="tooltip"
                              >
                                <div className="npscalc-tooltip-title">
                                  {xAxisLabels[i]} {modeLabel}
                                </div>

                                {p.isNow ? (
                                  <div className="npscalc-tooltip-pills">
                                    <div className="npscalc-tooltip-subhead">Aktual Berjalan</div>
                                    <div className="npscalc-tooltip-row">
                                      <span>Responden ({p.elapsedWDays} HK)</span>
                                      <strong>
                                        {p.monthTotal} ({p.actProm}P|{p.actPas}Pas|{p.actDet}D)
                                      </strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-navy">
                                      <span>NPS Aktual</span>
                                      <strong>{p.monthTotal > 0 ? `${Math.round(p.monthNps)}%` : '-'}</strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-blue">
                                      <span>YTD Average</span>
                                      <strong>{Math.round(p.ytdNps)}%</strong>
                                    </div>

                                    <div className="npscalc-tooltip-divider" />
                                    <div className="npscalc-tooltip-subhead">Proyeksi Akhir Bulan</div>
                                    <div className="npscalc-tooltip-row">
                                      <span>
                                        Est. Akhir Bulan (+{p.estRemTotal} / {p.remWDays} HK)
                                      </span>
                                      <strong>{p.combProjTotal}</strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-amber">
                                      <span>Proyeksi Tren ({Math.round(p.projNps)}%)</span>
                                      <strong>
                                        {p.combProjProm} P | {p.combProjPas} Pas | {p.combProjDet} D
                                      </strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-green">
                                      <span>Required Target ({Math.round(p.reqNps)}%)</span>
                                      <strong>
                                        +{p.reqRemProm} P ({p.combReqProm} total)
                                      </strong>
                                    </div>
                                    <div className="npscalc-tooltip-note">
                                      *Gabungan aktual + estimasi sisa {p.remWDays} HK agar YTD mencapai{' '}
                                      {targetNps}%.
                                    </div>
                                  </div>
                                ) : p.isStrictPast ? (
                                  <div className="npscalc-tooltip-pills">
                                    <div className="npscalc-tooltip-row">
                                      <span>Responden Bulan Ini</span>
                                      <strong>{p.monthTotal}</strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-navy">
                                      <span>NPS Aktual</span>
                                      <strong>{Math.round(p.monthNps)}%</strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-blue">
                                      <span>YTD Average</span>
                                      <strong>{Math.round(p.ytdNps)}%</strong>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="npscalc-tooltip-pills">
                                    <div className="npscalc-tooltip-row">
                                      <span>Estimasi Responden ({p.wDays} HK)</span>
                                      <strong>{p.estTotal}</strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-amber">
                                      <span>Proyeksi Tren ({Math.round(p.projNps)}%)</span>
                                      <strong>
                                        {p.estProm} P | {p.estPas} Pas | {p.estDet} D
                                      </strong>
                                    </div>
                                    <div className="npscalc-tooltip-pill is-green">
                                      <span>Required Target ({Math.round(p.reqNps)}%)</span>
                                      <strong>{p.reqProm} Promotor</strong>
                                    </div>
                                    <div className="npscalc-tooltip-note">
                                      *Required: Target Promotor murni spesifik untuk bulan ini agar YTD
                                      mencapai {targetNps}%.
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* X-Axis Labels */}
                  <div className="npscalc-xaxis-row">
                    {xAxisLabels.map((label, i) => {
                      const pt = chartPoints[i]
                      return (
                        <div key={`yx-${label}`} className="npscalc-xaxis-cell">
                          <span
                            className={`npscalc-xaxis-main ${pt.isEst ? 'is-est' : ''} ${pt.isNow ? 'is-now' : ''}`}
                          >
                            {label.split(' ')[0]}
                          </span>
                          <span className={`npscalc-xaxis-year ${pt.isEst ? 'is-est' : ''}`}>
                            {label.split(' ')[1]}
                          </span>
                          {pt.isNow && <span className="npscalc-now-badge">Now</span>}
                          {pt.isEst && <span className="npscalc-est-badge">Est</span>}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
