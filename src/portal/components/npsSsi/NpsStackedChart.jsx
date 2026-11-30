import { useState, useMemo } from 'react'
import { formatYearMonthShort, formatYearMonthLong } from '../../utils/npsSsiHelper.js'

export default function NpsStackedChart({ monthsSeries, selectedMonth, onSelectMonth }) {
  const [activeMonth, setActiveMonth] = useState(null)

  const chartMeta = useMemo(() => {
    const rawMax = monthsSeries.reduce((acc, m) => Math.max(acc, m.total || 0), 0)
    const step = rawMax <= 8 ? 2 : rawMax <= 20 ? 5 : rawMax <= 50 ? 10 : Math.ceil(rawMax / 4 / 10) * 10
    const yMax = Math.max(step * 4, Math.ceil(rawMax / step) * step, 4)
    const ticks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax].map((v) => Math.round(v))
    return { yMax, ticks, hasAnyData: rawMax > 0 }
  }, [monthsSeries])

  const inspectedMonth = useMemo(() => {
    const target = activeMonth || selectedMonth
    return monthsSeries.find((m) => m.month === target) || null
  }, [activeMonth, selectedMonth, monthsSeries])

  const width = 760
  const height = 280
  const padLeft = 44
  const padRight = 16
  const padTop = 28
  const padBottom = 42
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const slotW = plotW / Math.max(1, monthsSeries.length)
  const barW = Math.min(34, slotW * 0.56)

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
                ? Number(inspectedMonth.nps_score).toFixed(1)
                : '-'}
            </strong>
          </span>
        </div>
      )}

      <div className="nssi-svg-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="nssi-svg-canvas"
          role="img"
          aria-label={`Grafik batang bertumpuk NPS 12 bulan periode ${periodRangeLabel}`}
        >
          {chartMeta.ticks.map((tick) => {
            const y = padTop + plotH - (tick / chartMeta.yMax) * plotH
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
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

            const pH = (item.promoters / chartMeta.yMax) * plotH
            const paH = (item.passives / chartMeta.yMax) * plotH
            const dH = (item.detractors / chartMeta.yMax) * plotH

            const baseY = padTop + plotH
            const pY = baseY - pH
            const paY = pY - paH
            const dY = paY - dH
            const topY = dY

            const tooltipText = `${formatYearMonthLong(item.month)}: Total ${item.total}, Promoter ${item.promoters}, Passive ${item.passives}, Detractor ${item.detractors}, NPS ${item.nps_score !== null && item.nps_score !== undefined ? Number(item.nps_score).toFixed(1) : '-'}`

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

                {pH > 0 && (
                  <rect
                    x={barX}
                    y={pY}
                    width={barW}
                    height={pH}
                    fill="#15803d"
                    rx={paH === 0 && dH === 0 ? 3 : 0}
                  />
                )}
                {paH > 0 && (
                  <rect
                    x={barX}
                    y={paY}
                    width={barW}
                    height={paH}
                    fill="#64748b"
                    rx={dH === 0 ? 3 : 0}
                  />
                )}
                {dH > 0 && (
                  <rect
                    x={barX}
                    y={dY}
                    width={barW}
                    height={dH}
                    fill="#dc2626"
                    rx="3"
                  />
                )}

                {item.total === 0 && (
                  <line
                    x1={barX + 4}
                    y1={baseY - 1}
                    x2={barX + barW - 4}
                    y2={baseY - 1}
                    stroke="#cbd5e1"
                    strokeWidth="2"
                  />
                )}

                {item.nps_score !== null && item.nps_score !== undefined && (
                  <text
                    x={xCenter}
                    y={Math.max(14, topY - 6)}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill={isSelected ? '#b91c1c' : '#0f172a'}
                  >
                    {Math.round(Number(item.nps_score))}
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
        </svg>
      </div>

      {!chartMeta.hasAnyData && (
        <p className="nssi-chart-empty-note">
          Belum ada data responden NPS dalam 12 bulan terakhir hingga {formatYearMonthLong(selectedMonth)}.
        </p>
      )}
    </section>
  )
}
