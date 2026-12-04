import { useState, useEffect, useRef } from 'react'
import {
  HiOutlineArrowTrendingUp,
  HiOutlineCalendar,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineCheck,
  HiOutlineUserGroup,
  HiOutlineUserPlus,
  HiOutlineUserMinus,
  HiOutlineUsers,
  HiOutlineArrowPath,
  HiOutlineInformationCircle
} from 'react-icons/hi2'
import { formatYearMonthLong, formatYearMonthShort, getCurrentYearMonth } from '../../utils/npsSsiHelper.js'

const WORKING_DAYS_STORAGE_KEY = 'calc_nps_monthly_working_days'
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function parseNonNegativeInt(rawValue) {
  const cleaned = String(rawValue || '').replace(/\D/g, '')
  if (!cleaned) return 0
  const parsed = parseInt(cleaned, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

export default function NpsMonthlyCalculator({
  selectedMonth,
  realMonthData,
  latestAvailableMonth,
  onSelectMonth,
  defaultTargetNps = 84,
  isLoading = false
}) {
  const realPromoters = Number(realMonthData?.promoters || 0)
  const realPassives = Number(realMonthData?.passives || 0)
  const realDetractors = Number(realMonthData?.detractors || 0)
  const realTotal = realPromoters + realPassives + realDetractors
  const baselineKey = `${selectedMonth}|${realPromoters}|${realPassives}|${realDetractors}`

  const [today] = useState(() => new Date())
  const [targetNps, setTargetNps] = useState(defaultTargetNps)
  const [draftCounts, setDraftCounts] = useState(null)

  const activeCounts =
    draftCounts && draftCounts.key === baselineKey
      ? draftCounts
      : { promoters: realPromoters, passives: realPassives, detractors: realDetractors }

  const promoters = activeCounts.promoters
  const passives = activeCounts.passives
  const detractors = activeCounts.detractors

  const updateCountField = (field, rawVal) => {
    const val = parseNonNegativeInt(rawVal)
    setDraftCounts((prev) => {
      const base =
        prev && prev.key === baselineKey
          ? prev
          : { key: baselineKey, promoters: realPromoters, passives: realPassives, detractors: realDetractors }
      return { ...base, [field]: val }
    })
  }

  const [showRealisticTarget, setShowRealisticTarget] = useState(true)
  const [workingDays, setWorkingDays] = useState(() => {
    try {
      const stored = localStorage.getItem(WORKING_DAYS_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && typeof parsed === 'object') return parsed
      }
    } catch {
      // ignore invalid storage
    }
    return { 0: false, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true }
  })

  const [isDaysDropdownOpen, setIsDaysDropdownOpen] = useState(false)
  const dropdownRef = useRef(null)

  // Sync workingDays preference
  useEffect(() => {
    try {
      localStorage.setItem(WORKING_DAYS_STORAGE_KEY, JSON.stringify(workingDays))
    } catch {
      // ignore quota/private mode
    }
  }, [workingDays])

  // Close working-days popover on outside click or Escape
  useEffect(() => {
    if (!isDaysDropdownOpen) return undefined
    const handlePointerDown = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDaysDropdownOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsDaysDropdownOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDaysDropdownOpen])

  const toggleWorkingDay = (dayIndex) => {
    setWorkingDays((prev) => ({
      ...prev,
      [dayIndex]: !prev[dayIndex]
    }))
  }

  const handleTargetChange = (e) => {
    const val = Math.min(100, parseNonNegativeInt(e.target.value))
    setTargetNps(val)
  }

  const handleResetToReal = () => {
    setTargetNps(defaultTargetNps)
    setDraftCounts(null)
  }

  const isSimulated =
    promoters !== realPromoters ||
    passives !== realPassives ||
    detractors !== realDetractors ||
    targetNps !== defaultTargetNps

  // Basic NPS calculations
  const totalSurveys = promoters + passives + detractors
  const exactNps = totalSurveys > 0 ? ((promoters - detractors) / totalSurveys) * 100 : 0
  const currentNps = totalSurveys > 0 ? Math.round(exactNps) : 0

  const promoterPct = totalSurveys > 0 ? ((promoters / totalSurveys) * 100).toFixed(1) : '0.0'
  const passivePct = totalSurveys > 0 ? ((passives / totalSurveys) * 100).toFixed(1) : '0.0'
  const detractorPct = totalSurveys > 0 ? ((detractors / totalSurveys) * 100).toFixed(1) : '0.0'

  const npsStatusClass =
    totalSurveys === 0 ? 'is-muted' : currentNps >= targetNps ? 'is-good' : 'is-warn'

  // Required pure promoters to hit targetNps
  let requiredPurePromoters = 0
  let isImpossible = false

  if (totalSurveys > 0 && currentNps < targetNps) {
    if (targetNps === 100 && (passives > 0 || detractors > 0)) {
      isImpossible = true
    } else if (targetNps < 100) {
      requiredPurePromoters = Math.max(
        0,
        Math.ceil((targetNps * totalSurveys - 100 * (promoters - detractors)) / (100 - targetNps))
      )
    }
  }

  // Working days calculation for selectedMonth (YYYY-MM)
  const currentYm = getCurrentYearMonth(today)
  const [selYearStr, selMonthStr] = String(selectedMonth || currentYm).split('-')
  const selYear = Number(selYearStr) || today.getFullYear()
  const selMonthIndex = Math.max(0, Math.min(11, (Number(selMonthStr) || 1) - 1))
  const daysInMonth = new Date(selYear, selMonthIndex + 1, 0).getDate()

  let effectiveTotalDays = 0
  let effectiveCurrentDay = 0

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateObj = new Date(selYear, selMonthIndex, d)
    if (workingDays[dateObj.getDay()]) {
      effectiveTotalDays += 1
      if (selectedMonth < currentYm) {
        effectiveCurrentDay += 1
      } else if (selectedMonth === currentYm && d <= today.getDate()) {
        effectiveCurrentDay += 1
      }
    }
  }

  const remainingDays = Math.max(0, effectiveTotalDays - effectiveCurrentDay)
  const avgSurveysPerDay = effectiveCurrentDay > 0 ? (totalSurveys / effectiveCurrentDay).toFixed(1) : '0.0'
  const avgPromotersPerDay = effectiveCurrentDay > 0 ? (promoters / effectiveCurrentDay).toFixed(1) : '0.0'
  const avgPassivesPerDay = effectiveCurrentDay > 0 ? (passives / effectiveCurrentDay).toFixed(1) : '0.0'
  const avgDetractorsPerDay = effectiveCurrentDay > 0 ? (detractors / effectiveCurrentDay).toFixed(1) : '0.0'

  const estimatedRemainingSurveys = Math.round(Number(avgSurveysPerDay) * remainingDays)
  const estimatedTotalSurveys = totalSurveys + estimatedRemainingSurveys
  const estimatedNpsIfAllPromoters =
    estimatedTotalSurveys > 0
      ? Math.round(((promoters + estimatedRemainingSurveys - detractors) / estimatedTotalSurveys) * 100)
      : 0

  let minPromotersFromRemaining = 0
  let projectionImpossible = false

  if (estimatedRemainingSurveys > 0) {
    minPromotersFromRemaining = Math.ceil(
      (targetNps * estimatedTotalSurveys - 100 * (promoters - detractors)) / 100
    )
    if (minPromotersFromRemaining > estimatedRemainingSurveys) {
      projectionImpossible = true
    }
    if (minPromotersFromRemaining < 0) minPromotersFromRemaining = 0
  } else if (remainingDays === 0 && totalSurveys > 0 && currentNps < targetNps) {
    projectionImpossible = true
  }

  return (
    <div className="npscalc-stack">
      {/* Real-data guidance / simulation bar */}
      {!isLoading && realTotal === 0 && latestAvailableMonth && latestAvailableMonth.month !== selectedMonth && (
        <div className="npscalc-notice-banner" role="status">
          <div className="npscalc-notice-text">
            <HiOutlineInformationCircle size={18} aria-hidden="true" />
            <span>
              Belum ada survei NPS pada <strong>{formatYearMonthLong(selectedMonth)}</strong>. Anda dapat langsung
              mengisi angka simulasi atau memuat data real terakhir.
            </span>
          </div>
          <button
            type="button"
            className="npscalc-btn npscalc-btn-secondary npscalc-btn-sm"
            onClick={() => onSelectMonth(latestAvailableMonth.month)}
          >
            Muat {formatYearMonthShort(latestAvailableMonth.month)} ({latestAvailableMonth.scored} survei)
          </button>
        </div>
      )}

      {/* Main Calculator Card */}
      <section className="npscalc-card" aria-label="Kalkulator Target NPS Bulanan">
        <div className="npscalc-hero-row">
          <div className="npscalc-hero-main">
            <div className="npscalc-hero-top">
              <div>
                <div className="npscalc-kicker-row">
                  <span className="npscalc-kicker">
                    <HiOutlineArrowTrendingUp size={15} aria-hidden="true" />
                    <span>Target NPS {formatYearMonthLong(selectedMonth)}</span>
                  </span>
                  {isSimulated ? (
                    <span className="npscalc-mode-pill is-sim">Mode Simulasi</span>
                  ) : (
                    <span className="npscalc-mode-pill is-real">Data Real Database</span>
                  )}
                </div>

                <div className="npscalc-score-pair">
                  <div className="npscalc-score-actual-wrap">
                    <span className={`npscalc-score-actual ${npsStatusClass}`}>{currentNps}</span>
                    <span className="npscalc-score-unit">%</span>
                  </div>
                  <span className="npscalc-score-slash">/</span>
                  <div className="npscalc-score-target-wrap">
                    <div className="npscalc-score-target-input-row">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={targetNps}
                        onChange={handleTargetChange}
                        className="npscalc-target-input"
                        title="Edit Target NPS (%)"
                        aria-label="Target NPS Bulanan dalam persen"
                      />
                      <span className="npscalc-target-unit">%</span>
                    </div>
                    <span className="npscalc-target-caption">Target</span>
                  </div>
                </div>

                {totalSurveys > 0 && (
                  <p className="npscalc-exact-caption">
                    Skor presisi: <strong>{exactNps.toFixed(2)}%</strong> · Total{' '}
                    <strong>{totalSurveys}</strong> responden
                  </p>
                )}
              </div>

              <div className="npscalc-controls-col">
                <div className="npscalc-days-pill">Sisa {remainingDays} Hari Kerja</div>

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

                  <div className="npscalc-popover-wrap" ref={dropdownRef}>
                    <button
                      type="button"
                      className="npscalc-link-btn"
                      onClick={() => setIsDaysDropdownOpen((prev) => !prev)}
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
                </div>
              </div>
            </div>

            {/* 3 Editable NPS Input Cards */}
            <div className="npscalc-inputs-grid">
              <div className="npscalc-input-box is-promoter">
                <label htmlFor="monthly-promoters" className="npscalc-input-label">
                  <HiOutlineUserGroup size={13} aria-hidden="true" />
                  <span>Promoters (9-10)</span>
                </label>
                <input
                  id="monthly-promoters"
                  type="text"
                  inputMode="numeric"
                  value={promoters}
                  onChange={(e) => updateCountField('promoters', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">{promoterPct}% dari total</span>
              </div>

              <div className="npscalc-input-box is-passive">
                <label htmlFor="monthly-passives" className="npscalc-input-label">
                  <HiOutlineUserMinus size={13} aria-hidden="true" />
                  <span>Passives (7-8)</span>
                </label>
                <input
                  id="monthly-passives"
                  type="text"
                  inputMode="numeric"
                  value={passives}
                  onChange={(e) => updateCountField('passives', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">{passivePct}% dari total</span>
              </div>

              <div className="npscalc-input-box is-detractor">
                <label htmlFor="monthly-detractors" className="npscalc-input-label">
                  <HiOutlineUsers size={13} aria-hidden="true" />
                  <span>Detractors (0-6)</span>
                </label>
                <input
                  id="monthly-detractors"
                  type="text"
                  inputMode="numeric"
                  value={detractors}
                  onChange={(e) => updateCountField('detractors', e.target.value)}
                  className="npscalc-num-input"
                />
                <span className="npscalc-input-share">{detractorPct}% dari total</span>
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

            {totalSurveys === 0 ? (
              <div className="npscalc-required-state">
                <span className="npscalc-required-empty-num">-</span>
                <span className="npscalc-required-status is-neutral">Belum Ada Data</span>
                <span className="npscalc-required-hint">Isi Promoters/Passives/Detractors untuk menghitung</span>
              </div>
            ) : currentNps >= targetNps ? (
              <div className="npscalc-required-state">
                <div className="npscalc-check-circle">
                  <HiOutlineCheck size={24} aria-hidden="true" />
                </div>
                <span className="npscalc-required-status is-good">Tercapai!</span>
                <span className="npscalc-required-hint">Skor memenuhi target {targetNps}%</span>
              </div>
            ) : isImpossible ? (
              <div className="npscalc-required-state">
                <span className="npscalc-required-status is-bad">MUSTAHIL</span>
                <span className="npscalc-required-hint">Target 100% gagal karena ada Pas/Det</span>
              </div>
            ) : (
              <div className="npscalc-required-state">
                <span className="npscalc-required-value">{requiredPurePromoters}</span>
                <span className="npscalc-required-pill">
                  <HiOutlineUserPlus size={12} aria-hidden="true" />
                  <span>Promotor Murni</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Realistic End-of-Month Projection */}
        <div className="npscalc-section-divider">
          <button
            type="button"
            className="npscalc-collapse-btn"
            onClick={() => setShowRealisticTarget((prev) => !prev)}
            aria-expanded={showRealisticTarget}
          >
            <HiOutlineArrowTrendingUp size={16} aria-hidden="true" />
            <span>Proyeksi Realistis Akhir Bulan</span>
            {showRealisticTarget ? (
              <HiOutlineChevronUp size={16} aria-hidden="true" />
            ) : (
              <HiOutlineChevronDown size={16} aria-hidden="true" />
            )}
          </button>

          {showRealisticTarget && (
            <div className="npscalc-proj-grid">
              {/* Rata-rata Responden */}
              <div className="npscalc-proj-card is-blue">
                <span className="npscalc-proj-label">Rata-rata Responden</span>
                <div className="npscalc-proj-main">
                  <span className="npscalc-proj-num">{avgSurveysPerDay}</span>
                  <span className="npscalc-proj-unit">survei/hari</span>
                </div>
                <span className="npscalc-proj-sub">
                  Total {totalSurveys} survei dalam {effectiveCurrentDay} hari kerja
                </span>
                <div className="npscalc-proj-breakdown">
                  <div className="npscalc-proj-bitem">
                    <span className="is-pro">Pro</span>
                    <strong>{avgPromotersPerDay}</strong>
                  </div>
                  <div className="npscalc-proj-bitem">
                    <span className="is-pas">Pas</span>
                    <strong>{avgPassivesPerDay}</strong>
                  </div>
                  <div className="npscalc-proj-bitem">
                    <span className="is-det">Det</span>
                    <strong>{avgDetractorsPerDay}</strong>
                  </div>
                </div>
              </div>

              {/* Estimasi Tambahan Survei */}
              <div className="npscalc-proj-card is-amber">
                <span className="npscalc-proj-label">Estimasi Tambahan Survei</span>
                <div className="npscalc-proj-main">
                  <span className="npscalc-proj-num">{estimatedRemainingSurveys}</span>
                  <span className="npscalc-proj-unit">survei baru</span>
                </div>
                <span className="npscalc-proj-sub">
                  ({avgSurveysPerDay} rata-rata × {remainingDays} sisa hari kerja)
                </span>

                <div className="npscalc-proj-footer-tooltip" tabIndex={0}>
                  <span className="npscalc-proj-footer-label">
                    <HiOutlineCalendar size={13} aria-hidden="true" />
                    <span>Potensi NPS (All Promotor)</span>
                  </span>
                  <strong className="npscalc-proj-footer-val">{estimatedNpsIfAllPromoters}%</strong>

                  <div className="npscalc-mini-tooltip" role="tooltip">
                    <div className="npscalc-mini-tooltip-title">Detail Simulasi</div>
                    <div className="npscalc-mini-tooltip-row">
                      <span className="is-pro">Promotor</span>
                      <strong>{promoters + estimatedRemainingSurveys}</strong>
                    </div>
                    <div className="npscalc-mini-tooltip-row">
                      <span className="is-pas">Passive</span>
                      <strong>{passives}</strong>
                    </div>
                    <div className="npscalc-mini-tooltip-row">
                      <span className="is-det">Detractor</span>
                      <strong>{detractors}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Aksi Dibutuhkan Akhir Bulan */}
              <div className={`npscalc-proj-card ${projectionImpossible ? 'is-red' : 'is-slate'}`}>
                <span className="npscalc-proj-label">Aksi Dibutuhkan (Akhir Bulan)</span>

                {totalSurveys === 0 ? (
                  <div className="npscalc-proj-center">
                    <strong className="npscalc-proj-state-text is-neutral">Menunggu Data Survei</strong>
                    <span className="npscalc-proj-sub">
                      Proyeksi otomatis terhitung setelah ada minimal 1 survei bulan ini.
                    </span>
                  </div>
                ) : currentNps >= targetNps && estimatedRemainingSurveys === 0 ? (
                  <div className="npscalc-proj-center">
                    <strong className="npscalc-proj-state-text is-good">Target Sudah Tercapai!</strong>
                  </div>
                ) : projectionImpossible ? (
                  <div className="npscalc-proj-center">
                    <strong className="npscalc-proj-state-text is-bad">Mustahil Kejar Target</strong>
                    <span className="npscalc-proj-sub">
                      Bahkan jika semua {estimatedRemainingSurveys} survei sisa adalah Promotor, target{' '}
                      {targetNps}% tidak akan tercapai.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="npscalc-proj-main">
                      <span className="npscalc-proj-num">{minPromotersFromRemaining}</span>
                      <span className="npscalc-proj-unit">Promotor Minimal</span>
                    </div>
                    <span className="npscalc-proj-sub">
                      Dari {estimatedRemainingSurveys} estimasi survei sisa, minimal{' '}
                      <strong>{minPromotersFromRemaining}</strong> harus Promotor (asumsi sisanya Passive) untuk
                      capai {targetNps}%.
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
