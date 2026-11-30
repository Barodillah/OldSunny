import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  HiOutlineShieldCheck,
  HiOutlineShieldExclamation,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlineDocumentText,
  HiOutlineCalendarDays,
  HiOutlineClipboardDocument,
  HiOutlineChatBubbleLeftEllipsis,
  HiOutlineArrowUpTray,
  HiOutlineArrowDownTray,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineClock
} from 'react-icons/hi2'
import { RiCarLine, RiTruckLine, RiWhatsappLine, RiFileExcel2Line } from 'react-icons/ri'
import { usePortalAuth } from '../context/PortalAuthContext'
import './PortalWarrantyActivation.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]
const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const normalizeDateStr = (val) => {
  if (val === null || val === undefined || val === '' || val === '-') return ''
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear()
    const m = String(val.getMonth() + 1).padStart(2, '0')
    const d = String(val.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof val === 'number' && val > 10000 && val < 100000) {
    const utcDays = Math.floor(val - 25569)
    const dateInfo = new Date(utcDays * 86400 * 1000)
    const y = dateInfo.getUTCFullYear()
    const m = String(dateInfo.getUTCMonth() + 1).padStart(2, '0')
    const d = String(dateInfo.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const str = String(val).trim()
  if (!str || str === '-' || str === '0000-00-00') return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10)

  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmyMatch) {
    let d = parseInt(dmyMatch[1], 10)
    let m = parseInt(dmyMatch[2], 10)
    const y = parseInt(dmyMatch[3], 10)
    if (m > 12 && d <= 12) {
      const tmp = d
      d = m
      m = tmp
    }
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }

  const parsed = new Date(str)
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear()
    const m = String(parsed.getMonth() + 1).padStart(2, '0')
    const d = String(parsed.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return ''
}

const resolveVehicleTypeFromRangka = (noRangka) => {
  const clean = String(noRangka || '').trim().toUpperCase()
  return clean.startsWith('MH') ? 'Commercial Vehicle' : 'Passenger Car'
}

const calculateAge = (pdiDate, pktDate = null, statusProses = 'PDI') => {
  if (!pdiDate || pdiDate === '0000-00-00') return { text: '-', days: 0 }
  const cleanPdi = String(pdiDate).substring(0, 10)
  const pdi = new Date(`${cleanPdi}T00:00:00+07:00`)
  if (isNaN(pdi.getTime())) return { text: '-', days: 0 }

  let endRef
  if (statusProses === 'PKT' && pktDate && pktDate !== '0000-00-00') {
    const cleanPkt = String(pktDate).substring(0, 10)
    endRef = new Date(`${cleanPkt}T00:00:00+07:00`)
  } else {
    const now = new Date()
    endRef = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
  }

  endRef.setHours(0, 0, 0, 0)
  pdi.setHours(0, 0, 0, 0)
  const diffTime = Math.max(0, endRef - pdi)
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
  return { text: `${diffDays} Hari`, days: diffDays }
}

const getAgeClass = (days, statusProses = 'PDI') => {
  if (statusProses === 'PKT') return ''
  if (days >= 30) return 'age-danger'
  if (days > 20) return 'age-warning'
  return ''
}

const PortalInlineDatePicker = ({ currentDate, pdiDate, onSelect }) => {
  const todayStr = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }, [])

  const initialDate = useMemo(() => {
    if (currentDate && /^\d{4}-\d{2}-\d{2}$/.test(currentDate)) {
      const [y, m, d] = currentDate.split('-').map(Number)
      return new Date(y, m - 1, d)
    }
    return new Date()
  }, [currentDate])

  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const calendarCells = useMemo(() => {
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate()
    const cells = []

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      cells.push({ day: daysInPrevMonth - i, isCurrent: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push({
        day: d,
        iso,
        isCurrent: true,
        isSelected: currentDate === iso,
        isToday: todayStr === iso
      })
    }
    const total = cells.length > 35 ? 42 : 35
    const rem = total - cells.length
    for (let i = 1; i <= rem; i++) {
      cells.push({ day: i, isCurrent: false })
    }
    return cells
  }, [viewYear, viewMonth, currentDate, todayStr])

  const selectOffset = (offsetDays) => {
    const d = new Date()
    d.setDate(d.getDate() + offsetDays)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    onSelect(iso)
  }

  return (
    <div className="pwa-calendar-popover" onClick={(e) => e.stopPropagation()}>
      <div className="pwa-cal-shortcuts">
        <button type="button" className="pwa-cal-shortcut-btn" onClick={() => selectOffset(0)}>
          Hari Ini
        </button>
        <button type="button" className="pwa-cal-shortcut-btn" onClick={() => selectOffset(-1)}>
          Kemarin
        </button>
        {pdiDate && (
          <button
            type="button"
            className="pwa-cal-shortcut-btn"
            onClick={() => {
              const clean = String(pdiDate).substring(0, 10)
              onSelect(clean)
            }}
          >
            Sesuai PDI ({String(pdiDate).substring(0, 10)})
          </button>
        )}
      </div>

      <div className="pwa-cal-nav">
        <button type="button" className="pwa-cal-nav-btn" onClick={handlePrevMonth}>
          <HiOutlineChevronLeft size={15} />
        </button>
        <span className="pwa-cal-nav-title">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
        <button type="button" className="pwa-cal-nav-btn" onClick={handleNextMonth}>
          <HiOutlineChevronRight size={15} />
        </button>
      </div>

      <div className="pwa-cal-grid">
        {DAY_NAMES.map((d) => (
          <div key={d} className="pwa-cal-weekday">{d}</div>
        ))}
        {calendarCells.map((cell, idx) =>
          !cell.isCurrent ? (
            <div key={idx} className="pwa-cal-day is-muted">{cell.day}</div>
          ) : (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelect(cell.iso)}
              className={`pwa-cal-day ${cell.isSelected ? 'is-selected' : ''} ${cell.isToday ? 'is-today' : ''}`}
            >
              {cell.day}
            </button>
          )
        )}
      </div>
    </div>
  )
}

