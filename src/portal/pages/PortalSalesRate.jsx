import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import {
  HiOutlineUserGroup,
  HiOutlineTrophy,
  HiOutlineClipboardDocumentCheck,
  HiOutlineHandThumbUp,
  HiOutlineSparkles,
  HiOutlineClock,
  HiOutlineExclamationCircle,
  HiOutlineChartBarSquare,
  HiOutlineCheckCircle,
  HiOutlineXMark,
  HiOutlineMinus,
  HiOutlinePlus,
  HiOutlineArrowPath
} from 'react-icons/hi2'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import {
  NPS_TARGET,
  SSI_TARGET,
  NPS_TARGET_STORAGE_KEY,
  SSI_TARGET_STORAGE_KEY,
  loadStoredTarget,
  saveStoredTarget
} from '../utils/npsSsiHelper.js'
import './PortalSalesRate.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api').replace(/\/+$/, '')

function formatIsoDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDefaultDateRange() {
  const now = new Date()
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
  return {
    start: formatIsoDate(firstDay),
    end: formatIsoDate(now)
  }
}

function getScoreColorClass(skor) {
  if (skor >= 80) return 'score-green'
  if (skor >= 60) return 'score-blue'
  return 'score-amber'
}

function getSsiPillClass(score, target) {
  if (score === null || score === undefined) return 'ssi-empty'
  const num = Number(score)
  if (num >= target) return 'ssi-high'
  if (num >= 850) return 'ssi-mid'
  return 'ssi-low'
}

function getWarrantyDaysClass(days) {
  if (days <= 3) return 'score-green'
  if (days <= 7) return 'score-amber'
  return 'score-red'
}

function getRankBadgeClass(idx) {
  if (idx === 0) return 'rank-gold'
  if (idx === 1) return 'rank-silver'
  if (idx === 2) return 'rank-bronze'
  return 'rank-default'
}

function getNpsPillClass(nps) {
  if (nps >= 50) return 'nps-high'
  if (nps >= 0) return 'nps-mid'
  return 'nps-low'
}

function collectSpvDetails(spvRow) {
  const salesList = spvRow.sales_list || []
  return {
    survey: salesList.flatMap((s) => s.detail_survey || []),
    nps: salesList.flatMap((s) => s.detail_nps || []),
    ssi: salesList.flatMap((s) => s.detail_ssi || [])
  }
}

// ============================================================================
// SHARED UI CONTROLS
// ============================================================================
const ScopeToggle = ({ scope, onChange }) => (
  <div className="psr-warranty-toggle-box" role="group" aria-label="Filter tampilan per SPV atau Semua Sales">
    <button
      type="button"
      className={`psr-warranty-toggle-btn ${scope === 'spv' ? 'is-active' : ''}`}
      onClick={() => onChange('spv')}
    >
      Per Tim (SPV)
    </button>
    <button
      type="button"
      className={`psr-warranty-toggle-btn ${scope === 'sales' ? 'is-active' : ''}`}
      onClick={() => onChange('sales')}
    >
      Semua Sales
    </button>
  </div>
)

const EditableTargetBadge = ({ target, min, max, labelPrefix = 'Target', onChangeTarget }) => {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(String(target))
  const inputRef = useRef(null)

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  const commitEdit = () => {
    const parsed = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(parsed)) {
      const clamped = Math.max(min, Math.min(max, Math.round(parsed)))
      if (typeof onChangeTarget === 'function') {
        onChangeTarget(clamped)
      }
      setDraft(String(clamped))
    } else {
      setDraft(String(target))
    }
    setIsEditing(false)
  }

  const cancelEdit = () => {
    setDraft(String(target))
    setIsEditing(false)
  }

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="number"
        min={min}
        max={max}
        step="1"
        className="psr-target-inline-input"
        value={draft}
        aria-label={`Ubah ${labelPrefix}`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitEdit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitEdit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            cancelEdit()
          }
        }}
      />
    )
  }

  return (
    <button
      type="button"
      className="psr-target-label"
      onDoubleClick={() => {
        setDraft(String(target))
        setIsEditing(true)
      }}
      title="Klik 2x untuk ubah target"
    >
      {labelPrefix} {target}
    </button>
  )
}

