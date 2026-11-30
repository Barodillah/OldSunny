import { useState, useMemo, useRef, useEffect } from 'react'
import { HiOutlineArrowUp, HiOutlineArrowDown } from 'react-icons/hi2'
import { NPS_TARGET, formatYearMonthShort, formatYearMonthLong } from '../../utils/npsSsiHelper.js'

function getMonthNpsMetrics(item) {
  if (!item) return { denom: 0, pPct: 0, aPct: 0, dPct: 0, npsScore: null, clampedNps: 0 }
  const promoters = Number(item.promoters || 0)
  const passives = Number(item.passives || 0)
  const detractors = Number(item.detractors || 0)
  const denom = promoters + passives + detractors
  if (denom <= 0) {
    return { denom: 0, pPct: 0, aPct: 0, dPct: 0, npsScore: null, clampedNps: 0 }
  }
  const pPct = Math.round((promoters / denom) * 100)
  const aPct = Math.round((passives / denom) * 100)
  const dPct = Math.max(0, 100 - pPct - aPct)
  const npsScore =
    item.nps_score !== null && item.nps_score !== undefined
      ? Math.round(Number(item.nps_score))
      : Math.round(((promoters - detractors) / denom) * 100)
  const clampedNps = Math.max(0, Math.min(100, npsScore))
  return { denom, pPct, aPct, dPct, npsScore, clampedNps }
}

