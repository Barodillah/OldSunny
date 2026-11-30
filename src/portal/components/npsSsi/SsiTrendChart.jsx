import { useState, useMemo, useRef, useEffect } from 'react'
import { SSI_TARGET, formatYearMonthShort, formatYearMonthLong } from '../../utils/npsSsiHelper.js'

export default function SsiTrendChart({
  monthsSeries,
  selectedMonth,
  onSelectMonth,
  target = SSI_TARGET,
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
      const clamped = Math.max(0, Math.min(1000, Math.round(parsed)))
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

  const numericTarget = Math.max(0, Math.min(1000, Number(target) || 0))

  const chartMeta = useMemo(() => {
    const values = monthsSeries
      .map((m) => (m.avg_ssi !== null && m.avg_ssi !== undefined ? Number(m.avg_ssi) : null))
      .filter((v) => v !== null && Number.isFinite(v))

    const hasAnyData = values.length > 0
    const minObserved = hasAnyData ? Math.min(...values, numericTarget) : numericTarget
    let yMin = 0
    if (minObserved >= 700) yMin = 600
    else if (minObserved >= 500) yMin = 400

    const yMax = 1000
    const range = yMax - yMin
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMin + range * f))
    return { yMin, yMax, range, ticks, hasAnyData }
  }, [monthsSeries, numericTarget])

  const inspectedMonth = useMemo(() => {
    const targetYm = activeMonth || selectedMonth
    return monthsSeries.find((m) => m.month === targetYm) || null
  }, [activeMonth, selectedMonth, monthsSeries])

  const width = 840
  const height = 280
  const padLeft = 48
  const padRight = 104
  const padTop = 28
  const padBottom = 42
  const plotRight = width - padRight
  const plotW = plotRight - padLeft
  const plotH = height - padTop - padBottom
  const slotW = plotW / Math.max(1, monthsSeries.length)
  const barW = Math.min(30, slotW * 0.5)

  const valueToY = (val) => {
    const clamped = Math.max(chartMeta.yMin, Math.min(chartMeta.yMax, val))
    return padTop + plotH - ((clamped - chartMeta.yMin) / chartMeta.range) * plotH
  }

  const targetY = valueToY(numericTarget)

  const linePoints = useMemo(() => {
    const segments = []
    let currentSegment = []

    monthsSeries.forEach((item, idx) => {
      if (item.avg_ssi !== null && item.avg_ssi !== undefined) {
        const x = padLeft + slotW * idx + slotW / 2
        const clamped = Math.max(chartMeta.yMin, Math.min(chartMeta.yMax, Number(item.avg_ssi)))
        const y = padTop + plotH - ((clamped - chartMeta.yMin) / chartMeta.range) * plotH
        currentSegment.push(`${x.toFixed(1)},${y.toFixed(1)}`)
      } else if (currentSegment.length > 0) {
        segments.push(currentSegment)
        currentSegment = []
      }
    })
    if (currentSegment.length > 0) {
      segments.push(currentSegment)
    }
    return segments
  }, [monthsSeries, slotW, padLeft, padTop, plotH, chartMeta.yMin, chartMeta.yMax, chartMeta.range])

  const periodRangeLabel =
    monthsSeries.length > 0
      ? `${formatYearMonthShort(monthsSeries[0].month)} - ${formatYearMonthShort(monthsSeries[monthsSeries.length - 1].month)}`
      : ''

  return (
    <section className="nssi-card nssi-chart-card" aria-label="Grafik Rata-rata SSI 12 Bulan Terakhir">
      <div className="nssi-chart-head">
        <div>
          <h3 className="nssi-section-title">Tren Rata-rata SSI 12 Bulan Terakhir</h3>
          <p className="nssi-section-sub">
            Periode {periodRangeLabel} pada skala 0-1000 terhadap garis target {numericTarget}.
          </p>
        </div>

        <div className="nssi-legend" aria-label="Legenda grafik SSI">
          <span className="nssi-legend-item">
            <span className="nssi-legend-swatch is-ssi-met" aria-hidden="true" />
            Mencapai target (&ge; {numericTarget})
          </span>
          <span className="nssi-legend-item">
            <span className="nssi-legend-swatch is-ssi-below" aria-hidden="true" />
            Di bawah target
          </span>
          <span className="nssi-legend-item">
            <span className="nssi-legend-dashed" aria-hidden="true" />
            Target {numericTarget}
          </span>
        </div>
      </div>

      {inspectedMonth && (
        <div className="nssi-chart-readout" role="status" aria-live="polite">
          <span className="nssi-readout-month">{formatYearMonthLong(inspectedMonth.month)}</span>
          <span className="nssi-readout-sep" aria-hidden="true">|</span>
          <span>
            Responden: <strong>{inspectedMonth.total}</strong>
          </span>
          <span>
            Avg SSI:{' '}
            <strong>
              {inspectedMonth.avg_ssi !== null && inspectedMonth.avg_ssi !== undefined
                ? Number(inspectedMonth.avg_ssi).toFixed(1)
                : '-'}
            </strong>
          </span>
          {inspectedMonth.avg_ssi !== null && inspectedMonth.avg_ssi !== undefined && (
            <span
              className={`nssi-readout-tag ${Number(inspectedMonth.avg_ssi) >= numericTarget ? 'is-promoter' : 'is-detractor'}`}
            >
              Selisih Target:{' '}
              {Number(inspectedMonth.avg_ssi) - numericTarget >= 0 ? '+' : ''}
              {(Number(inspectedMonth.avg_ssi) - numericTarget).toFixed(1)}
            </span>
          )}
        </div>
      )}

      <div className="nssi-svg-scroll">
        <div className="nssi-svg-stage">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="nssi-svg-canvas nssi-svg-canvas-ssi"
            role="img"
            aria-label={`Grafik rata-rata SSI 12 bulan periode ${periodRangeLabel} dengan target ${numericTarget}`}
          >
            {chartMeta.ticks.map((tick) => {
              const y = valueToY(tick)
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={plotRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#475569"
                    className="nssi-svg-axis-text"
                  >
                    {tick}
                  </text>
                </g>
              )
            })}

            {monthsSeries.map((item, idx) => {
              const xCenter = padLeft + slotW * idx + slotW / 2
              const barX = xCenter - barW / 2
              const isSelected = item.month === selectedMonth
              const isHovered = item.month === activeMonth
              const hasScore = item.avg_ssi !== null && item.avg_ssi !== undefined
              const scoreNum = hasScore ? Number(item.avg_ssi) : null
              const metTarget = hasScore && scoreNum >= numericTarget
              const baseY = padTop + plotH
              const topY = hasScore ? valueToY(scoreNum) : baseY
              const barH = Math.max(0, baseY - topY)

              const tooltipText = `${formatYearMonthLong(item.month)}: Responden ${item.total}, Avg SSI ${hasScore ? scoreNum.toFixed(1) : '-'} (Target ${numericTarget})`

              return (
                <g
                  key={item.month}
                  className={`nssi-svg-bar-group ${isSelected ? 'is-selected' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={tooltipText}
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
                  <title>{tooltipText}</title>

                  {(isSelected || isHovered) && (
                    <rect
                      x={padLeft + slotW * idx + 3}
                      y={padTop - 8}
                      width={slotW - 6}
                      height={plotH + 34}
                      rx="6"
                      fill={isSelected ? 'rgba(227, 0, 12, 0.08)' : 'rgba(15, 23, 42, 0.04)'}
                      stroke={isSelected ? 'rgba(227, 0, 12, 0.35)' : 'none'}
                      strokeWidth="1"
                    />
                  )}

                  {hasScore ? (
                    <rect
                      x={barX}
                      y={topY}
                      width={barW}
                      height={barH}
                      rx="3"
                      fill={metTarget ? '#15803d' : '#475569'}
                      fillOpacity={isSelected ? 0.92 : 0.72}
                    />
                  ) : (
                    <line
                      x1={barX + 4}
                      y1={baseY - 1}
                      x2={barX + barW - 4}
                      y2={baseY - 1}
                      stroke="#cbd5e1"
                      strokeWidth="2"
                    />
                  )}

                  {hasScore && (
                    <text
                      x={xCenter}
                      y={Math.max(14, topY - 8)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={isSelected ? '#b91c1c' : '#0f172a'}
                    >
                      {Math.round(scoreNum)}
                    </text>
                  )}

                  <text
                    x={xCenter}
                    y={height - 14}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isSelected ? '800' : '600'}
                    fill={isSelected ? '#b91c1c' : '#475569'}
                  >
                    {formatYearMonthShort(item.month)}
                  </text>
                </g>
              )
            })}

            {linePoints.map((seg, i) =>
              seg.length > 1 ? (
                <polyline
                  key={i}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={seg.join(' ')}
                  pointerEvents="none"
                />
              ) : null
            )}

            {monthsSeries.map((item, idx) => {
              if (item.avg_ssi === null || item.avg_ssi === undefined) return null
              const xCenter = padLeft + slotW * idx + slotW / 2
              const y = valueToY(Number(item.avg_ssi))
              const isSelected = item.month === selectedMonth
              return (
                <circle
                  key={`pt-${item.month}`}
                  cx={xCenter}
                  cy={y}
                  r={isSelected ? 4.5 : 3.2}
                  fill={isSelected ? '#e3000c' : '#0f172a'}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  pointerEvents="none"
                />
              )
            })}

            {/* Dashed Target Line (strictly inside plotRight) */}
            <line
              x1={padLeft}
              y1={targetY}
              x2={plotRight}
              y2={targetY}
              stroke="#dc2626"
              strokeWidth="1.8"
              strokeDasharray="6 4"
              pointerEvents="none"
            />
          </svg>

          {/* Target Badge / Double-Click Inline Editor strictly to the right of rightmost bar */}
          <div
            className="nssi-svg-target-anchor"
            style={{
              left: `${((plotRight + 8) / width) * 100}%`,
              top: `${(targetY / height) * 100}%`
            }}
          >
            {isEditingTarget ? (
              <input
                ref={targetInputRef}
                type="number"
                min="0"
                max="1000"
                step="1"
                className="nssi-target-inline-input"
                value={draftTarget}
                aria-label="Ubah target SSI"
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
                  setDraftTarget(String(numericTarget))
                  setIsEditingTarget(true)
                }}
                title="Klik 2x untuk ubah target SSI"
              >
                Target {numericTarget}
              </button>
            )}
          </div>
        </div>
      </div>

      {!chartMeta.hasAnyData && (
        <p className="nssi-chart-empty-note">
          Belum ada data responden SSI dalam 12 bulan terakhir hingga {formatYearMonthLong(selectedMonth)}.
        </p>
      )}
    </section>
  )
}