const WarrantyModal = ({ isOpen, data, onClose, onSave, isLoading }) => {
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().split('T')[0])
  const [showDatePicker, setShowDatePicker] = useState(false)
  const datePickerRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      setTanggal(new Date().toISOString().split('T')[0])
      setShowDatePicker(false)
    }
  }, [isOpen, data])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target)) {
        setShowDatePicker(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (!isOpen || !data) return null

  return (
    <div className="pwa-modal-backdrop" onClick={onClose}>
      <div className="pwa-modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="pwa-modal-header header-red">
          <h2 className="pwa-modal-title">
            <HiOutlineShieldExclamation size={20} />
            <span>Update Status PKT</span>
          </h2>
          <button type="button" onClick={onClose} className="pwa-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pwa-modal-body body-visible">
          <p style={{ fontSize: '0.86rem', color: '#475569', margin: '0 0 1rem 0', lineHeight: 1.5 }}>
            Ubah status <strong>PDI</strong> menjadi <strong>PKT (Garansi Aktif)</strong> untuk konsumen{' '}
            <strong style={{ color: '#0f172a' }}>{data.nama}</strong>?
          </p>

          <div className="pwa-date-field-wrap" ref={datePickerRef}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
              Tanggal Warranty (PKT Date)
            </label>
            <div
              className="pwa-date-trigger"
              onClick={() => setShowDatePicker((prev) => !prev)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <HiOutlineCalendarDays size={18} style={{ color: '#e60012' }} />
                <span>{tanggal}</span>
              </span>
              <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Ubah</span>
            </div>

            {showDatePicker && (
              <PortalInlineDatePicker
                currentDate={tanggal}
                pdiDate={data.pdi_date}
                onSelect={(dateStr) => {
                  setTanggal(dateStr)
                  setShowDatePicker(false)
                }}
              />
            )}
          </div>
        </div>

        <div className="pwa-modal-footer" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            className="pwa-btn"
            style={{ backgroundColor: '#f1f5f9', color: '#475569' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSave({ ...data, pkt_date: tanggal, status_proses: 'PKT' })}
            className="pwa-btn"
            style={{ backgroundColor: '#e60012', color: '#ffffff' }}
          >
            {isLoading ? 'Menyimpan...' : 'Simpan PKT'}
          </button>
        </div>
      </div>
    </div>
  )
}

const DetailKonsumenModal = ({ isOpen, data, onClose, setWarrantyData, onNext }) => {
  const [copied, setCopied] = useState(false)
  const [showCustomerExtra, setShowCustomerExtra] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState([])
  const [isLoadingLogs, setIsLoadingLogs] = useState(false)

  useEffect(() => {
    setShowCustomerExtra(false)
    if (!isOpen || !data?.id) {
      setShowLogs(false)
      setLogs([])
      return
    }
    let cancelled = false
    setIsLoadingLogs(true)
    fetch(`${API_BASE_URL}/vehicle-sales/${data.id}/logs`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) {
          setLogs(json.data || [])
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingLogs(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, data?.id])

  if (!isOpen || !data) return null

  const ageInfo = calculateAge(data.pdi_date, data.pkt_date, data.status_proses)

  const handleCopy = (text) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="pwa-modal-backdrop" onClick={onClose}>
      <div className="pwa-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="pwa-modal-header">
          <h2 className="pwa-modal-title" style={{ color: '#ffffff' }}>
            <HiOutlineDocumentText size={20} style={{ color: '#ffffff' }} />
            <span style={{ color: '#ffffff' }}>Detail Konsumen</span>
          </h2>
          <button type="button" onClick={onClose} className="pwa-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pwa-modal-body">
          <div className="pwa-detail-grid">
            <div className="pwa-detail-row-2">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">ID / Tipe Kendaraan</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.1rem' }}>
                  <span className="pwa-detail-value is-mono">#{data.id}</span>
                  <span className={`pwa-type-pill ${data.type === 'Commercial Vehicle' ? 'is-cv' : 'is-pc'}`}>
                    {data.type}
                  </span>
                </div>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Umur (dari PDI)</span>
                <span className={`pwa-detail-value ${getAgeClass(ageInfo.days, data.status_proses)}`}>
                  {ageInfo.text}
                </span>
                <span className="pwa-date-sub">
                  PDI: {data.pdi_date ? String(data.pdi_date).substring(0, 10) : '-'}
                  {data.pkt_date ? ` • PKT: ${String(data.pkt_date).substring(0, 10)}` : ''}
                </span>
              </div>
            </div>

            <div className="pwa-detail-row-2">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Nama Konsumen</span>
                <span className="pwa-detail-value" style={{ fontSize: '0.94rem' }}>{data.nama}</span>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">No. Telp / WhatsApp</span>
                <span className="pwa-detail-value is-mono">{data.phone || '-'}</span>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowCustomerExtra((prev) => !prev)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.55rem',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#334155',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <span>Tanggal Lahir & Alamat</span>
                {showCustomerExtra ? <HiOutlineChevronUp size={15} /> : <HiOutlineChevronDown size={15} />}
              </button>

              {showCustomerExtra && (
                <div
                  style={{
                    marginTop: '0.5rem',
                    padding: '0.65rem 0.8rem',
                    borderRadius: '0.55rem',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem'
                  }}
                >
                  <div className="pwa-detail-item">
                    <span className="pwa-detail-label">Tanggal Lahir</span>
                    <span className="pwa-detail-value">
                      {data.birthday ? String(data.birthday).substring(0, 10) : '-'}
                    </span>
                  </div>
                  <div className="pwa-detail-item">
                    <span className="pwa-detail-label">Alamat</span>
                    <span className="pwa-detail-value" style={{ fontWeight: 500, fontSize: '0.82rem', lineHeight: 1.45 }}>
                      {data.alamat || '-'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="pwa-detail-row-2 pwa-detail-divider">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Merk / Kendaraan</span>
                <span className="pwa-detail-value">{data.kendaraan || '-'}</span>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">No. Rangka</span>
                <div
                  className="pwa-copy-trigger"
                  onClick={() => handleCopy(data.no_rangka)}
                  title="Klik untuk menyalin No. Rangka"
                >
                  <span className="pwa-detail-value is-mono">{data.no_rangka}</span>
                  {copied ? (
                    <HiOutlineCheck size={15} style={{ color: '#16a34a' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={15} style={{ color: '#94a3b8' }} />
                  )}
                </div>
                {copied && <span className="pwa-copied-hint">Berhasil disalin!</span>}
              </div>
            </div>

            <div className="pwa-detail-row-2">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">No. Mesin</span>
                <span className="pwa-detail-value is-mono">{data.no_mesin || '-'}</span>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Sumber Informasi</span>
                <span className="pwa-detail-value">{data.sumber || '-'}</span>
              </div>
            </div>

            <div className="pwa-detail-row-2">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Salesman / SPV</span>
                <span className="pwa-detail-value">
                  {data.salesman || '-'} / {data.spv || '-'}
                </span>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Status Proses & Follow Up</span>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.15rem' }}>
                  <span className={`pwa-status-badge ${data.status_proses === 'PKT' ? 'status-pkt' : 'status-pdi'}`}>
                    {data.status_proses}
                  </span>
                  {data.status_follow_up && (
                    <span className="pwa-status-badge status-followup">
                      {data.status_follow_up}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="pwa-detail-row-2 pwa-detail-divider">
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">No. Polisi (STNK)</span>
                <span className="pwa-detail-value">{data.stnk || '-'}</span>
              </div>
              <div className="pwa-detail-item">
                <span className="pwa-detail-label">Status BPKB</span>
                <span className="pwa-detail-value">{data.bpkb || '-'}</span>
              </div>
            </div>

            {(data.estimasi_nilai_survey || data.catatan_survey) && (
              <div className="pwa-detail-row-2 pwa-detail-divider">
                <div className="pwa-detail-item">
                  <span className="pwa-detail-label">Estimasi Nilai Survey</span>
                  <span className="pwa-detail-value">{data.estimasi_nilai_survey || '-'}</span>
                </div>
                <div className="pwa-detail-item">
                  <span className="pwa-detail-label">Catatan Survey</span>
                  <span className="pwa-detail-value" style={{ fontWeight: 500 }}>
                    {data.catatan_survey || '-'}
                  </span>
                </div>
              </div>
            )}

            <div className="pwa-detail-divider">
              <button
                type="button"
                onClick={() => setShowLogs((prev) => !prev)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '0.6rem',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#334155',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <HiOutlineClock size={15} />
                  <span>Log Riwayat Status ({logs.length})</span>
                </span>
                {showLogs ? <HiOutlineChevronUp size={15} /> : <HiOutlineChevronDown size={15} />}
              </button>

              {showLogs && (
                <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '190px', overflowY: 'auto' }}>
                  {isLoadingLogs ? (
                    <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '0.5rem' }}>Memuat riwayat status...</div>
                  ) : logs.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', padding: '0.5rem' }}>Belum ada log status.</div>
                  ) : (
                    logs.map((log) => (
                      <div
                        key={log.id}
                        style={{
                          padding: '0.55rem 0.7rem',
                          borderRadius: '0.55rem',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          fontSize: '0.76rem'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span className={`pwa-status-badge ${log.status_proses === 'PKT' ? 'status-pkt' : 'status-pdi'}`}>
                              {log.status_proses || '-'}
                            </span>
                            {log.status_follow_up && (
                              <span className="pwa-status-badge status-followup">{log.status_follow_up}</span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                            {log.created_at ? new Date(log.created_at).toLocaleString('id-ID') : '-'}
                          </span>
                        </div>
                        {log.catatan && (
                          <div style={{ color: '#334155', marginTop: '0.2rem' }}>{log.catatan}</div>
                        )}
                        <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                          Oleh: {log.user_pencatat || 'Admin Portal'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pwa-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="pwa-btn"
            style={{ backgroundColor: '#f1f5f9', color: '#475569' }}
          >
            Tutup
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <button
              type="button"
              disabled={data.status_proses === 'PKT'}
              onClick={() => {
                onClose()
                setWarrantyData(data)
              }}
              className="pwa-warranty-btn"
              style={{ padding: '0.58rem 1rem', fontSize: '0.8rem' }}
            >
              {data.status_proses === 'PKT' ? 'Sudah PKT' : 'Warranty'}
            </button>

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="pwa-btn"
                style={{ backgroundColor: '#e60012', color: '#ffffff' }}
              >
                <span>Next</span>
                <HiOutlineChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

const ReminderModal = ({ isOpen, onClose, pdiItems }) => {
  const [copiedType, setCopiedType] = useState('')
  const [selectedPreview, setSelectedPreview] = useState('all')

  if (!isOpen) return null

  const generateReminderText = (filterType) => {
    const now = new Date()
    const filtered = (pdiItems || []).filter((s) => {
      if (!s.pdi_date) return filterType === 'all'
      const date = new Date(`${String(s.pdi_date).substring(0, 10)}T00:00:00+07:00`)
      const days = Math.floor((now - date) / (1000 * 60 * 60 * 24))
      if (filterType === 'all') return true
      if (filterType === '>3') return days > 3 && days <= 20
      if (filterType === '>20') return days > 20 && days < 30
      if (filterType === 'expired') return days >= 30
      return true
    })

    filtered.sort((a, b) => {
      if ((a.spv || '') !== (b.spv || '')) return (a.spv || '').localeCompare(b.spv || '')
      return (a.salesman || '').localeCompare(b.salesman || '')
    })

    if (filtered.length === 0) return 'Tidak ada data pada kategori ini.'

    let text = ''

    if (filterType === 'expired') {
      text += '*PDI EXPIRED - KONSUMEN TIDAK BISA SERVICE*\n\n'
      let currentSpv = null
      filtered.forEach((row) => {
        const date = row.pdi_date ? new Date(`${String(row.pdi_date).substring(0, 10)}T00:00:00+07:00`) : now
        const days = Math.max(0, Math.floor((now - date) / (1000 * 60 * 60 * 24)))
        if (currentSpv !== null && currentSpv !== row.spv) {
          text += '\n'
        }
        currentSpv = row.spv
        text += `- ${row.no_rangka} ${row.nama} *(${days} hari)* - ${row.salesman || '-'}, ${row.spv || '-'}\n`
      })
      return text
    }

    let typeText = 'Semua Data'
    if (filterType === '>3') typeText = 'Lebih dari 3 Hari'
    if (filterType === '>20') typeText = 'Lebih dari 20 Hari'

    const currentHour = String(now.getHours()).padStart(2, '0')
    const currentMinute = String(now.getMinutes()).padStart(2, '0')

    text += '*REMINDER BELUM WA/PKT*\n\n'
    text += 'Siang semua,\n\n'
    text += `_Data yang belum menyelesaikan Warranty Activation dan Lapor PKT (${typeText}) Per hari ini jam ${currentHour}:${currentMinute}_\n\n`

    let currentSpv = null
    filtered.forEach((row) => {
      const date = row.pdi_date ? new Date(`${String(row.pdi_date).substring(0, 10)}T00:00:00+07:00`) : now
      const days = Math.max(0, Math.floor((now - date) / (1000 * 60 * 60 * 24)))

      let mark = ''
      let prefix = ''
      let suffix = ''
      if (days > 5) {
        mark = '*'
        prefix = '*'
        suffix = '*'
      } else if (days > 3) {
        mark = '_'
      }

      if (currentSpv !== null && currentSpv !== row.spv) {
        text += '\n'
      }
      currentSpv = row.spv

      text += `- ${prefix}${row.no_rangka} ${row.nama}${suffix} ${mark}(${days} hari)${mark} - ${row.salesman || '-'}, ${row.spv || '-'}\n`
    })

    text += '\n_Yang belum menyelesaikan Warranty Activation dan Lapor PKT harap segera, *dan diharapkan konsumen langsung yang menandatangani Warranty Activation.* Supaya tidak terjadi sesuatu yang tidak diinginkan kedepannya_\n\n'
    text += 'Semangat dan terima kasih! 💪'

    return text
  }

  const handleCopy = (filterType) => {
    setSelectedPreview(filterType)
    const text = generateReminderText(filterType)
    navigator.clipboard.writeText(text)
    setCopiedType(filterType)
    setTimeout(() => setCopiedType(''), 2000)
  }

  return (
    <div className="pwa-modal-backdrop" onClick={onClose}>
      <div className="pwa-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="pwa-modal-header">
          <h2 className="pwa-modal-title">
            <RiWhatsappLine size={20} />
            <span>Copy Reminder WA</span>
          </h2>
          <button type="button" onClick={onClose} className="pwa-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pwa-modal-body">
          <p style={{ fontSize: '0.84rem', color: '#475569', margin: '0 0 0.9rem 0' }}>
            Pilih kategori data berstatus <strong>PDI (Belum Aktif Garansi)</strong> yang ingin disalin untuk dikirim ke WhatsApp Group:
          </p>

          <div className="pwa-reminder-list">
            <button type="button" onClick={() => handleCopy('all')} className="pwa-reminder-btn">
              <span>Semua Data Belum Warranty</span>
              {copiedType === 'all' ? (
                <HiOutlineCheck size={18} style={{ color: '#16a34a' }} />
              ) : (
                <HiOutlineClipboardDocument size={18} style={{ color: '#94a3b8' }} />
              )}
            </button>

            <button type="button" onClick={() => handleCopy('>3')} className="pwa-reminder-btn">
              <span>&gt; 3 Hari (4 - 20 Hari)</span>
              {copiedType === '>3' ? (
                <HiOutlineCheck size={18} style={{ color: '#16a34a' }} />
              ) : (
                <HiOutlineClipboardDocument size={18} style={{ color: '#94a3b8' }} />
              )}
            </button>

            <button type="button" onClick={() => handleCopy('>20')} className="pwa-reminder-btn">
              <span>&gt; 20 Hari (21 - 29 Hari)</span>
              {copiedType === '>20' ? (
                <HiOutlineCheck size={18} style={{ color: '#16a34a' }} />
              ) : (
                <HiOutlineClipboardDocument size={18} style={{ color: '#94a3b8' }} />
              )}
            </button>

            <button type="button" onClick={() => handleCopy('expired')} className="pwa-reminder-btn is-danger">
              <span>Expired (&ge; 30 Hari)</span>
              {copiedType === 'expired' ? (
                <HiOutlineCheck size={18} style={{ color: '#16a34a' }} />
              ) : (
                <HiOutlineClipboardDocument size={18} style={{ color: '#f87171' }} />
              )}
            </button>
          </div>

          <div className="pwa-reminder-preview">
            {generateReminderText(selectedPreview)}
          </div>
        </div>
      </div>
    </div>
  )
}

const ImportExcelModal = ({ isOpen, onClose, onImportSuccess, showToast, currentUserName }) => {
  const [isDragOver, setIsDragOver] = useState(false)
  const [fileName, setFileName] = useState('')
  const [previewRows, setPreviewRows] = useState([])
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) {
      setFileName('')
      setPreviewRows([])
      setIsDragOver(false)
      setIsCheckingDuplicates(false)
      setIsUploading(false)
    }
  }, [isOpen])

  const summary = useMemo(() => {
    const total = previewRows.length
    const ready = previewRows.filter((r) => !r.willSkip).length
    const skipped = previewRows.filter((r) => r.willSkip).length
    const pdiCount = previewRows.filter((r) => !r.willSkip && r.status_proses === 'PDI').length
    const pktCount = previewRows.filter((r) => !r.willSkip && r.status_proses === 'PKT').length
    const cvCount = previewRows.filter((r) => !r.willSkip && r.type === 'Commercial Vehicle').length
    const pcCount = previewRows.filter((r) => !r.willSkip && r.type === 'Passenger Car').length
    return { total, ready, skipped, pdiCount, pktCount, cvCount, pcCount }
  }, [previewRows])

  if (!isOpen) return null

  const handleDownloadTemplate = () => {
    const templateData = [
      {
        'Tanggal DO': '2026-11-01',
        'Nama Pelanggan': 'BUDI SANTOSO',
        'Tanggal Kirim': '',
        'Handphone': '081234567890',
        'Tgl.Lahir': '1988-05-14',
        'Merk/kendaraan': 'XPANDER ULTIMATE CVT',
        'No Rangka': 'MK2NCWPARNJ001234',
        'No Mesin': '4A91U12345',
        'Alamat': 'JL. MARGAHAYU RAYA NO. 10, BEKASI TIMUR',
        'Salesman': 'ANDI WIJAYA',
        'SPV': 'RIZKY PRATAMA',
        'Sumber Informasi': 'SHOWROOM EVENT'
      },
      {
        'Tanggal DO': '2026-11-05',
        'Nama Pelanggan': 'PT LOGISTIK NUSANTARA',
        'Tanggal Kirim': '2026-11-08',
        'Handphone': '081398765432',
        'Tgl.Lahir': '1980-01-20',
        'Merk/kendaraan': 'COLT DIESEL FE 74 HD',
        'No Rangka': 'MHMFE74P5NK005678',
        'No Mesin': '4D34T98765',
        'Alamat': 'KAWASAN INDUSTRI MM2100 CIKARANG',
        'Salesman': 'DEDI KURNIAWAN',
        'SPV': 'HENDRA GUNAWAN',
        'Sumber Informasi': 'FLEET CANVASSING'
      }
    ]

    const ws = XLSX.utils.json_to_sheet(templateData)
    ws['!cols'] = [
      { wch: 14 },
      { wch: 24 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 26 },
      { wch: 22 },
      { wch: 16 },
      { wch: 36 },
      { wch: 20 },
      { wch: 20 },
      { wch: 20 }
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template Penjualan')
    XLSX.writeFile(wb, 'Template_Import_Penjualan_Garansi.xlsx')
  }

  const pickCell = (rowObj, candidateKeys) => {
    const entries = Object.entries(rowObj)
    for (const candidate of candidateKeys) {
      const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '')
      for (const [k, v] of entries) {
        const normKey = String(k).toLowerCase().replace(/[^a-z0-9]/g, '')
        if (normKey === normCandidate) {
          return v
        }
      }
    }
    return ''
  }

  const processExcelFile = async (file) => {
    if (!file) return
    setFileName(file.name)
    setIsCheckingDuplicates(true)

    try {
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
      const firstSheetName = workbook.SheetNames[0]
      const worksheet = workbook.Sheets[firstSheetName]
      const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: '' })

      if (!rawJson || rawJson.length === 0) {
        showToast('File Excel kosong atau format tidak terbaca.', 'error')
        setPreviewRows([])
        setIsCheckingDuplicates(false)
        return
      }

      const mapped = []
      const seenInFile = new Set()

      rawJson.forEach((raw, idx) => {
        const nama = String(pickCell(raw, ['Nama Pelanggan', 'Nama Konsumen', 'Nama', 'Customer Name']) || '').trim()
        const noRangka = String(pickCell(raw, ['No Rangka', 'No. Rangka', 'Nomor Rangka', 'Rangka', 'Chassis Number', 'VIN']) || '')
          .trim()
          .toUpperCase()

        if (!nama && !noRangka) return

        const pdiDate = normalizeDateStr(pickCell(raw, ['Tanggal DO', 'Tgl DO', 'PDI Date', 'Tanggal PDI', 'Tgl PDI']))
        const pktDate = normalizeDateStr(pickCell(raw, ['Tanggal Kirim', 'Tgl Kirim', 'PKT Date', 'Tanggal PKT', 'Tgl PKT', 'Tanggal Warranty']))
        const birthday = normalizeDateStr(pickCell(raw, ['Tgl.Lahir', 'Tgl Lahir', 'Tanggal Lahir', 'Birthday']))
        const phone = String(pickCell(raw, ['Handphone', 'No HP', 'No Telp', 'Phone', 'Telepon', 'Telp', 'WhatsApp']) || '').trim()
        const kendaraan = String(pickCell(raw, ['Merk/kendaraan', 'Merk/Kendaraan', 'Kendaraan', 'Type Kendaraan', 'Model']) || '').trim()
        const noMesin = String(pickCell(raw, ['No Mesin', 'No. Mesin', 'Nomor Mesin', 'Engine Number']) || '').trim().toUpperCase()
        const alamat = String(pickCell(raw, ['Alamat', 'Address']) || '').trim()
        const salesman = String(pickCell(raw, ['Salesman', 'Sales', 'Nama Sales']) || '').trim()
        const spv = String(pickCell(raw, ['SPV', 'Supervisor', 'Nama SPV']) || '').trim()
        const sumber = String(pickCell(raw, ['Sumber Informasi', 'Sumber', 'Source']) || '').trim()

        const type = resolveVehicleTypeFromRangka(noRangka)
        const statusProses = pktDate ? 'PKT' : 'PDI'
        const statusFollowUp = statusProses === 'PKT' ? 'PERLU FOLLOW UP' : null

        const isDuplicateInFile = noRangka ? seenInFile.has(noRangka) : false
        if (noRangka) seenInFile.add(noRangka)

        mapped.push({
          rowIndex: idx + 1,
          nama,
          no_rangka: noRangka,
          no_mesin: noMesin,
          phone,
          birthday,
          alamat,
          kendaraan,
          salesman,
          spv,
          sumber,
          pdi_date: pdiDate,
          pkt_date: pktDate,
          type,
          status_proses: statusProses,
          status_follow_up: statusFollowUp,
          isDuplicateInFile,
          isDuplicateInDb: false,
          isValid: Boolean(nama && noRangka)
        })
      })

      const rangkaList = mapped.map((r) => r.no_rangka).filter(Boolean)
      let existingInDbSet = new Set()

      if (rangkaList.length > 0) {
        try {
          const res = await fetch(`${API_BASE_URL}/vehicle-sales/check-duplicates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ no_rangka_list: rangkaList })
          })
          const json = await res.json()
          if (json.success && Array.isArray(json.existing)) {
            existingInDbSet = new Set(json.existing.map((r) => String(r).toUpperCase().trim()))
          }
        } catch (err) {
          console.error('Failed checking duplicates:', err)
        }
      }

      const finalRows = mapped.map((r) => {
        const isDuplicateInDb = existingInDbSet.has(r.no_rangka)
        const willSkip = !r.isValid || r.isDuplicateInFile || isDuplicateInDb
        return {
          ...r,
          isDuplicateInDb,
          willSkip
        }
      })

      setPreviewRows(finalRows)
    } catch (err) {
      console.error('Excel parse error:', err)
      showToast('Gagal membaca file Excel. Pastikan format .xlsx / .xls / .csv valid.', 'error')
    } finally {
      setIsCheckingDuplicates(false)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) processExcelFile(file)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processExcelFile(file)
  }

  const handleSubmitImport = async () => {
    const validNewRows = previewRows.filter((r) => !r.willSkip)
    if (validNewRows.length === 0) {
      showToast('Tidak ada data baru untuk diupload (semua data duplikat atau kosong).', 'error')
      return
    }

    setIsUploading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/vehicle-sales/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: previewRows,
          user_pencatat: currentUserName || 'Admin Portal'
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast(json.message || 'Import Excel berhasil!')
        onImportSuccess()
        onClose()
      } else {
        showToast(json.message || 'Gagal mengimport data.', 'error')
      }
    } catch (err) {
      console.error('Import error:', err)
      showToast('Terjadi kesalahan jaringan saat upload data.', 'error')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="pwa-modal-backdrop" onClick={onClose}>
      <div className="pwa-modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="pwa-modal-header">
          <h2 className="pwa-modal-title">
            <RiFileExcel2Line size={20} style={{ color: '#22c55e' }} />
            <span>Import Data Penjualan (Excel)</span>
          </h2>
          <button type="button" onClick={onClose} className="pwa-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pwa-modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.45 }}>
              Upload file Excel (<strong>.xlsx, .xls, .csv</strong>). Data unik berdasarkan <strong>No Rangka</strong> (duplikat otomatis di-skip).
              <br />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                • Tanggal Kirim kosong = <strong>PDI</strong> | Tanggal Kirim isi = <strong>PKT</strong> • Rangka diawali <strong>MH</strong> = Commercial Vehicle
              </span>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="pwa-btn"
              style={{ backgroundColor: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}
            >
              <HiOutlineArrowDownTray size={16} />
              <span>Download Template Excel</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />

          <div
            className={`pwa-dropzone ${isDragOver ? 'is-dragover' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragOver(true)
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
          >
            <div className="pwa-dropzone-icon">
              <HiOutlineArrowUpTray size={24} />
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>
              {fileName ? `File Terpilih: ${fileName}` : 'Drag & Drop file Excel di sini, atau klik untuk memilih file'}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
              Kolom: Tanggal DO, Nama Pelanggan, Tanggal Kirim, Handphone, Tgl.Lahir, Merk/kendaraan, No Rangka, No Mesin, Alamat, Salesman, SPV, Sumber Informasi
            </div>
          </div>

          {isCheckingDuplicates && (
            <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.84rem', color: '#475569' }}>
              Memproses preview & memeriksa duplikasi No. Rangka...
            </div>
          )}

          {!isCheckingDuplicates && previewRows.length > 0 && (
            <>
              <div className="pwa-import-stats">
                <div className="pwa-stat-box">
                  <span className="pwa-stat-label">Total Baris</span>
                  <span className="pwa-stat-num">{summary.total}</span>
                </div>
                <div className="pwa-stat-box" style={{ borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' }}>
                  <span className="pwa-stat-label" style={{ color: '#15803d' }}>Siap Disimpan (Baru)</span>
                  <span className="pwa-stat-num" style={{ color: '#15803d' }}>{summary.ready}</span>
                </div>
                <div className="pwa-stat-box" style={{ borderColor: '#fecdd3', backgroundColor: '#fff1f2' }}>
                  <span className="pwa-stat-label" style={{ color: '#be123c' }}>Duplikat / Skip</span>
                  <span className="pwa-stat-num" style={{ color: '#be123c' }}>{summary.skipped}</span>
                </div>
                <div className="pwa-stat-box">
                  <span className="pwa-stat-label">Status (PDI / PKT)</span>
                  <span className="pwa-stat-num" style={{ fontSize: '0.95rem' }}>
                    {summary.pdiCount} PDI • {summary.pktCount} PKT
                  </span>
                </div>
                <div className="pwa-stat-box">
                  <span className="pwa-stat-label">Tipe (PC / CV)</span>
                  <span className="pwa-stat-num" style={{ fontSize: '0.95rem' }}>
                    {summary.pcCount} PC • {summary.cvCount} CV
                  </span>
                </div>
              </div>

              <div className="pwa-preview-table-wrap">
                <table className="pwa-preview-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Ket. Upload</th>
                      <th>Status</th>
                      <th>Tipe</th>
                      <th>Tgl DO (PDI)</th>
                      <th>Tgl Kirim (PKT)</th>
                      <th>Nama Pelanggan</th>
                      <th>No Rangka</th>
                      <th>No Mesin</th>
                      <th>Merk / Kendaraan</th>
                      <th>Handphone</th>
                      <th>Salesman</th>
                      <th>SPV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row) => (
                      <tr key={row.rowIndex} className={row.willSkip ? 'row-duplicate' : ''}>
                        <td>{row.rowIndex}</td>
                        <td>
                          {row.willSkip ? (
                            <span className="pwa-status-badge status-pdi">
                              {row.isDuplicateInDb
                                ? 'DUPLIKAT DB (SKIP)'
                                : row.isDuplicateInFile
                                  ? 'DUPLIKAT FILE (SKIP)'
                                  : 'TIDAK VALID'}
                            </span>
                          ) : (
                            <span className="pwa-status-badge status-pkt">BARU</span>
                          )}
                        </td>
                        <td>
                          <span className={`pwa-status-badge ${row.status_proses === 'PKT' ? 'status-pkt' : 'status-pdi'}`}>
                            {row.status_proses}
                          </span>
                        </td>
                        <td>
                          <span className={`pwa-type-pill ${row.type === 'Commercial Vehicle' ? 'is-cv' : 'is-pc'}`}>
                            {row.type === 'Commercial Vehicle' ? 'CV' : 'PC'}
                          </span>
                        </td>
                        <td>{row.pdi_date || '-'}</td>
                        <td>{row.pkt_date || '-'}</td>
                        <td style={{ fontWeight: 700 }}>{row.nama || '-'}</td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{row.no_rangka || '-'}</td>
                        <td style={{ fontFamily: 'monospace' }}>{row.no_mesin || '-'}</td>
                        <td>{row.kendaraan || '-'}</td>
                        <td>{row.phone || '-'}</td>
                        <td>{row.salesman || '-'}</td>
                        <td>{row.spv || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="pwa-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="pwa-btn"
            style={{ backgroundColor: '#f1f5f9', color: '#475569' }}
          >
            Batal
          </button>

          <button
            type="button"
            disabled={isUploading || summary.ready === 0}
            onClick={handleSubmitImport}
            className="pwa-btn"
            style={{ backgroundColor: '#e60012', color: '#ffffff' }}
          >
            <HiOutlineArrowUpTray size={16} />
            <span>
              {isUploading
                ? 'Mengupload Data...'
                : `Submit Upload (${summary.ready} Data Baru)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default function PortalWarrantyActivation() {
  const { user } = usePortalAuth()
  const [items, setItems] = useState([])
  const [pdiReminderList, setPdiReminderList] = useState([])
  const [counts, setCounts] = useState({
    all: 0,
    pdi: 0,
    pkt: 0,
    passenger_car: 0,
    commercial_vehicle: 0,
    pc_pdi: 0,
    cv_pdi: 0
  })

  const [typeFilter, setTypeFilter] = useState('Passenger Car')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [detailData, setDetailData] = useState(null)
  const [warrantyData, setWarrantyData] = useState(null)
  const [isReminderOpen, setIsReminderOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })
  const searchInputRef = useRef(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast((prev) => (prev.message === message ? { show: false, message: '', type: 'success' } : prev))
    }, 3500)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const fetchVehicleSales = useCallback(async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams()
      params.append('mode', 'warranty')
      if (typeFilter !== 'all') params.append('type', typeFilter)
      if (debouncedSearchQuery.trim()) params.append('search', debouncedSearchQuery.trim())

      const res = await fetch(`${API_BASE_URL}/vehicle-sales?${params.toString()}`)
      const json = await res.json()
      if (json.success) {
        setItems(json.data || [])
        setPdiReminderList(json.pdi_list || [])
        if (json.counts) setCounts(json.counts)
      } else {
        showToast('Gagal memuat data penjualan kendaraan.', 'error')
      }
    } catch (err) {
      console.error('Error fetching vehicle sales:', err)
      showToast('Terjadi kesalahan jaringan saat memuat data.', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [typeFilter, debouncedSearchQuery, showToast])

  useEffect(() => {
    fetchVehicleSales()
  }, [fetchVehicleSales])

  const handleSaveWarranty = async (updatedData) => {
    setIsSaving(true)
    try {
      const res = await fetch(`${API_BASE_URL}/vehicle-sales/${updatedData.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status_proses: 'PKT',
          pkt_date: updatedData.pkt_date,
          user_pencatat: user?.name || 'Admin Portal'
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast(`Status garansi ${updatedData.nama} berhasil diubah menjadi PKT!`)
        setWarrantyData(null)
        fetchVehicleSales()
      } else {
        showToast(json.message || 'Gagal menyimpan perubahan status.', 'error')
      }
    } catch (err) {
      console.error('Error updating warranty:', err)
      showToast('Terjadi kesalahan jaringan.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="pwa-page">
      <div className="pwa-header">
        <div className="pwa-header-left">
          <div className="pwa-header-icon">
            <HiOutlineShieldCheck size={24} />
          </div>
          <div>
            <h1 className="pwa-title">Cek Aktifasi Garansi</h1>
            <p className="pwa-subtitle">
              Ubah status PDI menjadi PKT dan atur tanggal warranty.
            </p>
          </div>
        </div>

        <div className="pwa-header-actions">
          <div className="pwa-search-box">
            <HiOutlineMagnifyingGlass size={15} className="pwa-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, rangka, sales..."
              className="pwa-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="pwa-search-clear"
                title="Reset pencarian"
              >
                <HiOutlineXMark size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsReminderOpen(true)}
            className="pwa-btn pwa-btn-reminder"
            title="Copy Reminder WA Belum Warranty"
          >
            <HiOutlineChatBubbleLeftEllipsis size={16} />
            <span>({counts.pdi}) Belum Warranty</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="pwa-btn pwa-btn-import"
            title="Import Data dari File Excel"
          >
            <HiOutlineArrowUpTray size={16} />
            <span>Import Excel</span>
          </button>
        </div>
      </div>

      <div className="pwa-table-card">
        <div className="pwa-type-tabs">
          <button
            type="button"
            onClick={() => setTypeFilter('Passenger Car')}
            className={`pwa-type-tab ${typeFilter === 'Passenger Car' ? 'is-active' : ''}`}
          >
            <RiCarLine size={16} />
            <span>Passenger Car (PC)</span>
            <span className="pwa-type-tab-count">{counts.pc_pdi ?? 0}</span>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Commercial Vehicle')}
            className={`pwa-type-tab ${typeFilter === 'Commercial Vehicle' ? 'is-active' : ''}`}
          >
            <RiTruckLine size={16} />
            <span>Commercial Vehicle (CV)</span>
            <span className="pwa-type-tab-count">{counts.cv_pdi ?? 0}</span>
          </button>
        </div>

        <div className="pwa-table-head">
          <div>Nama Konsumen</div>
          <div>Kendaraan / No. Rangka</div>
          <div>Sales / SPV</div>
          <div>Status / Umur</div>
          <div className="pwa-head-right">Action</div>
        </div>

        <div className="pwa-table-body">
          {isLoading ? (
            <div className="pwa-empty-state">
              <div className="pwa-spinner" />
              <span>Memuat data garansi kendaraan...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="pwa-empty-state">
              <HiOutlineShieldExclamation size={36} className="pwa-empty-icon" />
              <div style={{ fontWeight: 700, color: '#334155', fontSize: '0.92rem' }}>
                Tidak ada data ditemukan
              </div>
              <div style={{ fontSize: '0.8rem', maxWidth: '420px' }}>
                Belum ada data pada filter ini atau silakan klik tombol <strong>Import Excel</strong> di pojok kanan atas untuk mengunggah data penjualan baru.
              </div>
            </div>
          ) : (
            items.map((item) => {
              const ageInfo = calculateAge(item.pdi_date, item.pkt_date, item.status_proses)
              return (
                <div
                  key={item.id}
                  onClick={() => setDetailData(item)}
                  className="pwa-row"
                >
                  <div>
                    <div className="pwa-customer-name">{item.nama}</div>
                    <div className="pwa-customer-meta">
                      <span className="pwa-phone-text">{item.phone || '-'}</span>
                      <span className={`pwa-type-pill ${item.type === 'Commercial Vehicle' ? 'is-cv' : 'is-pc'}`}>
                        {item.type === 'Commercial Vehicle' ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <RiTruckLine size={11} /> CV
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <RiCarLine size={11} /> PC
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="pwa-vehicle-name">{item.kendaraan || '-'}</div>
                    <div className="pwa-rangka-text">{item.no_rangka}</div>
                  </div>

                  <div>
                    <div className="pwa-sales-name">{item.salesman || '-'}</div>
                    <div className="pwa-spv-name">SPV: {item.spv || '-'}</div>
                  </div>

                  <div className="pwa-status-col">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <span className={`pwa-status-badge ${item.status_proses === 'PKT' ? 'status-pkt' : 'status-pdi'}`}>
                        {item.status_proses}
                      </span>
                      <span className={`pwa-age-text ${getAgeClass(ageInfo.days, item.status_proses)}`}>
                        {ageInfo.text}
                      </span>
                    </div>
                    <span className="pwa-date-sub">
                      PDI: {item.pdi_date ? String(item.pdi_date).substring(0, 10) : '-'}
                      {item.pkt_date ? ` → PKT: ${String(item.pkt_date).substring(0, 10)}` : ''}
                    </span>
                  </div>

                  <div className="pwa-action-col">
                    <button
                      type="button"
                      disabled={item.status_proses === 'PKT'}
                      onClick={(e) => {
                        e.stopPropagation()
                        setWarrantyData(item)
                      }}
                      className="pwa-warranty-btn"
                    >
                      {item.status_proses === 'PKT' ? 'Sudah PKT' : 'Warranty'}
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <DetailKonsumenModal
        isOpen={Boolean(detailData)}
        data={detailData}
        onClose={() => setDetailData(null)}
        setWarrantyData={setWarrantyData}
        onNext={
          detailData
            ? () => {
              const idx = items.findIndex((s) => s.id === detailData.id)
              if (idx >= 0 && idx < items.length - 1) {
                setDetailData(items[idx + 1])
              }
            }
            : null
        }
      />

      <WarrantyModal
        isOpen={Boolean(warrantyData)}
        data={warrantyData}
        onClose={() => setWarrantyData(null)}
        onSave={handleSaveWarranty}
        isLoading={isSaving}
      />

      <ReminderModal
        isOpen={isReminderOpen}
        onClose={() => setIsReminderOpen(false)}
        pdiItems={pdiReminderList}
      />

      <ImportExcelModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportSuccess={fetchVehicleSales}
        showToast={showToast}
        currentUserName={user?.name}
      />

      {toast.show && (
        <div className={`pwa-toast ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          {toast.type === 'error' ? <HiOutlineShieldExclamation size={18} /> : <HiOutlineCheck size={18} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