export default function NpsStackedChart({
  monthsSeries,
  selectedMonth,
  onSelectMonth,
  target = NPS_TARGET,
  onChangeTarget
}) {
  const [activeMonth, setActiveMonth] = useState(null)
  const [isEditingTarget, setIsEditingTarget] = useState(false)
  const [draftTarget, setDraftTarget] = useState(String(target))
  const targetInputRef = useRef(null)

  useEffect(() => {
    if (isEditingTarget && targetInputRef.current) {
      targetInputRef.current.focus()
      targetInputRef.current.select()
    }
  }, [isEditingTarget])

  const commitTargetEdit = () => {
    const parsed = Number(draftTarget)
    if (draftTarget.trim() !== '' && Number.isFinite(parsed)) {
      const clamped = Math.max(0, Math.min(100, Math.round(parsed)))
      if (typeof onChangeTarget === 'function') {
        onChangeTarget(clamped)
      }
      setDraftTarget(String(clamped))
    } else {
      setDraftTarget(String(target))
    }
    setIsEditingTarget(false)
  }

  const cancelTargetEdit = () => {
    setDraftTarget(String(target))
    setIsEditingTarget(false)
  }

  const enrichedSeries = useMemo(
    () =>
      monthsSeries.map((item) => ({
        ...item,
        metrics: getMonthNpsMetrics(item)
      })),
    [monthsSeries]
  )

  const hasAnyData = useMemo(
    () => enrichedSeries.some((item) => item.metrics.denom > 0),
    [enrichedSeries]
  )

  const lineSegments = useMemo(() => {
    const count = enrichedSeries.length
    if (count === 0) return []
    const segments = []
    let current = []

    enrichedSeries.forEach((item, idx) => {
      if (item.metrics.denom > 0) {
        const x = ((idx + 0.5) / count) * 100
        const y = 100 - item.metrics.clampedNps
        current.push(`${x.toFixed(3)},${y.toFixed(3)}`)
      } else if (current.length > 0) {
        segments.push(current)
        current = []
      }
    })
    if (current.length > 0) {
      segments.push(current)
    }
    return segments
  }, [enrichedSeries])

  const inspectedMonth = useMemo(() => {
    const targetYm = activeMonth || selectedMonth
    return monthsSeries.find((m) => m.month === targetYm) || null
  }, [activeMonth, selectedMonth, monthsSeries])

  const clampedTarget = Math.max(0, Math.min(100, Number(target) || 0))

  const periodRangeLabel =
    monthsSeries.length > 0
      ? `${formatYearMonthShort(monthsSeries[0].month)} - ${formatYearMonthShort(monthsSeries[monthsSeries.length - 1].month)}`
      : ''

  return (
    <section className="nssi-card nssi-chart-card" aria-label="Grafik NPS 12 Bulan Terakhir">
      <div className="nssi-chart-head">
        <div>
          <h3 className="nssi-section-title">Komposisi Responden NPS 12 Bulan Terakhir</h3>
          <p className="nssi-section-sub">
            Periode {periodRangeLabel}. Pilih atau arahkan kursor ke batang bulan untuk melihat rincian.
          </p>
        </div>

        <div className="nssi-legend" aria-label="Legenda kategori NPS">
          <span className="nssi-legend-item">
            <span className="nssi-legend-swatch is-promoter" aria-hidden="true" />
            Promoter (9-10)
          </span>
          <span className="nssi-legend-item">
            <span className="nssi-legend-swatch is-passive" aria-hidden="true" />
            Passive (7-8)
          </span>
          <span className="nssi-legend-item">
            <span className="nssi-legend-swatch is-detractor" aria-hidden="true" />
            Detractor (0-6)
          </span>
          <span className="nssi-legend-item">
            <span className="nssi-legend-dashed" aria-hidden="true" />
            Target ({target})
          </span>
        </div>
      </div>

      {inspectedMonth && (
        <div className="nssi-chart-readout" role="status" aria-live="polite">
          <span className="nssi-readout-month">{formatYearMonthLong(inspectedMonth.month)}</span>
          <span className="nssi-readout-sep" aria-hidden="true">|</span>
          <span>
            Total: <strong>{inspectedMonth.total}</strong>
          </span>
          <span className="nssi-readout-tag is-promoter">
            Promoter: {inspectedMonth.promoters}
          </span>
          <span className="nssi-readout-tag is-passive">
            Passive: {inspectedMonth.passives}
          </span>
          <span className="nssi-readout-tag is-detractor">
            Detractor: {inspectedMonth.detractors}
          </span>
          <span>
            NPS:{' '}
            <strong>
              {inspectedMonth.nps_score !== null && inspectedMonth.nps_score !== undefined
                ? `${Math.round(Number(inspectedMonth.nps_score))}%`
                : '-'}
            </strong>
          </span>
        </div>
      )}

      <div className="nssi-svg-scroll">
        <div
          className="nssi-nps-bench-wrap"
          role="img"
          aria-label={`Grafik batang bertumpuk NPS 12 bulan periode ${periodRangeLabel} dengan target ${target}`}
        >
          <div className="nssi-nps-bench-row">
            {/* Left Y-Axis */}
            <div className="nssi-nps-yaxis" aria-hidden="true">
              {[100, 75, 50, 25, 0].map((val) => (
                <span key={val} className="nssi-nps-yaxis-label">
                  {val}%
                </span>
              ))}
            </div>

            {/* Plot Area + Right Target Gutter */}
            <div className="nssi-nps-plot-stage">
              <div className="nssi-nps-plot">
                {/* Horizontal Dashed Grid */}
                <div className="nssi-nps-grid" aria-hidden="true">
                  {[100, 75, 50, 25, 0].map((val) => (
                    <div key={val} className="nssi-nps-grid-line" />
                  ))}
                </div>

                {/* Target Dashed Red Line (strictly inside plot) */}
                <div
                  className="nssi-nps-target-line"
                  style={{ bottom: `${clampedTarget}%` }}
                  aria-hidden="true"
                />

                {/* Dashed Black NPS Line */}
                <svg
                  className="nssi-nps-line-svg"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {lineSegments.map((seg, segIdx) =>
                    seg.length >= 2 ? (
                      <polyline
                        key={segIdx}
                        points={seg.join(' ')}
                        fill="none"
                        stroke="#000000"
                        strokeWidth="2"
                        strokeDasharray="4,4"
                        vectorEffect="non-scaling-stroke"
                      />
                    ) : null
                  )}
                </svg>

                {/* Bars */}
                <div className="nssi-nps-bars">
                  {enrichedSeries.map((item, idx) => {
                    const { denom, pPct, aPct, dPct, npsScore, clampedNps } = item.metrics
                    const prevItem = idx > 0 ? enrichedSeries[idx - 1] : null
                    const hasPrevDiff = denom > 0 && prevItem && prevItem.metrics.denom > 0
                    const diff = hasPrevDiff ? npsScore - prevItem.metrics.npsScore : null
                    const isSelected = item.month === selectedMonth
                    const isHovered = item.month === activeMonth
                    const ariaText = `${formatYearMonthLong(item.month)}: Total ${item.total}, Promoter ${item.promoters} (${pPct}%), Passive ${item.passives} (${aPct}%), Detractor ${item.detractors} (${dPct}%), NPS ${npsScore !== null ? `${npsScore}%` : '-'}`

                    return (
                      <div
                        key={item.month}
                        className={`nssi-nps-col ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''}`}
                        tabIndex={0}
                        role="button"
                        aria-label={ariaText}
                        onMouseEnter={() => setActiveMonth(item.month)}
                        onMouseLeave={() => setActiveMonth(null)}
                        onFocus={() => setActiveMonth(item.month)}
                        onBlur={() => setActiveMonth(null)}
                        onClick={() => onSelectMonth(item.month)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onSelectMonth(item.month)
                          }
                        }}
                      >
                        {denom > 0 ? (
                          <div className="nssi-nps-bar-shell">
                            <div
                              className="nssi-nps-seg is-detractor"
                              style={{ height: `${dPct}%` }}
                            >
                              {dPct > 3 && `${dPct}%`}
                            </div>
                            <div
                              className="nssi-nps-seg is-passive"
                              style={{ height: `${aPct}%` }}
                            >
                              {aPct > 3 && `${aPct}%`}
                            </div>
                            <div
                              className="nssi-nps-seg is-promoter"
                              style={{ height: `${pPct}%` }}
                            >
                              {pPct > 3 && `${pPct}%`}
                            </div>
                          </div>
                        ) : (
                          <div className="nssi-nps-bar-empty" aria-hidden="true" />
                        )}

                        {denom > 0 && (
                          <div
                            className="nssi-nps-dot"
                            style={{ bottom: `calc(${clampedNps}% - 7px)` }}
                            aria-hidden="true"
                          >
                            <span className="nssi-nps-dot-pill">{npsScore}%</span>
                          </div>
                        )}

                        {/* Hover Tooltip */}
                        <div className="nssi-nps-tooltip" role="tooltip">
                          <div className="nssi-nps-tooltip-head">
                            {formatYearMonthLong(item.month)}
                          </div>
                          <div className="nssi-nps-tooltip-rows">
                            <div className="nssi-nps-tooltip-row is-promoter">
                              <span>PROMOTERS</span>
                              <span>{item.promoters} ({pPct}%)</span>
                            </div>
                            <div className="nssi-nps-tooltip-row is-passive">
                              <span>PASSIVES</span>
                              <span>{item.passives} ({aPct}%)</span>
                            </div>
                            <div className="nssi-nps-tooltip-row is-detractor">
                              <span>DETRACTORS</span>
                              <span>{item.detractors} ({dPct}%)</span>
                            </div>
                            <div className="nssi-nps-tooltip-score">
                              <span>NPS SCORE</span>
                              <span>{npsScore !== null ? `${npsScore}%` : '-'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Month Label */}
                        <div className="nssi-nps-xlabel">
                          {formatYearMonthShort(item.month)}
                        </div>

                        {/* MoM Diff Box */}
                        <div
                          className="nssi-nps-diff-pill"
                          title={
                            hasPrevDiff
                              ? `Selisih terhadap ${formatYearMonthShort(prevItem.month)}`
                              : 'Belum ada pembanding bulan sebelumnya'
                          }
                        >
                          {!hasPrevDiff ? (
                            <span className="is-empty">-</span>
                          ) : diff > 0 ? (
                            <span className="is-up">
                              <HiOutlineArrowUp size={13} aria-hidden="true" />
                              {diff}%
                            </span>
                          ) : diff < 0 ? (
                            <span className="is-down">
                              <HiOutlineArrowDown size={13} aria-hidden="true" />
                              {Math.abs(diff)}%
                            </span>
                          ) : (
                            <span className="is-zero">0%</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Dedicated Right Gutter for Target Badge (never overlaps bars) */}
              <div className="nssi-nps-target-gutter">
                <div
                  className="nssi-target-anchor"
                  style={{ bottom: `${clampedTarget}%` }}
                >
                  {isEditingTarget ? (
                    <input
                      ref={targetInputRef}
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      className="nssi-target-inline-input"
                      value={draftTarget}
                      aria-label="Ubah target NPS"
                      onChange={(e) => setDraftTarget(e.target.value)}
                      onBlur={commitTargetEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          commitTargetEdit()
                        } else if (e.key === 'Escape') {
                          e.preventDefault()
                          cancelTargetEdit()
                        }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="nssi-target-badge"
                      onDoubleClick={() => {
                        setDraftTarget(String(target))
                        setIsEditingTarget(true)
                      }}
                      title="Klik 2x untuk ubah target NPS"
                    >
                      Target {target}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!hasAnyData && (
        <p className="nssi-chart-empty-note">
          Belum ada data responden NPS dalam 12 bulan terakhir hingga {formatYearMonthLong(selectedMonth)}.
        </p>
      )}
    </section>
  )
}