const ScoreWithBreakdown = ({ skor, breakdown, fontSize }) => {
  const [tooltipPos, setTooltipPos] = useState(null)

  const handleOpen = (e) => {
    if (!breakdown) return
    const rect = e.currentTarget.getBoundingClientRect()
    const placeBelow = rect.top < 155
    const clampedX = Math.max(115, Math.min(window.innerWidth - 115, rect.left + rect.width / 2))
    setTooltipPos({
      x: clampedX,
      y: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow
    })
  }

  const handleClose = () => {
    setTooltipPos(null)
  }

  return (
    <div
      className="psr-tooltip-container"
      tabIndex={breakdown ? 0 : undefined}
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
    >
      <span
        className={`psr-score-text ${getScoreColorClass(skor)}`}
        style={{
          fontSize: fontSize || undefined,
          borderBottom: breakdown ? '1px dashed #cbd5e1' : 'none'
        }}
      >
        {skor}
      </span>

      {breakdown && tooltipPos && (
        <div
          className="psr-fixed-tooltip"
          style={{
            left: `${tooltipPos.x}px`,
            top: `${tooltipPos.y}px`,
            transform: tooltipPos.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)'
          }}
        >
          <div className="psr-tooltip-header">Bobot Skor (4 Parameter × 25%)</div>
          <div className="psr-breakdown-rows">
            <div className="psr-breakdown-row">
              <span>Survey Rate</span>
              <strong>{breakdown.survey}</strong>
            </div>
            <div className="psr-breakdown-row">
              <span>Skor NPS</span>
              <strong>{breakdown.nps}</strong>
            </div>
            <div className="psr-breakdown-row">
              <span>Skor SSI</span>
              <strong>{breakdown.ssi}</strong>
            </div>
            <div className="psr-breakdown-row">
              <span>Warranty Time</span>
              <strong>{breakdown.warranty}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const SsiScoreCell = ({ ssiScore, ssiCount, ssiTarget, onClick, compact = false }) => {
  const hasSsi = ssiScore !== null && ssiScore !== undefined
  const pillClass = getSsiPillClass(ssiScore, ssiTarget)
  const content = (
    <div className="psr-ssi-cell-stack">
      <span className={`psr-ssi-pill ${pillClass} ${compact ? 'is-compact' : ''}`}>
        {hasSsi ? Number(ssiScore).toFixed(1) : '–'}
      </span>
      <span className="psr-ssi-subcount">
        {hasSsi ? `${ssiCount} data` : 'Belum ada'}
      </span>
    </div>
  )

  if (!onClick) return content

  return (
    <div
      className="psr-cell-interactive"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title="Klik untuk melihat detail skor SSI konsumen"
    >
      {content}
    </div>
  )
}

const WarrantyCell = ({ avgWarranty, warrantyCount, pdiCount, onClick, compact = false }) => {
  const daysClass = getWarrantyDaysClass(avgWarranty)
  const content = (
    <div className="psr-warranty-cell-stack">
      <span className={`psr-warranty-days ${daysClass}`} style={compact ? { fontSize: '0.92rem' } : undefined}>
        {avgWarranty}{' '}
        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Hari</span>
      </span>
      <span className="psr-ssi-subcount">
        {pdiCount > 0 ? `${pdiCount} blm / ${warrantyCount}` : `${warrantyCount} unit`}
      </span>
    </div>
  )

  if (!onClick) return content

  return (
    <div
      className="psr-cell-interactive"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title="Klik untuk melihat detail warranty konsumen"
    >
      {content}
    </div>
  )
}

// ============================================================================
// COMPONENT 1: NPS STACKED BAR CHART (ALL TEAMS)
// ============================================================================
const SummaryNPSChart = ({ data, targetNPS, onChangeTarget }) => {
  const clampedTarget = Math.max(0, Math.min(100, Number(targetNPS) || 0))

  return (
    <div className="psr-nps-chart-card">
      <div className="psr-chart-header">
        <div>
          <h3 className="psr-card-title">
            <span className="psr-card-title-dot" />
            NPS Semua Tim
          </h3>
          <p className="psr-subtitle" style={{ marginTop: '0.2rem' }}>
            Perbandingan Nilai Net Promoter Score (NPS) berdasarkan SPV (klik 2x badge Target untuk ubah)
          </p>
        </div>

        <div className="psr-chart-legend">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span className="psr-legend-target-line" />
            <span>Target Nasional ({clampedTarget})</span>
          </div>
        </div>
      </div>

      <div className="psr-chart-stage">
        <div className="psr-gridlines">
          {[100, 75, 50, 25, 0].map((val) => (
            <div key={val} className="psr-gridline">
              <span className="psr-gridline-text">{val}%</span>
              <div className="psr-gridline-rule" />
            </div>
          ))}
        </div>

        <div
          className="psr-target-line"
          style={{ bottom: `calc(3.5rem + (100% - 5.5rem) * (${clampedTarget} / 100))` }}
        >
          <EditableTargetBadge
            target={clampedTarget}
            min={0}
            max={100}
            labelPrefix="Target"
            onChangeTarget={onChangeTarget}
          />
        </div>

        <div className="psr-bars-wrapper">
          {data.map((item, idx) => {
            const total = item.promoters + item.passives + item.detractors
            const pPct = total > 0 ? Math.round((item.promoters / total) * 100) : 0
            const aPct = total > 0 ? Math.round((item.passives / total) * 100) : 0
            const dPct = total > 0 ? Math.max(0, 100 - pPct - aPct) : 0
            const npsScore = total > 0 ? Math.round(((item.promoters - item.detractors) / total) * 100) : 0

            return (
              <div key={item.label} className={`psr-bar-col ${idx === 0 ? 'is-first' : ''}`}>
                {total > 0 ? (
                  <div className="psr-bar-pillar">
                    <div
                      className="psr-pillar-seg seg-detractor"
                      style={{ height: `${dPct}%` }}
                      title={`Detractor: ${dPct}%`}
                    >
                      {dPct > 5 && `${dPct}%`}
                    </div>
                    <div
                      className="psr-pillar-seg seg-passive"
                      style={{ height: `${aPct}%` }}
                      title={`Passive: ${aPct}%`}
                    >
                      {aPct > 5 && `${aPct}%`}
                    </div>
                    <div
                      className="psr-pillar-seg seg-promoter"
                      style={{ height: `${pPct}%` }}
                      title={`Promoter: ${pPct}%`}
                    >
                      {pPct > 5 && `${pPct}%`}
                    </div>
                  </div>
                ) : (
                  <div className="psr-bar-empty" title="Belum ada data NPS" />
                )}

                {total > 0 && (
                  <div
                    className="psr-nps-pin"
                    style={{
                      bottom: `calc(3.5rem + (100% - 5.5rem) * (${Math.max(0, Math.min(100, npsScore))} / 100) - 6px)`
                    }}
                  >
                    <div className="psr-nps-badge-floating">{npsScore}%</div>
                  </div>
                )}

                <div className="psr-bar-label" title={item.label}>
                  {item.label}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// COMPONENT 2: SSI BAR CHART (ALL TEAMS)
// ============================================================================
const SummarySSIChart = ({ data, targetSSI, onChangeTarget }) => {
  const numericTarget = Math.max(0, Math.min(1000, Number(targetSSI) || 0))

  const { yMin, ticks } = useMemo(() => {
    const scores = data
      .map((d) => d.ssiScore)
      .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
      .map(Number)
    const minVal = scores.length > 0 ? Math.min(...scores, numericTarget) : numericTarget
    let floor = 0
    if (minVal >= 700) floor = 600
    else if (minVal >= 500) floor = 400
    const span = 1000 - floor
    return {
      yMin: floor,
      ticks: [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(floor + span * f))
    }
  }, [data, numericTarget])

  const span = 1000 - yMin
  const toPct = (val) => {
    const clamped = Math.max(yMin, Math.min(1000, Number(val)))
    return ((clamped - yMin) / span) * 100
  }

  const targetPct = toPct(numericTarget)

  return (
    <div className="psr-nps-chart-card">
      <div className="psr-chart-header">
        <div>
          <h3 className="psr-card-title">
            <span className="psr-card-title-dot" />
            SSI Semua Tim
          </h3>
          <p className="psr-subtitle" style={{ marginTop: '0.2rem' }}>
            Perbandingan Rata-rata Sales Satisfaction Index (SSI) berdasarkan SPV (klik 2x badge Target untuk ubah)
          </p>
        </div>

        <div className="psr-chart-legend">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span className="psr-legend-target-line" />
            <span>Target SSI ({numericTarget})</span>
          </div>
        </div>
      </div>

      <div className="psr-chart-stage psr-ssi-chart-stage">
        <div className="psr-gridlines">
          {ticks.map((val) => (
            <div key={val} className="psr-gridline">
              <span className="psr-gridline-text">{val}</span>
              <div className="psr-gridline-rule" />
            </div>
          ))}
        </div>

        <div
          className="psr-target-line"
          style={{ bottom: `calc(3.5rem + (100% - 5.5rem) * (${targetPct} / 100))` }}
        >
          <EditableTargetBadge
            target={numericTarget}
            min={0}
            max={1000}
            labelPrefix="Target"
            onChangeTarget={onChangeTarget}
          />
        </div>

        <div className="psr-bars-wrapper">
          {data.map((item, idx) => {
            const hasScore = item.ssiScore !== null && item.ssiScore !== undefined
            const scoreNum = hasScore ? Number(item.ssiScore) : 0
            const metTarget = hasScore && scoreNum >= numericTarget
            const barPct = hasScore ? toPct(scoreNum) : 0

            return (
              <div key={item.label} className={`psr-bar-col ${idx === 0 ? 'is-first' : ''}`}>
                {hasScore ? (
                  <div
                    className="psr-ssi-bar-track"
                    title={`${item.label}: ${scoreNum.toFixed(1)} (${item.ssiCount} konsumen)`}
                  >
                    <div
                      className={`psr-ssi-bar-fill ${metTarget ? 'is-met' : scoreNum >= 850 ? 'is-mid' : 'is-below'}`}
                      style={{ height: `${barPct}%` }}
                    >
                      <span className="psr-ssi-bar-val">{scoreNum.toFixed(1)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="psr-bar-empty" title="Belum ada data SSI" />
                )}

                <div className="psr-bar-label" title={item.label}>
                  {item.label}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// COMPONENT 3: SUMMARY TAB (OVERVIEW & COMPOSITION)
// ============================================================================
const SummaryTab = ({ spvData, targetNPS, targetSSI, onChangeNpsTarget, onChangeSsiTarget }) => {
  let totalData = 0
  let potensialSurvey = 0
  let masukNPS = 0
  const semuaStatusTally = {}
  let totalPromotor = 0
  let totalPassive = 0
  let totalDetractor = 0
  let totalSsiSum = 0
  let totalSsiRows = 0
  let totalSsiCount = 0

  const npsChartData = []
  const ssiChartData = []

  spvData.forEach((spvRow) => {
    totalData += spvRow.total || 0
    totalPromotor += spvRow.promotor || 0
    totalPassive += spvRow.passiver || 0
    totalDetractor += spvRow.detraktor || 0
    totalSsiSum += Number(spvRow.ssi_score_sum || 0)
    totalSsiRows += Number(spvRow.ssi_score_rows || 0)
    totalSsiCount += Number(spvRow.ssi_count || 0)

    if (spvRow.sales_list) {
      spvRow.sales_list.forEach((sale) => {
        masukNPS += sale.detail_nps ? sale.detail_nps.length : 0

        if (sale.detail_survey) {
          sale.detail_survey.forEach((survey) => {
            const status = survey.status_detail ? survey.status_detail.toUpperCase() : 'BLANK'
            if (!['NOMOR SALAH', 'PKT', 'SALAH SAMBUNG', 'PDI'].includes(status)) {
              potensialSurvey += 1
            }
            semuaStatusTally[status] = (semuaStatusTally[status] || 0) + 1
          })
        }
      })
    }

    npsChartData.push({
      label: spvRow.spv,
      promoters: spvRow.promotor || 0,
      passives: spvRow.passiver || 0,
      detractors: spvRow.detraktor || 0
    })

    ssiChartData.push({
      label: spvRow.spv,
      ssiScore: spvRow.ssi_score !== undefined ? spvRow.ssi_score : null,
      ssiCount: spvRow.ssi_count || 0
    })
  })

  npsChartData.unshift({
    label: 'Total Semua',
    promoters: totalPromotor,
    passives: totalPassive,
    detractors: totalDetractor
  })

  ssiChartData.unshift({
    label: 'Total Semua',
    ssiScore: totalSsiRows > 0 ? Math.round((totalSsiSum / totalSsiRows) * 10) / 10 : null,
    ssiCount: totalSsiCount
  })

  const donutLabels = Object.keys(semuaStatusTally).sort(
    (a, b) => semuaStatusTally[b] - semuaStatusTally[a]
  )
  const donutValues = donutLabels.map((l) => semuaStatusTally[l])
  const totalDonut = donutValues.reduce((a, b) => a + b, 0)

  let currentPct = 0
  const colors = ['#2563eb', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#64748b', '#ec4899', '#06b6d4']
  const gradientStops = donutValues
    .map((val, idx) => {
      const pct = (val / totalDonut) * 100
      const color = colors[idx % colors.length]
      const stop = `${color} ${currentPct}% ${currentPct + pct}%`
      currentPct += pct
      return stop
    })
    .join(', ')

  const conicBackground =
    totalDonut > 0 ? `conic-gradient(${gradientStops})` : 'conic-gradient(#e2e8f0 0% 100%)'

  const selisihNps = potensialSurvey - masukNPS

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="psr-summary-grid">
        <div className="psr-card">
          <div className="psr-card-header">
            <h4 className="psr-card-title">
              <span className="psr-card-title-dot" />
              Ringkasan Data Survey
            </h4>
          </div>

          <div className="psr-progress-list">
            <div className="psr-progress-item">
              <div className="psr-progress-labels">
                <span className="psr-progress-title">Total Data (Filter Tanggal)</span>
                <span className="psr-progress-val">{totalData}</span>
              </div>
              <div className="psr-progress-track">
                <div className="psr-progress-bar bar-blue" style={{ width: totalData > 0 ? '100%' : '0%' }} />
              </div>
            </div>

            <div className="psr-progress-item">
              <div className="psr-progress-labels">
                <span className="psr-progress-title">Potensial Survey</span>
                <div>
                  <span className="psr-progress-val">{potensialSurvey}</span>
                  <span className="psr-progress-pct">
                    ({totalData > 0 ? Math.round((potensialSurvey / totalData) * 100) : 0}%)
                  </span>
                </div>
              </div>
              <div className="psr-progress-track">
                <div
                  className="psr-progress-bar bar-amber"
                  style={{ width: `${totalData > 0 ? (potensialSurvey / totalData) * 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="psr-progress-item">
              <div className="psr-progress-labels">
                <span className="psr-progress-title">Tersurvey (NPS)</span>
                <div>
                  <span className="psr-progress-val">{masukNPS}</span>
                  <span className="psr-progress-pct">
                    ({totalData > 0 ? Math.round((masukNPS / totalData) * 100) : 0}%)
                  </span>
                </div>
              </div>
              <div className="psr-progress-track">
                <div
                  className="psr-progress-bar bar-green"
                  style={{ width: `${totalData > 0 ? (masukNPS / totalData) * 100 : 0}%` }}
                />
              </div>
            </div>

            {selisihNps > 0 ? (
              <div className="psr-alert psr-alert-warning">
                <HiOutlineExclamationCircle size={19} className="psr-alert-icon" />
                <div>
                  <div className="psr-alert-title">Potensial Survey</div>
                  <div>
                    Terdapat selisih <strong>{selisihNps}</strong> konsumen (
                    <strong>{potensialSurvey > 0 ? Math.round((selisihNps / potensialSurvey) * 100) : 0}%</strong>) yang
                    belum Tersurvey (NPS).
                  </div>
                </div>
              </div>
            ) : (
              <div className="psr-alert psr-alert-success">
                <HiOutlineCheckCircle size={19} className="psr-alert-icon" />
                <div>
                  <div className="psr-alert-title">Potensial Survey Lengkap</div>
                  <div>Seluruh data Potensial Survey telah berhasil Tersurvey (NPS).</div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="psr-card">
          <div className="psr-card-header">
            <h4 className="psr-card-title">
              <span className="psr-card-title-dot" />
              Komposisi Semua Status
            </h4>
          </div>

          <div className="psr-donut-layout">
            {totalDonut === 0 ? (
              <div className="psr-empty-state">Tidak ada data status survey</div>
            ) : (
              <>
                <div className="psr-donut-chart" style={{ background: conicBackground }}>
                  <div className="psr-donut-hole">
                    <span className="psr-donut-hole-number">{totalDonut}</span>
                    <span className="psr-donut-hole-label">Total</span>
                  </div>
                </div>

                <div className="psr-donut-legend">
                  {donutLabels.map((label, idx) => {
                    const color = colors[idx % colors.length]
                    const val = semuaStatusTally[label]
                    const pct = Math.round((val / totalDonut) * 100)
                    return (
                      <div key={label} className="psr-legend-row">
                        <div className="psr-legend-left">
                          <span className="psr-legend-color" style={{ backgroundColor: color }} />
                          <span className="psr-legend-name" title={label}>
                            {label}
                          </span>
                        </div>
                        <div className="psr-legend-val">
                          {val} <span className="psr-legend-pct">({pct}%)</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <SummaryNPSChart data={npsChartData} targetNPS={targetNPS} onChangeTarget={onChangeNpsTarget} />

      <SummarySSIChart data={ssiChartData} targetSSI={targetSSI} onChangeTarget={onChangeSsiTarget} />
    </div>
  )
}

// ============================================================================
// MAIN PAGE COMPONENT: PortalSalesRate
// ============================================================================
export default function PortalSalesRate() {
  const { user } = usePortalAuth()
  const [initialRange] = useState(getDefaultDateRange)

  // Targets persisted in localStorage (shared with PortalNpsSsi)
  const [npsTarget, setNpsTarget] = useState(() =>
    loadStoredTarget(NPS_TARGET_STORAGE_KEY, NPS_TARGET, 0, 100)
  )
  const [ssiTarget, setSsiTarget] = useState(() =>
    loadStoredTarget(SSI_TARGET_STORAGE_KEY, SSI_TARGET, 0, 1000)
  )

  const handleChangeNpsTarget = useCallback((nextVal) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(nextVal) || 0)))
    setNpsTarget(clamped)
    saveStoredTarget(NPS_TARGET_STORAGE_KEY, clamped)
  }, [])

  const handleChangeSsiTarget = useCallback((nextVal) => {
    const clamped = Math.max(0, Math.min(1000, Math.round(Number(nextVal) || 0)))
    setSsiTarget(clamped)
    saveStoredTarget(SSI_TARGET_STORAGE_KEY, clamped)
  }, [])

  // Filter States
  const [startDate, setStartDate] = useState(initialRange.start)
  const [endDate, setEndDate] = useState(initialRange.end)
  const [minData, setMinData] = useState(0)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [spvData, setSpvData] = useState([])
  const [refreshNonce, setRefreshNonce] = useState(0)

  // Navigation Tabs: 'summary' | 'ranking' | 'survey' | 'nps' | 'ssi' | 'warranty'
  const [activeTab, setActiveTab] = useState('summary')

  // Shared scope filter across Ranking, Survey Rate, NPS, SSI, and Warranty Time
  const [viewScope, setViewScope] = useState('spv') // 'spv' | 'sales'

  // Modals & Expansion
  const [expandedSpv, setExpandedSpv] = useState(null)
  const [showAllSpvModal, setShowAllSpvModal] = useState(false)
  const [selectedSurveyDetails, setSelectedSurveyDetails] = useState(null)
  const [selectedNpsDetails, setSelectedNpsDetails] = useState(null)
  const [selectedSsiDetails, setSelectedSsiDetails] = useState(null)
  const [selectedWarrantyDetails, setSelectedWarrantyDetails] = useState(null)

  const portalHeaders = useMemo(() => {
    const headers = { Accept: 'application/json' }
    if (user?.role) headers['X-User-Role'] = user.role
    if (user?.id) headers['X-User-Id'] = String(user.id)
    return headers
  }, [user])

  useEffect(() => {
    if (!startDate || !endDate) return undefined

    let cancelled = false
    const controller = new AbortController()

    const fetchSalesRate = async () => {
      setLoading(true)
      setErrorMsg('')
      try {
        const params = new URLSearchParams({
          start_date: startDate,
          end_date: endDate
        })
        const res = await fetch(`${API_BASE_URL}/portal/sales-rate?${params.toString()}`, {
          headers: portalHeaders,
          signal: controller.signal
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok || json.success === false) {
          throw new Error(json.message || `Gagal memuat data (HTTP ${res.status})`)
        }
        if (!cancelled) {
          setSpvData(Array.isArray(json.data?.spv_data) ? json.data.spv_data : [])
        }
      } catch (err) {
        if (!cancelled && err.name !== 'AbortError') {
          setErrorMsg(err.message || 'Gagal mengambil data Sales Rate dari server.')
          setSpvData([])
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchSalesRate()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [startDate, endDate, refreshNonce, portalHeaders])

  const handleRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1)
  }, [])

  // Flattened sales list sorted by 4-parameter skor descending
  const allSales = useMemo(() => {
    const combined = []
    spvData.forEach((spvGroup) => {
      if (spvGroup.sales_list) {
        spvGroup.sales_list.forEach((sale) => {
          combined.push({
            ...sale,
            spvName: spvGroup.spv
          })
        })
      }
    })
    combined.sort((a, b) => {
      if (b.skor !== a.skor) return b.skor - a.skor
      return (b.total || 0) - (a.total || 0)
    })
    return combined
  }, [spvData])

  const qualifiedSpvs = useMemo(() => spvData.filter((d) => d.total >= minData), [spvData, minData])
  const unqualifiedSpvs = useMemo(() => spvData.filter((d) => d.total < minData), [spvData, minData])
  const qualifiedSales = useMemo(() => allSales.filter((d) => d.total >= minData), [allSales, minData])
  const unqualifiedSales = useMemo(() => allSales.filter((d) => d.total < minData), [allSales, minData])

  // Parameter-specific sorted lists
  const sortBySurvey = (list) =>
    [...list].sort((a, b) => {
      if (b.ratio !== a.ratio) return b.ratio - a.ratio
      return (b.surveyed || 0) - (a.surveyed || 0)
    })

  const sortByNps = (list) =>
    [...list].sort((a, b) => {
      const aCnt = (a.promotor || 0) + (a.passiver || 0) + (a.detraktor || 0)
      const bCnt = (b.promotor || 0) + (b.passiver || 0) + (b.detraktor || 0)
      if ((bCnt > 0) !== (aCnt > 0)) return bCnt > 0 ? 1 : -1
      if (b.nps !== a.nps) return b.nps - a.nps
      return bCnt - aCnt
    })

  const sortBySsi = (list) =>
    [...list].sort((a, b) => {
      const aHas = a.ssi_score !== null && a.ssi_score !== undefined
      const bHas = b.ssi_score !== null && b.ssi_score !== undefined
      if (bHas !== aHas) return bHas ? 1 : -1
      if (!aHas && !bHas) return (b.total || 0) - (a.total || 0)
      if (Number(b.ssi_score) !== Number(a.ssi_score)) {
        return Number(b.ssi_score) - Number(a.ssi_score)
      }
      return (b.ssi_count || 0) - (a.ssi_count || 0)
    })

  const surveySpvList = useMemo(() => sortBySurvey(qualifiedSpvs), [qualifiedSpvs])
  const unqSurveySpvList = useMemo(() => sortBySurvey(unqualifiedSpvs), [unqualifiedSpvs])
  const surveySalesList = useMemo(() => sortBySurvey(qualifiedSales), [qualifiedSales])
  const unqSurveySalesList = useMemo(() => sortBySurvey(unqualifiedSales), [unqualifiedSales])

  const npsSpvList = useMemo(() => sortByNps(qualifiedSpvs), [qualifiedSpvs])
  const unqNpsSpvList = useMemo(() => sortByNps(unqualifiedSpvs), [unqualifiedSpvs])
  const npsSalesList = useMemo(() => sortByNps(qualifiedSales), [qualifiedSales])
  const unqNpsSalesList = useMemo(() => sortByNps(unqualifiedSales), [unqualifiedSales])

  const ssiSpvList = useMemo(() => sortBySsi(qualifiedSpvs), [qualifiedSpvs])
  const unqSsiSpvList = useMemo(() => sortBySsi(unqualifiedSpvs), [unqualifiedSpvs])
  const ssiSalesList = useMemo(() => sortBySsi(qualifiedSales), [qualifiedSales])
  const unqSsiSalesList = useMemo(() => sortBySsi(unqualifiedSales), [unqualifiedSales])

  const warrantySpvList = useMemo(
    () => [...spvData].filter((d) => d.warranty_count >= minData).sort((a, b) => a.avg_warranty - b.avg_warranty),
    [spvData, minData]
  )
  const unqWarrantySpvList = useMemo(
    () => [...spvData].filter((d) => d.warranty_count < minData).sort((a, b) => a.avg_warranty - b.avg_warranty),
    [spvData, minData]
  )
  const warrantySalesList = useMemo(
    () => [...allSales].filter((d) => d.warranty_count >= minData).sort((a, b) => a.avg_warranty - b.avg_warranty),
    [allSales, minData]
  )
  const unqWarrantySalesList = useMemo(
    () => [...allSales].filter((d) => d.warranty_count < minData).sort((a, b) => a.avg_warranty - b.avg_warranty),
    [allSales, minData]
  )

  return (
    <div className="portal-sales-rate">
      {/* --------------------------------------------------------------------
          TOP HEADER & CONTROLS
          -------------------------------------------------------------------- */}
      <div className="psr-header">
        <div className="psr-title-group">
          <div className="psr-title-badge">
            <HiOutlineChartBarSquare size={14} />
            <span>Kinerja Sales &amp; SPV (4 Parameter)</span>
          </div>
          <h1 className="psr-title">Sales Rate</h1>
          <p className="psr-subtitle">
            Analisis Rasio Survey, NPS, SSI Score, dan Waktu Warranty per Tim
          </p>
        </div>

        <div className="psr-toolbar">
          <button
            type="button"
            onClick={() => setShowAllSpvModal(true)}
            className="psr-btn-teams"
          >
            <HiOutlineUserGroup size={16} />
            <span>Semua Tim</span>
          </button>

          <div className="psr-min-data-box" title="Filter ambang minimal data per tim/sales">
            <span className="psr-min-data-label">Min. Data</span>
            <button
              type="button"
              className="psr-step-btn"
              onClick={() => setMinData((prev) => Math.max(0, prev - 1))}
              aria-label="Kurangi minimal data"
            >
              <HiOutlineMinus size={12} />
            </button>
            <input
              type="number"
              min="0"
              value={minData}
              onChange={(e) => setMinData(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="psr-step-input"
            />
            <button
              type="button"
              className="psr-step-btn"
              onClick={() => setMinData((prev) => prev + 1)}
              aria-label="Tambah minimal data"
            >
              <HiOutlinePlus size={12} />
            </button>
          </div>

          <div className="psr-date-pill">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="psr-date-input"
              title="Tanggal Awal"
            />
            <span className="psr-date-sep">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="psr-date-input"
              title="Tanggal Akhir"
            />
          </div>

          <button
            type="button"
            className="psr-step-btn"
            style={{ border: '1px solid #e2e8f0', borderRadius: '10px', height: '36px', width: '36px' }}
            onClick={handleRefresh}
            title="Muat ulang data"
            aria-label="Muat ulang data"
          >
            <HiOutlineArrowPath size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="psr-error-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <HiOutlineExclamationCircle size={18} />
            <span>{errorMsg}</span>
          </div>
          <button type="button" className="psr-retry-btn" onClick={handleRefresh}>
            Coba Lagi
          </button>
        </div>
      )}

      {/* --------------------------------------------------------------------
          NAVIGATION TABS (6 TABS)
          -------------------------------------------------------------------- */}
      <div className="psr-tabs-nav">
        <button
          type="button"
          onClick={() => setActiveTab('summary')}
          className={`psr-tab-btn ${activeTab === 'summary' ? 'is-active' : ''}`}
        >
          <HiOutlineChartBarSquare size={17} />
          <span>Summary</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ranking')}
          className={`psr-tab-btn ${activeTab === 'ranking' ? 'is-active' : ''}`}
        >
          <HiOutlineTrophy size={17} />
          <span>Ranking</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('survey')}
          className={`psr-tab-btn ${activeTab === 'survey' ? 'is-active' : ''}`}
        >
          <HiOutlineClipboardDocumentCheck size={17} />
          <span>Survey Rate</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('nps')}
          className={`psr-tab-btn ${activeTab === 'nps' ? 'is-active' : ''}`}
        >
          <HiOutlineHandThumbUp size={17} />
          <span>NPS</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ssi')}
          className={`psr-tab-btn ${activeTab === 'ssi' ? 'is-active' : ''}`}
        >
          <HiOutlineSparkles size={17} />
          <span>SSI</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('warranty')}
          className={`psr-tab-btn ${activeTab === 'warranty' ? 'is-active' : ''}`}
        >
          <HiOutlineClock size={17} />
          <span>Warranty Time</span>
        </button>
      </div>

      {/* --------------------------------------------------------------------
          TAB 1: SUMMARY
          -------------------------------------------------------------------- */}
      {activeTab === 'summary' && (
        loading && spvData.length === 0 ? (
          <div className="psr-table-card">
            <div className="psr-empty-state">Memuat ringkasan data Sales Rate...</div>
          </div>
        ) : (
          <SummaryTab
            spvData={spvData}
            targetNPS={npsTarget}
            targetSSI={ssiTarget}
            onChangeNpsTarget={handleChangeNpsTarget}
            onChangeSsiTarget={handleChangeSsiTarget}
          />
        )
      )}

      {/* --------------------------------------------------------------------
          TAB 2: RANKING (PER TIM SPV / SEMUA SALES)
          -------------------------------------------------------------------- */}
      {activeTab === 'ranking' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="psr-table-card">
            <div className="psr-table-header-bar">
              <div>
                <h3 className="psr-table-title">
                  <span className="psr-card-title-dot" />
                  <span>
                    {viewScope === 'spv'
                      ? minData > 0
                        ? `Ranking SPV Memenuhi Syarat (Min. ${minData} Data)`
                        : 'Ranking Kinerja Supervisor (SPV)'
                      : minData > 0
                      ? `Ranking Sales Memenuhi Syarat (Min. ${minData} Data)`
                      : 'Ranking Kinerja Semua Sales'}
                  </span>
                </h3>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                  {viewScope === 'spv'
                    ? 'Klik baris SPV untuk melihat rincian sales, atau klik nilai untuk rincian konsumen'
                    : 'Klik kolom Rasio Survey, Distribusi NPS, SSI, atau Warranty untuk melihat daftar konsumen'}
                </div>
              </div>

              <ScopeToggle scope={viewScope} onChange={setViewScope} />
            </div>

            {viewScope === 'spv' ? (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>Rank</th>
                      <th style={{ width: '84px', textAlign: 'center' }}>Skor Akhir</th>
                      <th style={{ minWidth: '170px' }}>Supervisor (SPV)</th>
                      <th style={{ minWidth: '165px' }}>Rasio Survey Tim</th>
                      <th style={{ minWidth: '165px', textAlign: 'center' }}>Distribusi NPS Tim</th>
                      <th style={{ width: '96px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Warranty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && spvData.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="psr-empty-state">
                          Memuat data SPV...
                        </td>
                      </tr>
                    ) : qualifiedSpvs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="psr-empty-state">
                          Tidak ada data SPV yang memenuhi kriteria pada rentang tanggal ini.
                        </td>
                      </tr>
                    ) : (
                      qualifiedSpvs.map((row, idx) => {
                        const isExpanded = expandedSpv === 'rk_' + row.spv
                        const spvDetails = collectSpvDetails(row)

                        return (
                          <React.Fragment key={row.spv}>
                            <tr
                              className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                              onClick={() => setExpandedSpv(isExpanded ? null : 'rk_' + row.spv)}
                            >
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <ScoreWithBreakdown skor={row.skor} breakdown={row.score_breakdown} />
                              </td>
                              <td>
                                <div className="psr-entity-name">{row.spv}</div>
                                <div className="psr-entity-sub">
                                  <HiOutlineUserGroup size={12} />
                                  <span>{row.sales_list?.length || 0} Sales di Tim</span>
                                </div>
                              </td>
                              <td>
                                <div
                                  className="psr-cell-interactive"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedSurveyDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.survey,
                                      nps_details: spvDetails.nps,
                                      ssi_details: spvDetails.ssi
                                    })
                                  }}
                                >
                                  <div className="psr-ratio-header">
                                    <span className="psr-ratio-pct">{row.ratio}%</span>
                                    <span className="psr-ratio-counts">
                                      {row.surveyed}/{row.total} Tersurvey
                                    </span>
                                  </div>
                                  <div className="psr-mini-track">
                                    <div
                                      className={`psr-progress-bar ${
                                        row.ratio >= 80 ? 'bar-green' : row.ratio >= 50 ? 'bar-amber' : 'bar-detractor'
                                      }`}
                                      style={{ width: `${row.ratio}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div
                                  className="psr-cell-interactive"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedNpsDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.nps
                                    })
                                  }}
                                >
                                  <div className="psr-dist-pills">
                                    <div className="psr-mini-pill pill-prom" title="Promoter">
                                      <span className="psr-pill-key">Prom</span>
                                      <span className="psr-pill-val">{row.promotor}</span>
                                    </div>
                                    <div className="psr-mini-pill pill-pass" title="Passive">
                                      <span className="psr-pill-key">Pass</span>
                                      <span className="psr-pill-val">{row.passiver}</span>
                                    </div>
                                    <div className="psr-mini-pill pill-detr" title="Detractor">
                                      <span className="psr-pill-key">Detr</span>
                                      <span className="psr-pill-val">{row.detraktor}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-nps-pill ${getNpsPillClass(row.nps)}`}>
                                  {row.nps > 0 ? `+${row.nps}` : row.nps}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <SsiScoreCell
                                  ssiScore={row.ssi_score}
                                  ssiCount={row.ssi_count}
                                  ssiTarget={ssiTarget}
                                  onClick={() =>
                                    setSelectedSsiDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.ssi
                                    })
                                  }
                                />
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <WarrantyCell
                                  avgWarranty={row.avg_warranty}
                                  warrantyCount={row.warranty_count}
                                  pdiCount={row.pdi_count}
                                  onClick={() =>
                                    setSelectedWarrantyDetails({
                                      title: `Tim ${row.spv}`,
                                      details: row.detail_warranty
                                    })
                                  }
                                />
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="psr-nested-row">
                                <td colSpan={8} style={{ padding: 0 }}>
                                  <div className="psr-nested-wrapper">
                                    <div className="psr-nested-header">
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                        <span className="psr-red-bullet" />
                                        <span>Daftar Sales – Tim {row.spv}</span>
                                      </div>
                                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                        Klik Rasio, Distribusi NPS, SSI, atau Warranty untuk melihat rincian konsumen
                                      </span>
                                    </div>

                                    <table className="psr-table">
                                      <thead>
                                        <tr>
                                          <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                                          <th style={{ width: '68px', textAlign: 'center' }}>Skor</th>
                                          <th>Nama Sales</th>
                                          <th style={{ minWidth: '150px' }}>Rasio Survey</th>
                                          <th style={{ textAlign: 'center' }}>Distribusi NPS</th>
                                          <th style={{ width: '80px', textAlign: 'center' }}>NPS</th>
                                          <th style={{ width: '96px', textAlign: 'center' }}>SSI</th>
                                          <th style={{ width: '100px', textAlign: 'center' }}>Warranty</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {row.sales_list && row.sales_list.length > 0 ? (
                                          row.sales_list.map((salesRow, sIdx) => (
                                            <tr key={salesRow.sales || sIdx}>
                                              <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>
                                                {sIdx + 1}
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <ScoreWithBreakdown
                                                  skor={salesRow.skor}
                                                  breakdown={salesRow.score_breakdown}
                                                  fontSize="0.95rem"
                                                />
                                              </td>
                                              <td style={{ fontWeight: 700, color: '#0f172a' }}>
                                                {salesRow.sales}
                                              </td>
                                              <td>
                                                <div
                                                  className="psr-cell-interactive"
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    setSelectedSurveyDetails({
                                                      sales: salesRow.sales,
                                                      details: salesRow.detail_survey,
                                                      nps_details: salesRow.detail_nps,
                                                      ssi_details: salesRow.detail_ssi
                                                    })
                                                  }}
                                                >
                                                  <div className="psr-ratio-header">
                                                    <span className="psr-ratio-pct">{salesRow.ratio}%</span>
                                                    <span className="psr-ratio-counts">
                                                      {salesRow.surveyed}/{salesRow.total}
                                                    </span>
                                                  </div>
                                                  <div className="psr-mini-track">
                                                    <div
                                                      className={`psr-progress-bar ${
                                                        salesRow.ratio >= 80
                                                          ? 'bar-green'
                                                          : salesRow.ratio >= 50
                                                          ? 'bar-amber'
                                                          : 'bar-detractor'
                                                      }`}
                                                      style={{ width: `${salesRow.ratio}%` }}
                                                    />
                                                  </div>
                                                </div>
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <div
                                                  className="psr-cell-interactive"
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    setSelectedNpsDetails({
                                                      sales: salesRow.sales,
                                                      details: salesRow.detail_nps
                                                    })
                                                  }}
                                                >
                                                  <div className="psr-dist-pills">
                                                    <div className="psr-mini-pill pill-prom">
                                                      <span className="psr-pill-key">P:</span>
                                                      <span className="psr-pill-val">{salesRow.promotor}</span>
                                                    </div>
                                                    <div className="psr-mini-pill pill-pass">
                                                      <span className="psr-pill-key">A:</span>
                                                      <span className="psr-pill-val">{salesRow.passiver}</span>
                                                    </div>
                                                    <div className="psr-mini-pill pill-detr">
                                                      <span className="psr-pill-key">D:</span>
                                                      <span className="psr-pill-val">{salesRow.detraktor}</span>
                                                    </div>
                                                  </div>
                                                </div>
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <span
                                                  className={`psr-nps-pill ${getNpsPillClass(salesRow.nps)}`}
                                                  style={{ fontSize: '0.75rem', padding: '0.2rem 0.55rem' }}
                                                >
                                                  {salesRow.nps > 0 ? `+${salesRow.nps}` : salesRow.nps}
                                                </span>
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <SsiScoreCell
                                                  ssiScore={salesRow.ssi_score}
                                                  ssiCount={salesRow.ssi_count}
                                                  ssiTarget={ssiTarget}
                                                  compact
                                                  onClick={() =>
                                                    setSelectedSsiDetails({
                                                      sales: salesRow.sales,
                                                      details: salesRow.detail_ssi
                                                    })
                                                  }
                                                />
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <WarrantyCell
                                                  avgWarranty={salesRow.avg_warranty}
                                                  warrantyCount={salesRow.warranty_count}
                                                  pdiCount={salesRow.pdi_count}
                                                  compact
                                                  onClick={() =>
                                                    setSelectedWarrantyDetails({
                                                      title: `Sales ${salesRow.sales}`,
                                                      details: salesRow.detail_warranty
                                                    })
                                                  }
                                                />
                                              </td>
                                            </tr>
                                          ))
                                        ) : (
                                          <tr>
                                            <td colSpan={8} className="psr-empty-state">
                                              Belum ada data sales di tim ini.
                                            </td>
                                          </tr>
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>Rank</th>
                      <th style={{ width: '80px', textAlign: 'center' }}>Skor Akhir</th>
                      <th style={{ minWidth: '170px' }}>Nama Sales</th>
                      <th style={{ minWidth: '165px' }}>Rasio Survey</th>
                      <th style={{ minWidth: '165px', textAlign: 'center' }}>Distribusi NPS</th>
                      <th style={{ width: '96px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '105px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '105px', textAlign: 'center' }}>Warranty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && allSales.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="psr-empty-state">
                          Memuat data Sales...
                        </td>
                      </tr>
                    ) : qualifiedSales.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="psr-empty-state">
                          Tidak ada data sales yang memenuhi kriteria pada rentang tanggal ini.
                        </td>
                      </tr>
                    ) : (
                      qualifiedSales.map((salesRow, idx) => (
                        <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <ScoreWithBreakdown skor={salesRow.skor} breakdown={salesRow.score_breakdown} />
                          </td>
                          <td>
                            <div className="psr-entity-name">{salesRow.sales}</div>
                            <div className="psr-entity-sub">
                              <span className="psr-red-bullet" />
                              <span>SPV: {salesRow.spvName}</span>
                            </div>
                          </td>
                          <td>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedSurveyDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_survey,
                                  nps_details: salesRow.detail_nps,
                                  ssi_details: salesRow.detail_ssi
                                })
                              }
                            >
                              <div className="psr-ratio-header">
                                <span className="psr-ratio-pct">{salesRow.ratio}%</span>
                                <span className="psr-ratio-counts">
                                  {salesRow.surveyed}/{salesRow.total} Tersurvey
                                </span>
                              </div>
                              <div className="psr-mini-track">
                                <div
                                  className={`psr-progress-bar ${
                                    salesRow.ratio >= 80
                                      ? 'bar-green'
                                      : salesRow.ratio >= 50
                                      ? 'bar-amber'
                                      : 'bar-detractor'
                                  }`}
                                  style={{ width: `${salesRow.ratio}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedNpsDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_nps
                                })
                              }
                            >
                              <div className="psr-dist-pills">
                                <div className="psr-mini-pill pill-prom">
                                  <span className="psr-pill-key">Prom</span>
                                  <span className="psr-pill-val">{salesRow.promotor}</span>
                                </div>
                                <div className="psr-mini-pill pill-pass">
                                  <span className="psr-pill-key">Pass</span>
                                  <span className="psr-pill-val">{salesRow.passiver}</span>
                                </div>
                                <div className="psr-mini-pill pill-detr">
                                  <span className="psr-pill-key">Detr</span>
                                  <span className="psr-pill-val">{salesRow.detraktor}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-nps-pill ${getNpsPillClass(salesRow.nps)}`}>
                              {salesRow.nps > 0 ? `+${salesRow.nps}` : salesRow.nps}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <SsiScoreCell
                              ssiScore={salesRow.ssi_score}
                              ssiCount={salesRow.ssi_count}
                              ssiTarget={ssiTarget}
                              onClick={() =>
                                setSelectedSsiDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_ssi
                                })
                              }
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <WarrantyCell
                              avgWarranty={salesRow.avg_warranty}
                              warrantyCount={salesRow.warranty_count}
                              pdiCount={salesRow.pdi_count}
                              onClick={() =>
                                setSelectedWarrantyDetails({
                                  title: `Sales ${salesRow.sales}`,
                                  details: salesRow.detail_warranty
                                })
                              }
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Unqualified Table matching active viewScope */}
          {minData > 0 && viewScope === 'spv' && unqualifiedSpvs.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>SPV Kurang dari {minData} Data</span>
                </h3>
              </div>

              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px', textAlign: 'center' }}>Skor Akhir</th>
                      <th>Supervisor (SPV)</th>
                      <th>Rasio Survey Tim</th>
                      <th style={{ textAlign: 'center' }}>Distribusi NPS Tim</th>
                      <th style={{ width: '96px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Warranty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqualifiedSpvs.map((row) => (
                      <tr key={row.spv}>
                        <td style={{ textAlign: 'center' }}>
                          <ScoreWithBreakdown skor={row.skor} breakdown={row.score_breakdown} />
                        </td>
                        <td>
                          <div className="psr-entity-name">{row.spv}</div>
                          <div className="psr-entity-sub">
                            <span>{row.sales_list?.length || 0} Sales</span>
                          </div>
                        </td>
                        <td>
                          {row.ratio}% ({row.surveyed}/{row.total})
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          P:{row.promotor} / A:{row.passiver} / D:{row.detraktor}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="psr-nps-pill nps-mid">
                            {row.nps > 0 ? `+${row.nps}` : row.nps}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <SsiScoreCell
                            ssiScore={row.ssi_score}
                            ssiCount={row.ssi_count}
                            ssiTarget={ssiTarget}
                            compact
                          />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <WarrantyCell
                            avgWarranty={row.avg_warranty}
                            warrantyCount={row.warranty_count}
                            pdiCount={row.pdi_count}
                            compact
                            onClick={() =>
                              setSelectedWarrantyDetails({
                                title: `Tim ${row.spv}`,
                                details: row.detail_warranty
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {minData > 0 && viewScope === 'sales' && unqualifiedSales.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>Sales Kurang dari {minData} Data</span>
                </h3>
              </div>

              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px', textAlign: 'center' }}>Skor</th>
                      <th>Nama Sales</th>
                      <th>Rasio Survey</th>
                      <th style={{ textAlign: 'center' }}>Distribusi NPS</th>
                      <th style={{ width: '96px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Warranty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqualifiedSales.map((salesRow, idx) => (
                      <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                        <td style={{ textAlign: 'center' }}>
                          <ScoreWithBreakdown skor={salesRow.skor} breakdown={salesRow.score_breakdown} />
                        </td>
                        <td>
                          <div className="psr-entity-name">{salesRow.sales}</div>
                          <div className="psr-entity-sub">
                            <span>SPV: {salesRow.spvName}</span>
                          </div>
                        </td>
                        <td>
                          {salesRow.ratio}% ({salesRow.surveyed}/{salesRow.total})
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          P:{salesRow.promotor} / A:{salesRow.passiver} / D:{salesRow.detraktor}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="psr-nps-pill nps-mid">
                            {salesRow.nps > 0 ? `+${salesRow.nps}` : salesRow.nps}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <SsiScoreCell
                            ssiScore={salesRow.ssi_score}
                            ssiCount={salesRow.ssi_count}
                            ssiTarget={ssiTarget}
                            compact
                            onClick={() =>
                              setSelectedSsiDetails({
                                sales: salesRow.sales,
                                details: salesRow.detail_ssi
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <WarrantyCell
                            avgWarranty={salesRow.avg_warranty}
                            warrantyCount={salesRow.warranty_count}
                            pdiCount={salesRow.pdi_count}
                            compact
                            onClick={() =>
                              setSelectedWarrantyDetails({
                                title: `Sales ${salesRow.sales}`,
                                details: salesRow.detail_warranty
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --------------------------------------------------------------------
          TAB 3: SURVEY RATE DETAIL
          -------------------------------------------------------------------- */}
      {activeTab === 'survey' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="psr-table-card">
            <div className="psr-table-header-bar">
              <div>
                <h3 className="psr-table-title">
                  <span className="psr-card-title-dot" />
                  <span>
                    Rasio Survey {viewScope === 'spv' ? 'per Tim (SPV)' : 'Semua Sales'}
                    {minData > 0 ? ` (Min. ${minData} Data)` : ''}
                  </span>
                </h3>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Fokus pencapaian persentase konsumen tersurvey (klik Rasio untuk melihat daftar konsumen)
                </div>
              </div>
              <ScopeToggle scope={viewScope} onChange={setViewScope} />
            </div>

            {viewScope === 'spv' ? (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Supervisor (SPV)</th>
                      <th style={{ minWidth: '220px' }}>Rasio Survey Tim</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Tersurvey / Total</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Belum Survey</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {surveySpvList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data tim yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      surveySpvList.map((row, idx) => {
                        const isExpanded = expandedSpv === 'sr_' + row.spv
                        const spvDetails = collectSpvDetails(row)
                        const belum = Math.max(0, (row.total || 0) - (row.surveyed || 0))

                        return (
                          <React.Fragment key={row.spv}>
                            <tr
                              className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                              onClick={() => setExpandedSpv(isExpanded ? null : 'sr_' + row.spv)}
                            >
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                              </td>
                              <td>
                                <div className="psr-entity-name">{row.spv}</div>
                                <div className="psr-entity-sub">
                                  <HiOutlineUserGroup size={12} />
                                  <span>{row.sales_list?.length || 0} Sales</span>
                                </div>
                              </td>
                              <td>
                                <div
                                  className="psr-cell-interactive"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedSurveyDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.survey,
                                      nps_details: spvDetails.nps,
                                      ssi_details: spvDetails.ssi
                                    })
                                  }}
                                >
                                  <div className="psr-ratio-header">
                                    <span className="psr-ratio-pct">{row.ratio}%</span>
                                    <span className="psr-ratio-counts">Klik untuk detail</span>
                                  </div>
                                  <div className="psr-mini-track">
                                    <div
                                      className={`psr-progress-bar ${
                                        row.ratio >= 80 ? 'bar-green' : row.ratio >= 50 ? 'bar-amber' : 'bar-detractor'
                                      }`}
                                      style={{ width: `${row.ratio}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                {row.surveyed} / {row.total}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-nps-pill ${belum === 0 ? 'nps-high' : 'nps-low'}`}>
                                  {belum}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-score-text ${getScoreColorClass(row.score_breakdown?.survey ?? row.ratio)}`} style={{ fontSize: '0.98rem' }}>
                                  {row.score_breakdown?.survey ?? row.ratio}
                                </span>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="psr-nested-row">
                                <td colSpan={6} style={{ padding: 0 }}>
                                  <div className="psr-nested-wrapper">
                                    <div className="psr-nested-header">
                                      <span>Rasio Survey – Tim {row.spv}</span>
                                    </div>
                                    <table className="psr-table">
                                      <thead>
                                        <tr>
                                          <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                                          <th>Nama Sales</th>
                                          <th style={{ minWidth: '180px' }}>Rasio Survey</th>
                                          <th style={{ width: '130px', textAlign: 'center' }}>Tersurvey / Total</th>
                                          <th style={{ width: '100px', textAlign: 'center' }}>Belum</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {sortBySurvey(row.sales_list || []).map((sRow, sIdx) => {
                                          const sBelum = Math.max(0, (sRow.total || 0) - (sRow.surveyed || 0))
                                          return (
                                            <tr key={sRow.sales || sIdx}>
                                              <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{sIdx + 1}</td>
                                              <td style={{ fontWeight: 700 }}>{sRow.sales}</td>
                                              <td>
                                                <div
                                                  className="psr-cell-interactive"
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    setSelectedSurveyDetails({
                                                      sales: sRow.sales,
                                                      details: sRow.detail_survey,
                                                      nps_details: sRow.detail_nps,
                                                      ssi_details: sRow.detail_ssi
                                                    })
                                                  }}
                                                >
                                                  <div className="psr-ratio-header">
                                                    <span className="psr-ratio-pct">{sRow.ratio}%</span>
                                                    <span className="psr-ratio-counts">
                                                      {sRow.surveyed}/{sRow.total}
                                                    </span>
                                                  </div>
                                                  <div className="psr-mini-track">
                                                    <div
                                                      className={`psr-progress-bar ${
                                                        sRow.ratio >= 80 ? 'bar-green' : sRow.ratio >= 50 ? 'bar-amber' : 'bar-detractor'
                                                      }`}
                                                      style={{ width: `${sRow.ratio}%` }}
                                                    />
                                                  </div>
                                                </div>
                                              </td>
                                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                                {sRow.surveyed} / {sRow.total}
                                              </td>
                                              <td style={{ textAlign: 'center', fontWeight: 700, color: sBelum === 0 ? '#047857' : '#b91c1c' }}>
                                                {sBelum}
                                              </td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Nama Sales</th>
                      <th style={{ minWidth: '220px' }}>Rasio Survey</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Tersurvey / Total</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Belum Survey</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {surveySalesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data sales yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      surveySalesList.map((salesRow, idx) => {
                        const belum = Math.max(0, (salesRow.total || 0) - (salesRow.surveyed || 0))
                        return (
                          <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                            </td>
                            <td>
                              <div className="psr-entity-name">{salesRow.sales}</div>
                              <div className="psr-entity-sub">
                                <span className="psr-red-bullet" />
                                <span>SPV: {salesRow.spvName}</span>
                              </div>
                            </td>
                            <td>
                              <div
                                className="psr-cell-interactive"
                                onClick={() =>
                                  setSelectedSurveyDetails({
                                    sales: salesRow.sales,
                                    details: salesRow.detail_survey,
                                    nps_details: salesRow.detail_nps,
                                    ssi_details: salesRow.detail_ssi
                                  })
                                }
                              >
                                <div className="psr-ratio-header">
                                  <span className="psr-ratio-pct">{salesRow.ratio}%</span>
                                  <span className="psr-ratio-counts">Klik untuk detail</span>
                                </div>
                                <div className="psr-mini-track">
                                  <div
                                    className={`psr-progress-bar ${
                                      salesRow.ratio >= 80 ? 'bar-green' : salesRow.ratio >= 50 ? 'bar-amber' : 'bar-detractor'
                                    }`}
                                    style={{ width: `${salesRow.ratio}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                              {salesRow.surveyed} / {salesRow.total}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-nps-pill ${belum === 0 ? 'nps-high' : 'nps-low'}`}>
                                {belum}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-score-text ${getScoreColorClass(salesRow.score_breakdown?.survey ?? salesRow.ratio)}`} style={{ fontSize: '0.98rem' }}>
                                {salesRow.score_breakdown?.survey ?? salesRow.ratio}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {minData > 0 && viewScope === 'spv' && unqSurveySpvList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>SPV Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Supervisor (SPV)</th>
                      <th style={{ minWidth: '200px' }}>Rasio Survey Tim</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Tersurvey / Total</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Belum Survey</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqSurveySpvList.map((row) => {
                      const spvDetails = collectSpvDetails(row)
                      const belum = Math.max(0, (row.total || 0) - (row.surveyed || 0))
                      return (
                        <tr key={row.spv}>
                          <td>
                            <div className="psr-entity-name">{row.spv}</div>
                            <div className="psr-entity-sub">
                              <span>{row.sales_list?.length || 0} Sales</span>
                            </div>
                          </td>
                          <td>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedSurveyDetails({
                                  sales: `Tim ${row.spv}`,
                                  details: spvDetails.survey,
                                  nps_details: spvDetails.nps,
                                  ssi_details: spvDetails.ssi
                                })
                              }
                            >
                              <div className="psr-ratio-header">
                                <span className="psr-ratio-pct">{row.ratio}%</span>
                                <span className="psr-ratio-counts">Klik untuk detail</span>
                              </div>
                              <div className="psr-mini-track">
                                <div className="psr-progress-bar bar-amber" style={{ width: `${row.ratio}%` }} />
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {row.surveyed} / {row.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-nps-pill ${belum === 0 ? 'nps-high' : 'nps-low'}`}>{belum}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {row.score_breakdown?.survey ?? row.ratio}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {minData > 0 && viewScope === 'sales' && unqSurveySalesList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>Sales Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Nama Sales</th>
                      <th style={{ minWidth: '200px' }}>Rasio Survey</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Tersurvey / Total</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Belum Survey</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqSurveySalesList.map((salesRow, idx) => {
                      const belum = Math.max(0, (salesRow.total || 0) - (salesRow.surveyed || 0))
                      return (
                        <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                          <td>
                            <div className="psr-entity-name">{salesRow.sales}</div>
                            <div className="psr-entity-sub">
                              <span>SPV: {salesRow.spvName}</span>
                            </div>
                          </td>
                          <td>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedSurveyDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_survey,
                                  nps_details: salesRow.detail_nps,
                                  ssi_details: salesRow.detail_ssi
                                })
                              }
                            >
                              <div className="psr-ratio-header">
                                <span className="psr-ratio-pct">{salesRow.ratio}%</span>
                                <span className="psr-ratio-counts">Klik untuk detail</span>
                              </div>
                              <div className="psr-mini-track">
                                <div className="psr-progress-bar bar-amber" style={{ width: `${salesRow.ratio}%` }} />
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {salesRow.surveyed} / {salesRow.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-nps-pill ${belum === 0 ? 'nps-high' : 'nps-low'}`}>{belum}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {salesRow.score_breakdown?.survey ?? salesRow.ratio}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --------------------------------------------------------------------
          TAB 4: NPS DETAIL
          -------------------------------------------------------------------- */}
      {activeTab === 'nps' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="psr-table-card">
            <div className="psr-table-header-bar">
              <div>
                <h3 className="psr-table-title">
                  <span className="psr-card-title-dot" />
                  <span>
                    Net Promoter Score (NPS) {viewScope === 'spv' ? 'per Tim (SPV)' : 'Semua Sales'}
                    {minData > 0 ? ` (Min. ${minData} Data)` : ''}
                  </span>
                </h3>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Target NPS: {npsTarget} · Klik Distribusi NPS untuk melihat daftar konsumen &amp; catatan survei
                </div>
              </div>
              <ScopeToggle scope={viewScope} onChange={setViewScope} />
            </div>

            {viewScope === 'spv' ? (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Supervisor (SPV)</th>
                      <th style={{ minWidth: '190px', textAlign: 'center' }}>Distribusi NPS Tim</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Responden NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {npsSpvList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data tim yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      npsSpvList.map((row, idx) => {
                        const isExpanded = expandedSpv === 'nps_' + row.spv
                        const spvDetails = collectSpvDetails(row)
                        const npsResponden = (row.promotor || 0) + (row.passiver || 0) + (row.detraktor || 0)

                        return (
                          <React.Fragment key={row.spv}>
                            <tr
                              className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                              onClick={() => setExpandedSpv(isExpanded ? null : 'nps_' + row.spv)}
                            >
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                              </td>
                              <td>
                                <div className="psr-entity-name">{row.spv}</div>
                                <div className="psr-entity-sub">
                                  <HiOutlineUserGroup size={12} />
                                  <span>{row.sales_list?.length || 0} Sales</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div
                                  className="psr-cell-interactive"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedNpsDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.nps
                                    })
                                  }}
                                >
                                  <div className="psr-dist-pills">
                                    <div className="psr-mini-pill pill-prom">
                                      <span className="psr-pill-key">Prom</span>
                                      <span className="psr-pill-val">{row.promotor}</span>
                                    </div>
                                    <div className="psr-mini-pill pill-pass">
                                      <span className="psr-pill-key">Pass</span>
                                      <span className="psr-pill-val">{row.passiver}</span>
                                    </div>
                                    <div className="psr-mini-pill pill-detr">
                                      <span className="psr-pill-key">Detr</span>
                                      <span className="psr-pill-val">{row.detraktor}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                {npsResponden} / {row.total}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-nps-pill ${getNpsPillClass(row.nps)}`}>
                                  {npsResponden > 0 ? (row.nps > 0 ? `+${row.nps}` : row.nps) : '–'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-score-text ${getScoreColorClass(row.score_breakdown?.nps ?? 0)}`} style={{ fontSize: '0.98rem' }}>
                                  {row.score_breakdown?.nps ?? 0}
                                </span>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="psr-nested-row">
                                <td colSpan={6} style={{ padding: 0 }}>
                                  <div className="psr-nested-wrapper">
                                    <div className="psr-nested-header">
                                      <span>Rincian NPS – Tim {row.spv}</span>
                                    </div>
                                    <table className="psr-table">
                                      <thead>
                                        <tr>
                                          <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                                          <th>Nama Sales</th>
                                          <th style={{ textAlign: 'center' }}>Distribusi NPS</th>
                                          <th style={{ width: '110px', textAlign: 'center' }}>Responden</th>
                                          <th style={{ width: '100px', textAlign: 'center' }}>Skor NPS</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {sortByNps(row.sales_list || []).map((sRow, sIdx) => {
                                          const sNpsCnt = (sRow.promotor || 0) + (sRow.passiver || 0) + (sRow.detraktor || 0)
                                          return (
                                            <tr key={sRow.sales || sIdx}>
                                              <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{sIdx + 1}</td>
                                              <td style={{ fontWeight: 700 }}>{sRow.sales}</td>
                                              <td style={{ textAlign: 'center' }}>
                                                <div
                                                  className="psr-cell-interactive"
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    setSelectedNpsDetails({
                                                      sales: sRow.sales,
                                                      details: sRow.detail_nps
                                                    })
                                                  }}
                                                >
                                                  <div className="psr-dist-pills">
                                                    <div className="psr-mini-pill pill-prom">
                                                      <span className="psr-pill-key">P:</span>
                                                      <span className="psr-pill-val">{sRow.promotor}</span>
                                                    </div>
                                                    <div className="psr-mini-pill pill-pass">
                                                      <span className="psr-pill-key">A:</span>
                                                      <span className="psr-pill-val">{sRow.passiver}</span>
                                                    </div>
                                                    <div className="psr-mini-pill pill-detr">
                                                      <span className="psr-pill-key">D:</span>
                                                      <span className="psr-pill-val">{sRow.detraktor}</span>
                                                    </div>
                                                  </div>
                                                </div>
                                              </td>
                                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                                {sNpsCnt} / {sRow.total}
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                <span className={`psr-nps-pill ${getNpsPillClass(sRow.nps)}`} style={{ fontSize: '0.75rem', padding: '0.2rem 0.55rem' }}>
                                                  {sNpsCnt > 0 ? (sRow.nps > 0 ? `+${sRow.nps}` : sRow.nps) : '–'}
                                                </span>
                                              </td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Nama Sales</th>
                      <th style={{ minWidth: '190px', textAlign: 'center' }}>Distribusi NPS</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Responden NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {npsSalesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data sales yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      npsSalesList.map((salesRow, idx) => {
                        const npsResponden = (salesRow.promotor || 0) + (salesRow.passiver || 0) + (salesRow.detraktor || 0)
                        return (
                          <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                            </td>
                            <td>
                              <div className="psr-entity-name">{salesRow.sales}</div>
                              <div className="psr-entity-sub">
                                <span className="psr-red-bullet" />
                                <span>SPV: {salesRow.spvName}</span>
                              </div>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div
                                className="psr-cell-interactive"
                                onClick={() =>
                                  setSelectedNpsDetails({
                                    sales: salesRow.sales,
                                    details: salesRow.detail_nps
                                  })
                                }
                              >
                                <div className="psr-dist-pills">
                                  <div className="psr-mini-pill pill-prom">
                                    <span className="psr-pill-key">Prom</span>
                                    <span className="psr-pill-val">{salesRow.promotor}</span>
                                  </div>
                                  <div className="psr-mini-pill pill-pass">
                                    <span className="psr-pill-key">Pass</span>
                                    <span className="psr-pill-val">{salesRow.passiver}</span>
                                  </div>
                                  <div className="psr-mini-pill pill-detr">
                                    <span className="psr-pill-key">Detr</span>
                                    <span className="psr-pill-val">{salesRow.detraktor}</span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                              {npsResponden} / {salesRow.total}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-nps-pill ${getNpsPillClass(salesRow.nps)}`}>
                                {npsResponden > 0 ? (salesRow.nps > 0 ? `+${salesRow.nps}` : salesRow.nps) : '–'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-score-text ${getScoreColorClass(salesRow.score_breakdown?.nps ?? 0)}`} style={{ fontSize: '0.98rem' }}>
                                {salesRow.score_breakdown?.nps ?? 0}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {minData > 0 && viewScope === 'spv' && unqNpsSpvList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>SPV Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Supervisor (SPV)</th>
                      <th style={{ minWidth: '190px', textAlign: 'center' }}>Distribusi NPS Tim</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Responden NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqNpsSpvList.map((row) => {
                      const spvDetails = collectSpvDetails(row)
                      const npsResponden = (row.promotor || 0) + (row.passiver || 0) + (row.detraktor || 0)
                      return (
                        <tr key={row.spv}>
                          <td>
                            <div className="psr-entity-name">{row.spv}</div>
                            <div className="psr-entity-sub">
                              <span>{row.sales_list?.length || 0} Sales</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedNpsDetails({
                                  sales: `Tim ${row.spv}`,
                                  details: spvDetails.nps
                                })
                              }
                            >
                              <div className="psr-dist-pills">
                                <div className="psr-mini-pill pill-prom">
                                  <span className="psr-pill-key">Prom</span>
                                  <span className="psr-pill-val">{row.promotor}</span>
                                </div>
                                <div className="psr-mini-pill pill-pass">
                                  <span className="psr-pill-key">Pass</span>
                                  <span className="psr-pill-val">{row.passiver}</span>
                                </div>
                                <div className="psr-mini-pill pill-detr">
                                  <span className="psr-pill-key">Detr</span>
                                  <span className="psr-pill-val">{row.detraktor}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {npsResponden} / {row.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-nps-pill ${getNpsPillClass(row.nps)}`}>
                              {npsResponden > 0 ? (row.nps > 0 ? `+${row.nps}` : row.nps) : '–'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {row.score_breakdown?.nps ?? 0}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {minData > 0 && viewScope === 'sales' && unqNpsSalesList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>Sales Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Nama Sales</th>
                      <th style={{ minWidth: '190px', textAlign: 'center' }}>Distribusi NPS</th>
                      <th style={{ width: '120px', textAlign: 'center' }}>Responden NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor NPS</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqNpsSalesList.map((salesRow, idx) => {
                      const npsResponden = (salesRow.promotor || 0) + (salesRow.passiver || 0) + (salesRow.detraktor || 0)
                      return (
                        <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                          <td>
                            <div className="psr-entity-name">{salesRow.sales}</div>
                            <div className="psr-entity-sub">
                              <span>SPV: {salesRow.spvName}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div
                              className="psr-cell-interactive"
                              onClick={() =>
                                setSelectedNpsDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_nps
                                })
                              }
                            >
                              <div className="psr-dist-pills">
                                <div className="psr-mini-pill pill-prom">
                                  <span className="psr-pill-key">Prom</span>
                                  <span className="psr-pill-val">{salesRow.promotor}</span>
                                </div>
                                <div className="psr-mini-pill pill-pass">
                                  <span className="psr-pill-key">Pass</span>
                                  <span className="psr-pill-val">{salesRow.passiver}</span>
                                </div>
                                <div className="psr-mini-pill pill-detr">
                                  <span className="psr-pill-key">Detr</span>
                                  <span className="psr-pill-val">{salesRow.detraktor}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {npsResponden} / {salesRow.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`psr-nps-pill ${getNpsPillClass(salesRow.nps)}`}>
                              {npsResponden > 0 ? (salesRow.nps > 0 ? `+${salesRow.nps}` : salesRow.nps) : '–'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {salesRow.score_breakdown?.nps ?? 0}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --------------------------------------------------------------------
          TAB 5: SSI DETAIL
          -------------------------------------------------------------------- */}
      {activeTab === 'ssi' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="psr-table-card">
            <div className="psr-table-header-bar">
              <div>
                <h3 className="psr-table-title">
                  <span className="psr-card-title-dot" />
                  <span>
                    Sales Satisfaction Index (SSI) {viewScope === 'spv' ? 'per Tim (SPV)' : 'Semua Sales'}
                    {minData > 0 ? ` (Min. ${minData} Data)` : ''}
                  </span>
                </h3>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Target SSI: {ssiTarget} · Klik Skor SSI untuk melihat rincian faktor tiap konsumen
                </div>
              </div>
              <ScopeToggle scope={viewScope} onChange={setViewScope} />
            </div>

            {viewScope === 'spv' ? (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Supervisor (SPV)</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Selisih Target</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Responden SSI</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ssiSpvList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data tim yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      ssiSpvList.map((row, idx) => {
                        const isExpanded = expandedSpv === 'ssi_' + row.spv
                        const spvDetails = collectSpvDetails(row)
                        const hasSsi = row.ssi_score !== null && row.ssi_score !== undefined
                        const diff = hasSsi ? Math.round((Number(row.ssi_score) - ssiTarget) * 10) / 10 : null

                        return (
                          <React.Fragment key={row.spv}>
                            <tr
                              className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                              onClick={() => setExpandedSpv(isExpanded ? null : 'ssi_' + row.spv)}
                            >
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                              </td>
                              <td>
                                <div className="psr-entity-name">{row.spv}</div>
                                <div className="psr-entity-sub">
                                  <HiOutlineUserGroup size={12} />
                                  <span>{row.sales_list?.length || 0} Sales</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <SsiScoreCell
                                  ssiScore={row.ssi_score}
                                  ssiCount={row.ssi_count}
                                  ssiTarget={ssiTarget}
                                  onClick={() =>
                                    setSelectedSsiDetails({
                                      sales: `Tim ${row.spv}`,
                                      details: spvDetails.ssi
                                    })
                                  }
                                />
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                {diff !== null ? (
                                  <span className={`psr-delta-chip ${diff >= 0 ? 'is-up' : 'is-down'}`}>
                                    {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                                  </span>
                                ) : (
                                  <span className="psr-delta-chip is-empty">–</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                {row.ssi_count} / {row.total}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-score-text ${getScoreColorClass(row.score_breakdown?.ssi ?? 0)}`} style={{ fontSize: '0.98rem' }}>
                                  {row.score_breakdown?.ssi ?? 0}
                                </span>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="psr-nested-row">
                                <td colSpan={6} style={{ padding: 0 }}>
                                  <div className="psr-nested-wrapper">
                                    <div className="psr-nested-header">
                                      <span>Rincian SSI – Tim {row.spv}</span>
                                    </div>
                                    <table className="psr-table">
                                      <thead>
                                        <tr>
                                          <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                                          <th>Nama Sales</th>
                                          <th style={{ width: '120px', textAlign: 'center' }}>Skor SSI</th>
                                          <th style={{ width: '120px', textAlign: 'center' }}>Selisih Target</th>
                                          <th style={{ width: '110px', textAlign: 'center' }}>Responden</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {sortBySsi(row.sales_list || []).map((sRow, sIdx) => {
                                          const sHasSsi = sRow.ssi_score !== null && sRow.ssi_score !== undefined
                                          const sDiff = sHasSsi ? Math.round((Number(sRow.ssi_score) - ssiTarget) * 10) / 10 : null
                                          return (
                                            <tr key={sRow.sales || sIdx}>
                                              <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{sIdx + 1}</td>
                                              <td style={{ fontWeight: 700 }}>{sRow.sales}</td>
                                              <td style={{ textAlign: 'center' }}>
                                                <SsiScoreCell
                                                  ssiScore={sRow.ssi_score}
                                                  ssiCount={sRow.ssi_count}
                                                  ssiTarget={ssiTarget}
                                                  compact
                                                  onClick={() =>
                                                    setSelectedSsiDetails({
                                                      sales: sRow.sales,
                                                      details: sRow.detail_ssi
                                                    })
                                                  }
                                                />
                                              </td>
                                              <td style={{ textAlign: 'center' }}>
                                                {sDiff !== null ? (
                                                  <span className={`psr-delta-chip ${sDiff >= 0 ? 'is-up' : 'is-down'}`}>
                                                    {sDiff >= 0 ? `+${sDiff.toFixed(1)}` : sDiff.toFixed(1)}
                                                  </span>
                                                ) : (
                                                  <span className="psr-delta-chip is-empty">–</span>
                                                )}
                                              </td>
                                              <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                                {sRow.ssi_count} / {sRow.total}
                                              </td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th style={{ minWidth: '180px' }}>Nama Sales</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Selisih Target</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Responden SSI</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ssiSalesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="psr-empty-state">
                          Tidak ada data sales yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      ssiSalesList.map((salesRow, idx) => {
                        const hasSsi = salesRow.ssi_score !== null && salesRow.ssi_score !== undefined
                        const diff = hasSsi ? Math.round((Number(salesRow.ssi_score) - ssiTarget) * 10) / 10 : null
                        return (
                          <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-rank-badge ${getRankBadgeClass(idx)}`}>{idx + 1}</span>
                            </td>
                            <td>
                              <div className="psr-entity-name">{salesRow.sales}</div>
                              <div className="psr-entity-sub">
                                <span className="psr-red-bullet" />
                                <span>SPV: {salesRow.spvName}</span>
                              </div>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <SsiScoreCell
                                ssiScore={salesRow.ssi_score}
                                ssiCount={salesRow.ssi_count}
                                ssiTarget={ssiTarget}
                                onClick={() =>
                                  setSelectedSsiDetails({
                                    sales: salesRow.sales,
                                    details: salesRow.detail_ssi
                                  })
                                }
                              />
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {diff !== null ? (
                                <span className={`psr-delta-chip ${diff >= 0 ? 'is-up' : 'is-down'}`}>
                                  {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                                </span>
                              ) : (
                                <span className="psr-delta-chip is-empty">–</span>
                              )}
                            </td>
                            <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                              {salesRow.ssi_count} / {salesRow.total}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`psr-score-text ${getScoreColorClass(salesRow.score_breakdown?.ssi ?? 0)}`} style={{ fontSize: '0.98rem' }}>
                                {salesRow.score_breakdown?.ssi ?? 0}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {minData > 0 && viewScope === 'spv' && unqSsiSpvList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>SPV Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Supervisor (SPV)</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Selisih Target</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Responden SSI</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqSsiSpvList.map((row) => {
                      const spvDetails = collectSpvDetails(row)
                      const hasSsi = row.ssi_score !== null && row.ssi_score !== undefined
                      const diff = hasSsi ? Math.round((Number(row.ssi_score) - ssiTarget) * 10) / 10 : null
                      return (
                        <tr key={row.spv}>
                          <td>
                            <div className="psr-entity-name">{row.spv}</div>
                            <div className="psr-entity-sub">
                              <span>{row.sales_list?.length || 0} Sales</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <SsiScoreCell
                              ssiScore={row.ssi_score}
                              ssiCount={row.ssi_count}
                              ssiTarget={ssiTarget}
                              compact
                              onClick={() =>
                                setSelectedSsiDetails({
                                  sales: `Tim ${row.spv}`,
                                  details: spvDetails.ssi
                                })
                              }
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {diff !== null ? (
                              <span className={`psr-delta-chip ${diff >= 0 ? 'is-up' : 'is-down'}`}>
                                {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                              </span>
                            ) : (
                              <span className="psr-delta-chip is-empty">–</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {row.ssi_count} / {row.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {row.score_breakdown?.ssi ?? 0}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {minData > 0 && viewScope === 'sales' && unqSsiSalesList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>Sales Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Nama Sales</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Skor SSI</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Selisih Target</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Responden SSI</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Skor Parameter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqSsiSalesList.map((salesRow, idx) => {
                      const hasSsi = salesRow.ssi_score !== null && salesRow.ssi_score !== undefined
                      const diff = hasSsi ? Math.round((Number(salesRow.ssi_score) - ssiTarget) * 10) / 10 : null
                      return (
                        <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                          <td>
                            <div className="psr-entity-name">{salesRow.sales}</div>
                            <div className="psr-entity-sub">
                              <span>SPV: {salesRow.spvName}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <SsiScoreCell
                              ssiScore={salesRow.ssi_score}
                              ssiCount={salesRow.ssi_count}
                              ssiTarget={ssiTarget}
                              compact
                              onClick={() =>
                                setSelectedSsiDetails({
                                  sales: salesRow.sales,
                                  details: salesRow.detail_ssi
                                })
                              }
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {diff !== null ? (
                              <span className={`psr-delta-chip ${diff >= 0 ? 'is-up' : 'is-down'}`}>
                                {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}
                              </span>
                            ) : (
                              <span className="psr-delta-chip is-empty">–</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                            {salesRow.ssi_count} / {salesRow.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="psr-score-text score-amber" style={{ fontSize: '0.98rem' }}>
                              {salesRow.score_breakdown?.ssi ?? 0}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --------------------------------------------------------------------
          TAB 6: WARRANTY TIME
          -------------------------------------------------------------------- */}
      {activeTab === 'warranty' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="psr-table-card">
            <div className="psr-table-header-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <h3 className="psr-table-title">
                  <span className="psr-card-title-dot" />
                  <span>
                    Rata-rata Waktu Warranty {viewScope === 'spv' ? 'per Tim' : 'Semua Sales'}
                    {minData > 0 ? ` (Min. ${minData} Data)` : ''}
                  </span>
                </h3>
              </div>

              <ScopeToggle scope={viewScope} onChange={setViewScope} />
            </div>

            {viewScope === 'spv' ? (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: '200px' }}>Supervisor (SPV)</th>
                      <th style={{ width: '150px', textAlign: 'center' }}>Rata-rata Waktu</th>
                      <th style={{ width: '180px', textAlign: 'center' }}>Status Konsumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warrantySpvList.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="psr-empty-state">
                          Tidak ada data tim yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      warrantySpvList.map((row) => {
                          const isExpanded = expandedSpv === 'wq_' + row.spv
                          const daysClass = getWarrantyDaysClass(row.avg_warranty)

                          return (
                            <React.Fragment key={row.spv}>
                              <tr
                                className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                                onClick={() => setExpandedSpv(isExpanded ? null : 'wq_' + row.spv)}
                              >
                                <td>
                                  <div className="psr-entity-name">{row.spv}</div>
                                  <div className="psr-entity-sub">
                                    <HiOutlineUserGroup size={12} />
                                    <span>{row.sales_list?.length || 0} Sales</span>
                                  </div>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <span className={`psr-warranty-days ${daysClass}`}>
                                    {row.avg_warranty}{' '}
                                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                                      Hari
                                    </span>
                                  </span>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <div
                                    className="psr-cell-interactive"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSelectedWarrantyDetails({
                                        title: `Tim ${row.spv}`,
                                        details: row.detail_warranty
                                      })
                                    }}
                                  >
                                    <div className="psr-warranty-badge-pair">
                                      <div
                                        className={`psr-w-box ${
                                          row.pdi_count === 0 ? 'w-box-success' : 'w-box-danger'
                                        }`}
                                      >
                                        <span className="psr-pill-key">Belum</span>
                                        <span className="psr-pill-val">{row.pdi_count}</span>
                                      </div>
                                      <span style={{ color: '#cbd5e1', fontWeight: 800 }}>/</span>
                                      <div className="psr-w-box w-box-total">
                                        <span className="psr-pill-key">Total</span>
                                        <span className="psr-pill-val">{row.warranty_count}</span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr className="psr-nested-row">
                                  <td colSpan={3} style={{ padding: 0 }}>
                                    <div className="psr-nested-wrapper">
                                      <div className="psr-nested-header">
                                        <span>Rata-rata Waktu Warranty – Tim {row.spv}</span>
                                      </div>
                                      <table className="psr-table">
                                        <thead>
                                          <tr>
                                            <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                                            <th>Nama Sales</th>
                                            <th style={{ width: '140px', textAlign: 'center' }}>Rata-rata Waktu</th>
                                            <th style={{ width: '160px', textAlign: 'center' }}>Status Konsumen</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {[...(row.sales_list || [])]
                                            .sort((a, b) => a.avg_warranty - b.avg_warranty)
                                            .map((sRow, sIdx) => (
                                              <tr key={sRow.sales || sIdx}>
                                                <td style={{ textAlign: 'center', color: '#94a3b8' }}>{sIdx + 1}</td>
                                                <td style={{ fontWeight: 700 }}>{sRow.sales}</td>
                                                <td style={{ textAlign: 'center' }}>
                                                  <span
                                                    className={`psr-warranty-days ${getWarrantyDaysClass(sRow.avg_warranty)}`}
                                                    style={{ fontSize: '0.95rem' }}
                                                  >
                                                    {sRow.avg_warranty} Hari
                                                  </span>
                                                </td>
                                                <td style={{ textAlign: 'center' }}>
                                                  <div
                                                    className="psr-cell-interactive"
                                                    onClick={(e) => {
                                                      e.stopPropagation()
                                                      setSelectedWarrantyDetails({
                                                        title: `Sales ${sRow.sales}`,
                                                        details: sRow.detail_warranty
                                                      })
                                                    }}
                                                  >
                                                    <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>
                                                      {sRow.pdi_count} / {sRow.warranty_count}
                                                    </span>
                                                  </div>
                                                </td>
                                              </tr>
                                            ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          )
                        })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                      <th>Nama Sales</th>
                      <th style={{ width: '160px', textAlign: 'center' }}>Rata-rata Waktu</th>
                      <th style={{ width: '180px', textAlign: 'center' }}>Status Konsumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warrantySalesList.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="psr-empty-state">
                          Tidak ada data sales yang memenuhi kriteria.
                        </td>
                      </tr>
                    ) : (
                      warrantySalesList.map((salesRow, idx) => {
                          const daysClass = getWarrantyDaysClass(salesRow.avg_warranty)
                          return (
                            <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                              <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>
                                {idx + 1}
                              </td>
                              <td>
                                <div className="psr-entity-name">{salesRow.sales}</div>
                                <div className="psr-entity-sub">
                                  <span className="psr-red-bullet" />
                                  <span>SPV: {salesRow.spvName}</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`psr-warranty-days ${daysClass}`}>
                                  {salesRow.avg_warranty}{' '}
                                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Hari</span>
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div
                                  className="psr-cell-interactive"
                                  onClick={() =>
                                    setSelectedWarrantyDetails({
                                      title: `Sales ${salesRow.sales}`,
                                      details: salesRow.detail_warranty
                                    })
                                  }
                                >
                                  <div className="psr-warranty-badge-pair">
                                    <div
                                      className={`psr-w-box ${
                                        salesRow.pdi_count === 0 ? 'w-box-success' : 'w-box-danger'
                                      }`}
                                    >
                                      <span className="psr-pill-key">Belum</span>
                                      <span className="psr-pill-val">{salesRow.pdi_count}</span>
                                    </div>
                                    <span style={{ color: '#cbd5e1', fontWeight: 800 }}>/</span>
                                    <div className="psr-w-box w-box-total">
                                      <span className="psr-pill-key">Total</span>
                                      <span className="psr-pill-val">{salesRow.warranty_count}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {minData > 0 && viewScope === 'spv' && unqWarrantySpvList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>SPV Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: '200px' }}>Supervisor (SPV)</th>
                      <th style={{ width: '150px', textAlign: 'center' }}>Rata-rata Waktu</th>
                      <th style={{ width: '180px', textAlign: 'center' }}>Status Konsumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqWarrantySpvList.map((row) => (
                      <tr key={row.spv}>
                        <td>
                          <div className="psr-entity-name">{row.spv}</div>
                          <div className="psr-entity-sub">
                            <span>{row.sales_list?.length || 0} Sales</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`psr-warranty-days ${getWarrantyDaysClass(row.avg_warranty)}`}>
                            {row.avg_warranty}{' '}
                            <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Hari</span>
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div
                            className="psr-cell-interactive"
                            onClick={() =>
                              setSelectedWarrantyDetails({
                                title: `Tim ${row.spv}`,
                                details: row.detail_warranty
                              })
                            }
                          >
                            <div className="psr-warranty-badge-pair">
                              <div className={`psr-w-box ${row.pdi_count === 0 ? 'w-box-success' : 'w-box-danger'}`}>
                                <span className="psr-pill-key">Belum</span>
                                <span className="psr-pill-val">{row.pdi_count}</span>
                              </div>
                              <span style={{ color: '#cbd5e1', fontWeight: 800 }}>/</span>
                              <div className="psr-w-box w-box-total">
                                <span className="psr-pill-key">Total</span>
                                <span className="psr-pill-val">{row.warranty_count}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {minData > 0 && viewScope === 'sales' && unqWarrantySalesList.length > 0 && (
            <div className="psr-table-card" style={{ opacity: 0.85 }}>
              <div className="psr-table-header-bar">
                <h3 className="psr-table-title is-unqualified">
                  <span>Sales Kurang dari {minData} Data</span>
                </h3>
              </div>
              <div className="psr-table-responsive">
                <table className="psr-table">
                  <thead>
                    <tr>
                      <th>Nama Sales</th>
                      <th style={{ width: '160px', textAlign: 'center' }}>Rata-rata Waktu</th>
                      <th style={{ width: '180px', textAlign: 'center' }}>Status Konsumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unqWarrantySalesList.map((salesRow, idx) => (
                      <tr key={`${salesRow.spvName}-${salesRow.sales}-${idx}`}>
                        <td>
                          <div className="psr-entity-name">{salesRow.sales}</div>
                          <div className="psr-entity-sub">
                            <span>SPV: {salesRow.spvName}</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`psr-warranty-days ${getWarrantyDaysClass(salesRow.avg_warranty)}`}>
                            {salesRow.avg_warranty}{' '}
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Hari</span>
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div
                            className="psr-cell-interactive"
                            onClick={() =>
                              setSelectedWarrantyDetails({
                                title: `Sales ${salesRow.sales}`,
                                details: salesRow.detail_warranty
                              })
                            }
                          >
                            <div className="psr-warranty-badge-pair">
                              <div
                                className={`psr-w-box ${
                                  salesRow.pdi_count === 0 ? 'w-box-success' : 'w-box-danger'
                                }`}
                              >
                                <span className="psr-pill-key">Belum</span>
                                <span className="psr-pill-val">{salesRow.pdi_count}</span>
                              </div>
                              <span style={{ color: '#cbd5e1', fontWeight: 800 }}>/</span>
                              <div className="psr-w-box w-box-total">
                                <span className="psr-pill-key">Total</span>
                                <span className="psr-pill-val">{salesRow.warranty_count}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --------------------------------------------------------------------
          MODAL 1: DAFTAR SEMUA TIM & SALES (showAllSpvModal)
          -------------------------------------------------------------------- */}
      {showAllSpvModal && (
        <div className="psr-modal-backdrop" onClick={() => setShowAllSpvModal(false)}>
          <div className="psr-modal-panel is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="psr-modal-header">
              <div>
                <h3 className="psr-modal-title">Daftar Semua Tim &amp; Sales</h3>
                <p className="psr-modal-subtitle">
                  Struktur seluruh Supervisor dan Sales pada periode {startDate} s/d {endDate}
                </p>
              </div>
              <button
                type="button"
                className="psr-modal-close-btn"
                onClick={() => setShowAllSpvModal(false)}
                aria-label="Tutup modal"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="psr-modal-body">
              {spvData.length === 0 ? (
                <div className="psr-empty-state">Belum ada data tim pada periode ini.</div>
              ) : (
                <div className="psr-spv-modal-grid">
                  {spvData.map((spv) => (
                    <div key={spv.spv} className="psr-spv-card">
                      <div className="psr-spv-card-top">
                        <div className="psr-spv-card-name">
                          <span className="psr-red-bullet" />
                          <span>SPV: {spv.spv}</span>
                        </div>
                        <span className="psr-spv-sales-badge">
                          {spv.sales_list?.length || 0} Sales · Skor {spv.skor}
                        </span>
                      </div>

                      <div className="psr-spv-sales-list">
                        {spv.sales_list?.map((sRow, sIdx) => (
                          <div key={sRow.sales || sIdx} className="psr-spv-sales-row">
                            <span style={{ fontWeight: 600, color: '#334155' }}>
                              {sIdx + 1}. {sRow.sales}
                            </span>
                            <span
                              className={`psr-score-text ${getScoreColorClass(sRow.skor)}`}
                              style={{ fontSize: '0.85rem' }}
                            >
                              Skor: {sRow.skor}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------
          MODAL 2: DETAIL STATUS SURVEY (selectedSurveyDetails)
          -------------------------------------------------------------------- */}
      {selectedSurveyDetails && (
        <div className="psr-modal-backdrop" onClick={() => setSelectedSurveyDetails(null)}>
          <div className="psr-modal-panel is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="psr-modal-header">
              <div>
                <h3 className="psr-modal-title">Detail Status Survey Konsumen</h3>
                <p className="psr-modal-subtitle">
                  Entitas: <strong>{selectedSurveyDetails.sales}</strong>
                </p>
              </div>
              <button
                type="button"
                className="psr-modal-close-btn"
                onClick={() => setSelectedSurveyDetails(null)}
                aria-label="Tutup modal"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="psr-modal-body">
              <table className="psr-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                    <th>Nama Konsumen</th>
                    <th>Kendaraan &amp; Rangka</th>
                    <th style={{ textAlign: 'center' }}>Status Survey</th>
                    <th style={{ textAlign: 'center' }}>NPS</th>
                    <th style={{ textAlign: 'center' }}>SSI</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSurveyDetails.details && selectedSurveyDetails.details.length > 0 ? (
                    selectedSurveyDetails.details.map((item, idx) => {
                      const normRangka = String(item.rangka || '').trim().toUpperCase()
                      const npsItem = selectedSurveyDetails.nps_details?.find(
                        (n) => String(n.rangka || '').trim().toUpperCase() === normRangka
                      )
                      const ssiItem = selectedSurveyDetails.ssi_details?.find(
                        (s) => String(s.rangka || '').trim().toUpperCase() === normRangka
                      )

                      return (
                        <tr key={`${item.rangka}-${idx}`}>
                          <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>
                          <td style={{ fontWeight: 700, color: '#0f172a' }}>{item.nama}</td>
                          <td>
                            <div style={{ fontWeight: 600, color: '#334155' }}>{item.kendaraan}</div>
                            <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', color: '#94a3b8' }}>
                              {item.rangka}
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <span
                                className={`psr-nps-pill ${
                                  item.status_survey === 'Sudah' ? 'nps-high' : 'nps-mid'
                                }`}
                                style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', marginBottom: '0.2rem' }}
                              >
                                {item.status_survey}
                              </span>
                              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b' }}>
                                {item.status_detail}
                              </span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {npsItem ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <span
                                  className={`psr-nps-pill ${
                                    npsItem.kategori === 'promotor'
                                      ? 'nps-high'
                                      : npsItem.kategori === 'passive'
                                      ? 'nps-mid'
                                      : 'nps-low'
                                  }`}
                                  style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', textTransform: 'capitalize' }}
                                >
                                  {npsItem.kategori}
                                </span>
                                {npsItem.score !== null && (
                                  <span style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                                    Skor: {npsItem.score}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: '#cbd5e1' }}>–</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {ssiItem ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <span className={`psr-ssi-pill is-compact ${getSsiPillClass(ssiItem.avg_score, ssiTarget)}`}>
                                  {Number(ssiItem.avg_score).toFixed(1)}
                                </span>
                                <span style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                                  {ssiItem.factor_count} faktor
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: '#cbd5e1' }}>–</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="psr-empty-state">
                        Belum ada detail data survey untuk pilihan ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------
          MODAL 3: DETAIL SIMPLE NPS (selectedNpsDetails)
          -------------------------------------------------------------------- */}
      {selectedNpsDetails && (
        <div className="psr-modal-backdrop" onClick={() => setSelectedNpsDetails(null)}>
          <div className="psr-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="psr-modal-header">
              <div>
                <h3 className="psr-modal-title">Detail Net Promoter Score (NPS)</h3>
                <p className="psr-modal-subtitle">
                  Entitas: <strong>{selectedNpsDetails.sales}</strong>
                </p>
              </div>
              <button
                type="button"
                className="psr-modal-close-btn"
                onClick={() => setSelectedNpsDetails(null)}
                aria-label="Tutup modal"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="psr-modal-body">
              <table className="psr-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                    <th>Nama Konsumen</th>
                    <th>Kendaraan &amp; Rangka</th>
                    <th style={{ width: '80px', textAlign: 'center' }}>Skor</th>
                    <th style={{ width: '120px', textAlign: 'center' }}>Kategori</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedNpsDetails.details && selectedNpsDetails.details.length > 0 ? (
                    selectedNpsDetails.details.map((item, idx) => (
                      <tr key={`${item.rangka}-${idx}`}>
                        <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>{item.nama}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>{item.kendaraan}</div>
                          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', color: '#94a3b8' }}>
                            {item.rangka}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {item.score !== null ? (
                            <div className="psr-tooltip-container">
                              <span
                                style={{
                                  fontFamily: 'JetBrains Mono, monospace',
                                  fontWeight: 800,
                                  fontSize: '0.95rem',
                                  borderBottom: item.note ? '1px dashed #94a3b8' : 'none'
                                }}
                              >
                                {item.score}
                              </span>
                              {item.note && (
                                <div className="psr-tooltip-box">
                                  <div className="psr-tooltip-header">Catatan Survey</div>
                                  <div>&ldquo;{item.note}&rdquo;</div>
                                </div>
                              )}
                            </div>
                          ) : (
                            '–'
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            className={`psr-nps-pill ${
                              item.kategori === 'promotor'
                                ? 'nps-high'
                                : item.kategori === 'passive'
                                ? 'nps-mid'
                                : 'nps-low'
                            }`}
                            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', textTransform: 'capitalize' }}
                          >
                            {item.kategori}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="psr-empty-state">
                        Belum ada data NPS konsumen.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------
          MODAL 4: DETAIL WARRANTY CONSUMER (selectedWarrantyDetails)
          -------------------------------------------------------------------- */}
      {selectedWarrantyDetails && (
        <div className="psr-modal-backdrop" onClick={() => setSelectedWarrantyDetails(null)}>
          <div className="psr-modal-panel is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="psr-modal-header">
              <div>
                <h3 className="psr-modal-title">Detail Konsumen &amp; Waktu Warranty</h3>
                <p className="psr-modal-subtitle">{selectedWarrantyDetails.title}</p>
              </div>
              <button
                type="button"
                className="psr-modal-close-btn"
                onClick={() => setSelectedWarrantyDetails(null)}
                aria-label="Tutup modal"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="psr-modal-body">
              <table className="psr-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                    <th>Nama Konsumen</th>
                    <th>Kendaraan &amp; Rangka</th>
                    <th style={{ textAlign: 'center' }}>Tgl PDI</th>
                    <th style={{ textAlign: 'center' }}>Tgl PKT / Update</th>
                    <th style={{ textAlign: 'center' }}>Selisih Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedWarrantyDetails.details && selectedWarrantyDetails.details.length > 0 ? (
                    selectedWarrantyDetails.details.map((item, idx) => (
                      <tr key={`${item.rangka}-${idx}`}>
                        <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>{item.nama}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>{item.kendaraan}</div>
                          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', color: '#94a3b8' }}>
                            {item.rangka}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', fontSize: '0.78rem', color: '#64748b' }}>
                          {item.pdi_date && item.pdi_date !== '0000-00-00'
                            ? item.pdi_date.substring(0, 10)
                            : '–'}
                        </td>
                        <td style={{ textAlign: 'center', fontSize: '0.78rem' }}>
                          {item.status === 'PDI' ? (
                            <span style={{ color: '#E3000C', fontWeight: 700 }}>Belum Warranty</span>
                          ) : item.wa_date && item.wa_date !== '0000-00-00' ? (
                            <span style={{ color: '#334155' }}>{item.wa_date.substring(0, 10)}</span>
                          ) : (
                            '–'
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            className={`psr-nps-pill ${
                              item.status === 'PDI'
                                ? 'nps-low'
                                : item.days <= 3
                                ? 'nps-high'
                                : item.days <= 7
                                ? 'nps-mid'
                                : 'nps-low'
                            }`}
                            style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }}
                          >
                            {item.days} Hari
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="psr-empty-state">
                        Belum ada data detail konsumen warranty.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------
          MODAL 5: DETAIL SSI KONSUMEN (selectedSsiDetails)
          -------------------------------------------------------------------- */}
      {selectedSsiDetails && (
        <div className="psr-modal-backdrop" onClick={() => setSelectedSsiDetails(null)}>
          <div className="psr-modal-panel is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="psr-modal-header">
              <div>
                <h3 className="psr-modal-title">Detail Sales Satisfaction Index (SSI)</h3>
                <p className="psr-modal-subtitle">
                  Entitas: <strong>{selectedSsiDetails.sales}</strong> (Target {ssiTarget})
                </p>
              </div>
              <button
                type="button"
                className="psr-modal-close-btn"
                onClick={() => setSelectedSsiDetails(null)}
                aria-label="Tutup modal"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="psr-modal-body">
              <table className="psr-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                    <th>Nama Konsumen</th>
                    <th>Kendaraan &amp; Rangka</th>
                    <th style={{ width: '100px', textAlign: 'center' }}>Avg SSI</th>
                    <th>Rincian Faktor</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSsiDetails.details && selectedSsiDetails.details.length > 0 ? (
                    selectedSsiDetails.details.map((item, idx) => (
                      <tr key={`${item.rangka}-${idx}`}>
                        <td style={{ textAlign: 'center', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>{item.nama}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>{item.kendaraan}</div>
                          <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', color: '#94a3b8' }}>
                            {item.rangka}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`psr-ssi-pill ${getSsiPillClass(item.avg_score, ssiTarget)}`}>
                            {item.avg_score !== null && item.avg_score !== undefined
                              ? Number(item.avg_score).toFixed(1)
                              : '–'}
                          </span>
                        </td>
                        <td>
                          <div className="psr-ssi-factor-list">
                            {item.factors?.map((f, fIdx) => (
                              <span
                                key={`${f.faktor}-${fIdx}`}
                                className={`psr-ssi-factor-chip ${getSsiPillClass(f.score, ssiTarget)}`}
                                title={f.note ? `Catatan: ${f.note}` : f.faktor}
                              >
                                <span className="psr-ssi-factor-name">{f.faktor}</span>
                                <strong>{f.score !== null && f.score !== undefined ? f.score : '–'}</strong>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="psr-empty-state">
                        Belum ada data SSI konsumen untuk pilihan ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
