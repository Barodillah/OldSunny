import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  HiOutlineMagnifyingGlass,
  HiOutlineArrowPath,
  HiOutlineXMark,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineCalendarDays,
  HiOutlineClipboardDocument,
  HiOutlineCheck,
  HiOutlineClock,
  HiOutlineExclamationTriangle,
  HiOutlineGlobeAlt,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineArrowUpTray,
  HiOutlineArrowDownTray,
  HiOutlineUsers,
  HiOutlineStar,
  HiOutlineTrash
} from 'react-icons/hi2'
import { RiCarLine, RiFileExcel2Line } from 'react-icons/ri'
import './PortalDataBooking.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]
const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const SAMSAT_URLS = [
  { provinsi: 'Jawa Barat', url: 'https://bapenda.jabarprov.go.id/infopkb/' },
  { provinsi: 'DKI Jakarta', url: 'https://samsat-pkb2.jakarta.go.id/' },
  { provinsi: 'Banten', url: 'https://infopkb.bantenprov.go.id/' },
  { provinsi: 'Jawa Tengah', url: 'https://dppad.jatengprov.go.id/info-pajak-kendaraan/' },
  { provinsi: 'Jawa Timur', url: 'https://info.dipendajatim.go.id/esamsat/' },
  { provinsi: 'Nasional (e-Samsat)', url: 'https://e-samsat.id/' }
]

function formatNopolClean(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function getTodayIso() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function getRegionInfo(nopol) {
  if (!nopol) return null
  const clean = formatNopolClean(nopol)
  const match = clean.match(/^([A-Z]{1,2})(\d+)([A-Z]*)$/)
  if (!match) return null

  const prefix = match[1]
  const suffix = match[3] || ''
  const firstSuffix = suffix ? suffix[0] : ''

  if (prefix === 'B') {
    const subMap = {
      B: { detail: 'Jakarta Barat', provinsi: 'DKI Jakarta' },
      P: { detail: 'Jakarta Pusat', provinsi: 'DKI Jakarta' },
      S: { detail: 'Jakarta Selatan', provinsi: 'DKI Jakarta' },
      T: { detail: 'Jakarta Timur', provinsi: 'DKI Jakarta' },
      U: { detail: 'Jakarta Utara', provinsi: 'DKI Jakarta' },
      E: { detail: 'Depok', provinsi: 'Jawa Barat' },
      Z: { detail: 'Depok', provinsi: 'Jawa Barat' },
      K: { detail: 'Bekasi Kota', provinsi: 'Jawa Barat' },
      F: { detail: 'Bekasi Kabupaten', provinsi: 'Jawa Barat' },
      C: { detail: 'Tangerang Kota', provinsi: 'Banten' },
      V: { detail: 'Tangerang Kota', provinsi: 'Banten' },
      G: { detail: 'Tangerang Kabupaten', provinsi: 'Banten' },
      N: { detail: 'Tangerang Kabupaten', provinsi: 'Banten' },
      W: { detail: 'Tangerang Selatan', provinsi: 'Banten' }
    }
    if (firstSuffix && subMap[firstSuffix]) {
      return subMap[firstSuffix]
    }
    return { detail: 'Jadetabek', provinsi: 'DKI / Jabar / Banten' }
  }

  const prefixMap = {
    D: { detail: 'Bandung Raya', provinsi: 'Jawa Barat' },
    F: { detail: 'Bogor / Sukabumi / Cianjur', provinsi: 'Jawa Barat' },
    T: { detail: 'Karawang / Purwakarta / Subang', provinsi: 'Jawa Barat' },
    E: { detail: 'Cirebon / Indramayu / Majalengka', provinsi: 'Jawa Barat' },
    Z: { detail: 'Garut / Tasikmalaya / Sumedang', provinsi: 'Jawa Barat' },
    A: { detail: 'Serang / Cilegon / Pandeglang', provinsi: 'Banten' }
  }

  return prefixMap[prefix] || null
}

function getTimeAgo(dateStr) {
  if (!dateStr) return null
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return null
  const now = new Date()
  const diffDays = Math.floor(Math.abs(now - date) / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return 'Hari ini'
  if (diffDays < 30) return `${diffDays} hari yang lalu`
  const diffMonths = Math.floor(diffDays / 30)
  if (diffMonths < 12) return `${diffMonths} bulan yang lalu`
  return `${Math.floor(diffMonths / 12)} tahun yang lalu`
}

function getStatusBadgeClass(status) {
  const s = String(status || 'REQUEST').toUpperCase()
  if (s === 'BOOKING') return 'dbk-status-badge dbk-status-booking'
  if (s === 'UBAH') return 'dbk-status-badge dbk-status-ubah'
  if (s === 'DATANG' || s === 'SELESAI') return 'dbk-status-badge dbk-status-datang'
  if (s === 'WALK IN' || s === 'WALK-IN' || s === 'WALKIN') return 'dbk-status-badge dbk-status-walkin'
  if (s === 'CANCEL' || s === 'BATAL') return 'dbk-status-badge dbk-status-cancel'
  return 'dbk-status-badge dbk-status-request'
}

function resolveTipeKonsumen(item) {
  const raw = String(item?.tipe_konsumen || '').trim()
  if (raw === 'Prioritas' || raw === 'Loyal' || raw === 'Biasa') return raw
  const p = Number(item?.prioritas || 1)
  if (p === 3) return 'Prioritas'
  if (p === 2) return 'Loyal'
  return 'Biasa'
}

function CustomTaxDatePicker({ currentDate, onSelect, onClose }) {
  const todayStr = useMemo(() => getTodayIso(), [])
  const initDate = useMemo(() => {
    if (currentDate && /^\d{4}-\d{2}-\d{2}/.test(currentDate)) {
      const [y, m, d] = currentDate.substring(0, 10).split('-').map(Number)
      return new Date(y, m - 1, d)
    }
    return new Date()
  }, [currentDate])

  const [viewYear, setViewYear] = useState(initDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initDate.getMonth())

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const daysInPrev = new Date(viewYear, viewMonth, 0).getDate()
    const list = []

    for (let i = firstDay - 1; i >= 0; i--) {
      list.push({ day: daysInPrev - i, isCurrent: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      list.push({
        day: d,
        iso,
        isCurrent: true,
        isSelected: currentDate === iso,
        isToday: todayStr === iso
      })
    }
    const total = list.length > 35 ? 42 : 35
    const rem = total - list.length
    for (let i = 1; i <= rem; i++) {
      list.push({ day: i, isCurrent: false })
    }
    return list
  }, [viewYear, viewMonth, currentDate, todayStr])

  return (
    <div
      className="dbk-datepicker-popover"
      style={{ right: 0, left: 'auto' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="dbk-dp-header">
        <button type="button" className="dbk-nav-arrow-btn" onClick={prevMonth}>
          <HiOutlineChevronLeft size={15} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="dbk-dp-title">{MONTH_NAMES[viewMonth]}</span>
          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            style={{
              border: '1px solid #e5e7eb',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 700,
              padding: '2px 4px',
              background: '#ffffff'
            }}
          >
            {Array.from({ length: 15 }, (_, idx) => new Date().getFullYear() - 3 + idx).map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="dbk-nav-arrow-btn" onClick={nextMonth}>
          <HiOutlineChevronRight size={15} />
        </button>
      </div>

      <div className="dbk-dp-weekdays">
        {DAY_NAMES.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="dbk-dp-grid">
        {cells.map((c, idx) =>
          !c.isCurrent ? (
            <div key={idx} className="dbk-dp-day is-muted">
              {c.day}
            </div>
          ) : (
            <button
              key={c.iso}
              type="button"
              onClick={() => onSelect(c.iso)}
              className={`dbk-dp-day ${c.isSelected ? 'is-selected' : ''} ${c.isToday ? 'is-today' : ''}`}
            >
              {c.day}
            </button>
          )
        )}
      </div>

      <div className="dbk-dp-footer">
        <button
          type="button"
          className="dbk-dp-link-btn"
          onClick={() => onSelect('')}
          style={{ color: '#6b7280' }}
        >
          Kosongkan
        </button>
        <button type="button" className="dbk-dp-link-btn" onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  )
}

export default function PortalKonsumenBooking() {
  const [data, setData] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const limit = 20

  const [showPajakDropdown, setShowPajakDropdown] = useState(false)
  const pajakDropdownRef = useRef(null)

  const [showModal, setShowModal] = useState(false)
  const [selectedKonsumen, setSelectedKonsumen] = useState(null)
  const [formData, setFormData] = useState({
    pajak_stnk: '',
    pajak_tnkb: '',
    tipe_konsumen: 'Biasa'
  })
  const [isSaving, setIsSaving] = useState(false)
  const [showStnkPicker, setShowStnkPicker] = useState(false)
  const [showTnkbPicker, setShowTnkbPicker] = useState(false)
  const [copiedField, setCopiedField] = useState(null)

  const [historyList, setHistoryList] = useState([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false)

  const [showUploadModal, setShowUploadModal] = useState(false)
  const [uploadPreview, setUploadPreview] = useState([])
  const [isProcessing, setIsProcessing] = useState(false)

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast((prev) => (prev.message === message ? { show: false, message: '', type: 'success' } : prev))
    }, 3000)
  }, [])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (pajakDropdownRef.current && !pajakDropdownRef.current.contains(e.target)) {
        setShowPajakDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const fetchData = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/konsumen-bookings`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success && Array.isArray(json.data)) {
        setData(json.data)
      } else {
        setData([])
      }
    } catch {
      setData([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const stats = useMemo(() => {
    let emptyPajak = 0
    let biasa = 0
    let loyal = 0
    let prioritas = 0

    data.forEach((item) => {
      const stnk = item.pajak_stnk || item.one_year
      const tnkb = item.pajak_tnkb || item.five_year
      if (!stnk || !tnkb) emptyPajak += 1
      const tipe = resolveTipeKonsumen(item)
      if (tipe === 'Prioritas') prioritas += 1
      else if (tipe === 'Loyal') loyal += 1
      else biasa += 1
    })

    const total = data.length
    return {
      total,
      empty_pajak: emptyPajak,
      biasa,
      loyal,
      prioritas,
      biasaPct: total > 0 ? Math.round((biasa / total) * 100) : 0,
      loyalPct: total > 0 ? Math.round((loyal / total) * 100) : 0,
      prioritasPct: total > 0 ? Math.round((prioritas / total) * 100) : 0
    }
  }, [data])

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase()
    const cleanQ = q.replace(/\s+/g, '')

    return data.filter((item) => {
      const stnk = item.pajak_stnk || item.one_year
      const tnkb = item.pajak_tnkb || item.five_year
      const tipe = resolveTipeKonsumen(item)

      if (filter === 'empty_pajak') {
        if (stnk && tnkb) return false
      } else if (filter === 'biasa') {
        if (tipe !== 'Biasa') return false
      } else if (filter === 'loyal') {
        if (tipe !== 'Loyal') return false
      } else if (filter === 'prioritas') {
        if (tipe !== 'Prioritas') return false
      }

      if (!q) return true
      const nopol = String(item.no_polisi || item.nopol || '').toLowerCase()
      const cleanNopol = nopol.replace(/\s+/g, '')
      const nama = String(item.nama || '').toLowerCase()
      const phone = String(item.phone || item.telp || '').toLowerCase()
      const kendaraan = String(item.kendaraan || '').toLowerCase()

      return (
        nopol.includes(q) ||
        cleanNopol.includes(cleanQ) ||
        nama.includes(q) ||
        phone.includes(q) ||
        kendaraan.includes(q)
      )
    })
  }, [data, search, filter])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / limit))
  const currentPage = Math.min(page, totalPages)
  const paginatedData = filteredData.slice((currentPage - 1) * limit, currentPage * limit)

  const handleCopy = (text, field) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopiedField(field)
    setTimeout(() => setCopiedField(null), 1800)
  }

  const handleRowClick = async (item) => {
    setSelectedKonsumen(item)
    const currentTipe = resolveTipeKonsumen(item)
    setFormData({
      pajak_stnk: item.pajak_stnk || item.one_year || '',
      pajak_tnkb: item.pajak_tnkb || item.five_year || '',
      tipe_konsumen: currentTipe
    })
    setShowStnkPicker(false)
    setShowTnkbPicker(false)
    setHistoryList([])
    setIsHistoryExpanded(false)
    setShowModal(true)
    setIsHistoryLoading(true)

    try {
      const res = await fetch(`${API_BASE_URL}/portal/konsumen-bookings/${item.id}`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success) {
        const list = Array.isArray(json.bookings) ? json.bookings : []
        setHistoryList(list)
        if (list.length >= 4 && currentTipe === 'Biasa') {
          setFormData((prev) => ({ ...prev, tipe_konsumen: 'Loyal' }))
        }
      }
    } catch {
      setHistoryList([])
    } finally {
      setIsHistoryLoading(false)
    }
  }

  const handleNextData = () => {
    if (!selectedKonsumen || paginatedData.length === 0) return
    const idx = paginatedData.findIndex((row) => row.id === selectedKonsumen.id)
    if (idx !== -1 && idx < paginatedData.length - 1) {
      handleRowClick(paginatedData[idx + 1])
    }
  }

  const handleSave = async () => {
    if (!selectedKonsumen) return
    setIsSaving(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/konsumen-bookings/${selectedKonsumen.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          pajak_stnk: formData.pajak_stnk || null,
          pajak_tnkb: formData.pajak_tnkb || null,
          tipe_konsumen: formData.tipe_konsumen
        })
      })
      const json = await res.json()
      if (json.success) {
        setShowModal(false)
        showToast('Data konsumen berhasil disimpan')
        window.dispatchEvent(new Event('wa-followup-updated'))
        fetchData()
      } else {
        showToast(json.message || 'Gagal menyimpan data', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result
        const wb = XLSX.read(bstr, { type: 'binary' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const raw = XLSX.utils.sheet_to_json(ws)

        const normalized = raw
          .map((row) => {
            const norm = {}
            Object.keys(row).forEach((key) => {
              const low = key.toLowerCase().trim()
              if (low.includes('rangka') || low.includes('vin')) {
                norm.no_rangka = String(row[key]).trim().toUpperCase()
              }
              if (low.includes('stnk') || low.includes('nopol') || low.includes('polisi')) {
                norm.no_polisi = formatNopolClean(row[key])
              }
            })
            return norm
          })
          .filter((r) => r.no_rangka && r.no_polisi)

        setUploadPreview(normalized)
      } catch {
        showToast('Gagal membaca file Excel', 'error')
      }
    }
    reader.readAsBinaryString(file)
  }

  const downloadTemplate = () => {
    const templateData = [{ 'No Rangka': 'MHMM3...', 'No Polisi': 'B1234XYZ' }]
    const ws = XLSX.utils.json_to_sheet(templateData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'template_upload_stnk.xlsx')
  }

  const handleBulkUpload = async () => {
    if (uploadPreview.length === 0) return
    setIsProcessing(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/konsumen-bookings/upload-stnk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          data: uploadPreview.map((r) => ({ no_rangka: r.no_rangka, no_polisi: r.no_polisi }))
        })
      })
      const json = await res.json()
      if (json.success) {
        setShowUploadModal(false)
        setUploadPreview([])
        showToast(json.message || 'Data STNK berhasil diproses')
        fetchData()
      } else {
        showToast(json.message || 'Gagal mengunggah data STNK', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan sistem', 'error')
    } finally {
      setIsProcessing(false)
    }
  }

  const renderTipeKonsumenCell = (item) => {
    const tipe = resolveTipeKonsumen(item)
    if (tipe === 'Prioritas') return <span className="kbk-prio-pill is-prioritas">Prioritas</span>
    if (tipe === 'Loyal') return <span className="kbk-prio-pill is-loyal">Loyal</span>
    return <span style={{ color: '#9ca3af', fontSize: 12 }}>Biasa</span>
  }

  const selectedNopol = selectedKonsumen ? selectedKonsumen.no_polisi || selectedKonsumen.nopol : ''
  const regionInfo = selectedNopol ? getRegionInfo(selectedNopol) : null

  return (
    <div className="dbk-page">
      <div className="dbk-header">
        <div className="dbk-header-left">
          <div className="dbk-header-icon">
            <HiOutlineUsers size={22} />
          </div>
          <div className="dbk-header-text">
            <h1 className="dbk-title">Data Konsumen Booking</h1>
            <p className="dbk-subtitle">
              Kelola dan pantau seluruh data pelanggan booking dari chatbot maupun manual.
            </p>
          </div>
        </div>

        <div className="dbk-header-actions">
          <div ref={pajakDropdownRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowPajakDropdown((prev) => !prev)}
              className="dbk-btn dbk-btn-white"
            >
              <HiOutlineGlobeAlt size={16} style={{ color: '#3b82f6' }} />
              <span>Cek Pajak</span>
              <HiOutlineChevronDown
                size={14}
                style={{
                  transform: showPajakDropdown ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.16s ease'
                }}
              />
            </button>

            {showPajakDropdown && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 6px)',
                  width: 224,
                  backgroundColor: '#ffffff',
                  border: '1px solid #f3f4f6',
                  borderRadius: 10,
                  boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.12)',
                  zIndex: 60,
                  padding: 6
                }}
              >
                {SAMSAT_URLS.map((item, idx) => (
                  <a
                    key={idx}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowPajakDropdown(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#374151',
                      textDecoration: 'none'
                    }}
                  >
                    <span>Samsat {item.provinsi}</span>
                    <HiOutlineArrowTopRightOnSquare size={14} style={{ color: '#9ca3af' }} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setUploadPreview([])
              setShowUploadModal(true)
            }}
            className="dbk-btn dbk-btn-red"
          >
            <HiOutlineArrowUpTray size={16} />
            <span>Upload STNK</span>
          </button>
        </div>
      </div>

      <div className="kbk-stats-grid">
        <div
          onClick={() => {
            setFilter((prev) => (prev === 'empty_pajak' ? 'all' : 'empty_pajak'))
            setPage(1)
          }}
          className={`kbk-stat-card is-clickable ${filter === 'empty_pajak' ? 'is-active-red' : ''}`}
        >
          <div className="kbk-stat-icon icon-red">
            <HiOutlineExclamationTriangle size={24} />
          </div>
          <div className="kbk-stat-content">
            <span className="kbk-stat-label">Pajak Belum Update</span>
            <div className="kbk-stat-val-row">
              <span className="kbk-stat-num">{stats.empty_pajak}</span>
              <span className="kbk-stat-unit">Data</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => {
            setFilter((prev) => (prev === 'biasa' ? 'all' : 'biasa'))
            setPage(1)
          }}
          className="kbk-stat-card is-clickable"
          style={filter === 'biasa' ? { borderColor: '#6b7280', backgroundColor: '#f9fafb' } : undefined}
        >
          <div className="kbk-stat-icon icon-gray">
            <HiOutlineStar size={24} />
          </div>
          <div className="kbk-stat-content">
            <div className="kbk-stat-top">
              <span className="kbk-stat-label">Biasa</span>
              <span className="kbk-stat-pct" style={{ color: '#6b7280' }}>
                {stats.biasaPct}%
              </span>
            </div>
            <div className="kbk-stat-val-row">
              <span className="kbk-stat-num">{stats.biasa}</span>
              <span className="kbk-stat-unit">Orang</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => {
            setFilter((prev) => (prev === 'loyal' ? 'all' : 'loyal'))
            setPage(1)
          }}
          className="kbk-stat-card is-clickable"
          style={filter === 'loyal' ? { borderColor: '#3b82f6', backgroundColor: '#eff6ff' } : undefined}
        >
          <div className="kbk-stat-icon icon-blue">
            <HiOutlineStar size={24} />
          </div>
          <div className="kbk-stat-content">
            <div className="kbk-stat-top">
              <span className="kbk-stat-label">Loyal</span>
              <span className="kbk-stat-pct" style={{ color: '#3b82f6' }}>
                {stats.loyalPct}%
              </span>
            </div>
            <div className="kbk-stat-val-row">
              <span className="kbk-stat-num">{stats.loyal}</span>
              <span className="kbk-stat-unit">Orang</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => {
            setFilter((prev) => (prev === 'prioritas' ? 'all' : 'prioritas'))
            setPage(1)
          }}
          className="kbk-stat-card is-clickable"
          style={filter === 'prioritas' ? { borderColor: '#e60012', backgroundColor: '#fef2f2' } : undefined}
        >
          <div className="kbk-stat-icon icon-red">
            <HiOutlineStar size={24} />
          </div>
          <div className="kbk-stat-content">
            <div className="kbk-stat-top">
              <span className="kbk-stat-label">Prioritas</span>
              <span className="kbk-stat-pct" style={{ color: '#e60012' }}>
                {stats.prioritasPct}%
              </span>
            </div>
            <div className="kbk-stat-val-row">
              <span className="kbk-stat-num">{stats.prioritas}</span>
              <span className="kbk-stat-unit">Orang</span>
            </div>
          </div>
        </div>
      </div>

      <div className="kbk-main-card">
        <div className="kbk-toolbar">
          <div className="kbk-search-wrap">
            <HiOutlineMagnifyingGlass size={16} className="kbk-search-icon" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Cari no. polisi, nama, atau no. telepon..."
              className="kbk-search-input"
            />
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all')
                  setPage(1)
                }}
                className="kbk-reset-filter-btn"
              >
                Reset Filter
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={fetchData}
            className="dbk-btn dbk-btn-white"
          >
            <HiOutlineArrowPath size={16} />
            <span>Refresh</span>
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="kbk-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Kendaraan &amp; No. Polisi</th>
                <th>Data Pelanggan</th>
                <th style={{ textAlign: 'center' }}>Pajak STNK (1 Thn)</th>
                <th style={{ textAlign: 'center' }}>Pajak TNKB (5 Thn)</th>
                <th style={{ textAlign: 'center' }}>Tipe Konsumen</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '64px 24px', textAlign: 'center', color: '#6b7280' }}>
                    Memuat data konsumen...
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '64px 24px', textAlign: 'center', color: '#6b7280' }}>
                    Tidak ada data konsumen yang ditemukan.
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, index) => {
                  const nopolVal = item.no_polisi || item.nopol
                  const phoneVal = item.phone || item.telp
                  const stnkVal = item.pajak_stnk || item.one_year
                  const tnkbVal = item.pajak_tnkb || item.five_year
                  return (
                    <tr key={item.id} onClick={() => handleRowClick(item)}>
                      <td style={{ color: '#6b7280' }}>
                        {(currentPage - 1) * limit + index + 1}
                      </td>
                      <td>
                        <div className="kbk-car-cell">
                          <div className="kbk-car-icon-box">
                            <RiCarLine size={16} />
                          </div>
                          <div>
                            <p className="kbk-car-name">{item.kendaraan || '-'}</p>
                            <span className="kbk-nopol-tag">{nopolVal}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#111827' }}>{item.nama || '-'}</div>
                        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{phoneVal || '-'}</div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {stnkVal ? (
                          <span className="kbk-tax-pill-1y">{stnkVal}</span>
                        ) : (
                          <span style={{ color: '#d1d5db' }}>-</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {tnkbVal ? (
                          <span className="kbk-tax-pill-5y">{tnkbVal}</span>
                        ) : (
                          <span style={{ color: '#d1d5db' }}>-</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>{renderTipeKonsumenCell(item)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && filteredData.length > 0 && (
          <div className="kbk-pagination">
            <div style={{ fontSize: 13.5, color: '#6b7280' }}>
              Menampilkan{' '}
              <strong style={{ color: '#111827' }}>{(currentPage - 1) * limit + 1}</strong> hingga{' '}
              <strong style={{ color: '#111827' }}>
                {Math.min(currentPage * limit, filteredData.length)}
              </strong>{' '}
              dari <strong style={{ color: '#111827' }}>{filteredData.length}</strong> data
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="kbk-page-btn"
              >
                <HiOutlineChevronLeft size={15} />
              </button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum
                if (totalPages <= 5) pageNum = i + 1
                else if (currentPage <= 3) pageNum = i + 1
                else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i
                else pageNum = currentPage - 2 + i

                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setPage(pageNum)}
                    className={`kbk-page-btn ${currentPage === pageNum ? 'is-active' : ''}`}
                  >
                    {pageNum}
                  </button>
                )
              })}

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="kbk-page-btn"
              >
                <HiOutlineChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {showModal && selectedKonsumen && (
        <div className="dbk-modal-backdrop" onClick={() => setShowModal(false)}>
          <div
            className="dbk-modal-box"
            style={{ overflow: 'visible' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dbk-modal-top">
              <h3>Detail Konsumen</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="dbk-modal-close-btn"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content" style={{ overflow: 'visible' }}>
              <div className="dbk-info-grid-2x2">
                <div
                  className="dbk-copy-box"
                  onClick={() => handleCopy(selectedKonsumen.nama, 'nama')}
                >
                  <div>
                    <span className="dbk-copy-label">Nama:</span>
                    <span className="dbk-copy-val">{selectedKonsumen.nama || '-'}</span>
                  </div>
                  {copiedField === 'nama' ? (
                    <HiOutlineCheck size={14} style={{ color: '#22c55e' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={14} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => handleCopy(selectedKonsumen.phone || selectedKonsumen.telp, 'phone')}
                >
                  <div>
                    <span className="dbk-copy-label">Telepon / WA:</span>
                    <span className="dbk-copy-val">{selectedKonsumen.phone || selectedKonsumen.telp || '-'}</span>
                  </div>
                  {copiedField === 'phone' ? (
                    <HiOutlineCheck size={14} style={{ color: '#22c55e' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={14} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => handleCopy(selectedKonsumen.kendaraan, 'kendaraan')}
                >
                  <div>
                    <span className="dbk-copy-label">Kendaraan:</span>
                    <span className="dbk-copy-val">{selectedKonsumen.kendaraan || '-'}</span>
                  </div>
                  {copiedField === 'kendaraan' ? (
                    <HiOutlineCheck size={14} style={{ color: '#22c55e' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={14} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => handleCopy(selectedNopol, 'no_polisi')}
                >
                  <div>
                    <span className="dbk-copy-label">No. Polisi:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          backgroundColor: '#ffffff',
                          border: '1px solid #e5e7eb',
                          padding: '1px 6px',
                          fontSize: 12.5
                        }}
                      >
                        {selectedNopol}
                      </span>
                      {regionInfo && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: '#9ca3af',
                            textTransform: 'uppercase'
                          }}
                        >
                          {regionInfo.detail}, {regionInfo.provinsi}
                        </span>
                      )}
                    </div>
                  </div>
                  {copiedField === 'no_polisi' ? (
                    <HiOutlineCheck size={14} style={{ color: '#22c55e' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={14} style={{ color: '#9ca3af' }} />
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <label className="dbk-field-label">Pajak STNK (1 Tahun)</label>
                  <div style={{ position: 'relative', width: 185 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowStnkPicker((prev) => !prev)
                        setShowTnkbPicker(false)
                      }}
                      className="dbk-btn dbk-btn-white"
                      style={{ width: '100%', justifyContent: 'flex-start', height: 36, fontSize: 12.5 }}
                    >
                      <HiOutlineCalendarDays size={15} style={{ color: '#9ca3af' }} />
                      <span style={{ color: formData.pajak_stnk ? '#111827' : '#9ca3af' }}>
                        {formData.pajak_stnk || 'Pilih Tanggal'}
                      </span>
                    </button>
                    {showStnkPicker && (
                      <CustomTaxDatePicker
                        currentDate={formData.pajak_stnk}
                        onSelect={(dt) => {
                          setFormData((prev) => ({ ...prev, pajak_stnk: dt }))
                          setShowStnkPicker(false)
                        }}
                        onClose={() => setShowStnkPicker(false)}
                      />
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <label className="dbk-field-label">Pajak TNKB (5 Tahun)</label>
                  <div style={{ position: 'relative', width: 185 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTnkbPicker((prev) => !prev)
                        setShowStnkPicker(false)
                      }}
                      className="dbk-btn dbk-btn-white"
                      style={{ width: '100%', justifyContent: 'flex-start', height: 36, fontSize: 12.5 }}
                    >
                      <HiOutlineCalendarDays size={15} style={{ color: '#9ca3af' }} />
                      <span style={{ color: formData.pajak_tnkb ? '#111827' : '#9ca3af' }}>
                        {formData.pajak_tnkb || 'Pilih Tanggal'}
                      </span>
                    </button>
                    {showTnkbPicker && (
                      <CustomTaxDatePicker
                        currentDate={formData.pajak_tnkb}
                        onSelect={(dt) => {
                          setFormData((prev) => ({ ...prev, pajak_tnkb: dt }))
                          setShowTnkbPicker(false)
                        }}
                        onClose={() => setShowTnkbPicker(false)}
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="dbk-field-label" style={{ display: 'block', marginBottom: 8 }}>
                    Tipe Konsumen
                  </label>
                  <div className="dbk-prio-grid">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tipe_konsumen: 'Biasa' }))}
                      className={`dbk-prio-select-btn ${formData.tipe_konsumen === 'Biasa' ? 'active-biasa' : ''}`}
                    >
                      <HiOutlineStar size={16} />
                      <span>Biasa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tipe_konsumen: 'Loyal' }))}
                      className={`dbk-prio-select-btn ${formData.tipe_konsumen === 'Loyal' ? 'active-loyal' : ''}`}
                    >
                      <HiOutlineStar size={16} />
                      <span>Loyal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tipe_konsumen: 'Prioritas' }))}
                      className={`dbk-prio-select-btn ${formData.tipe_konsumen === 'Prioritas' ? 'active-prioritas' : ''}`}
                    >
                      <HiOutlineStar size={16} />
                      <span>Prioritas</span>
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid #f3f4f6', paddingTop: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>
                  <HiOutlineClock size={16} style={{ color: '#9ca3af' }} />
                  <span>Riwayat Booking</span>
                </div>

                {isHistoryLoading ? (
                  <div style={{ padding: 12, textAlign: 'center', color: '#9ca3af', fontSize: 12.5 }}>
                    Memuat riwayat...
                  </div>
                ) : (
                  <div>
                    <div
                      onClick={() => historyList.length > 0 && setIsHistoryExpanded((prev) => !prev)}
                      className="dbk-history-summary-bar"
                      style={historyList.length === 0 ? { opacity: 0.65, cursor: 'default' } : undefined}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ textAlign: 'center' }}>
                          <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                            Total
                          </span>
                          <span style={{ fontSize: 18, fontWeight: 800, color: '#111827' }}>
                            {historyList.length}x
                          </span>
                        </div>
                        <div style={{ width: 1, height: 30, backgroundColor: '#e5e7eb' }} />
                        <div>
                          <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                            Terakhir
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#374151', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <HiOutlineClock size={12} style={{ color: '#9ca3af' }} />
                            {historyList[0]?.tanggal_booking || historyList[0]?.tanggal
                              ? getTimeAgo(historyList[0]?.tanggal_booking || historyList[0]?.tanggal)
                              : '-'}
                          </span>
                        </div>
                      </div>
                      {historyList.length > 0 && (
                        <div style={{ color: '#9ca3af' }}>
                          {isHistoryExpanded ? <HiOutlineChevronUp size={18} /> : <HiOutlineChevronDown size={18} />}
                        </div>
                      )}
                    </div>

                    {isHistoryExpanded && historyList.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, maxHeight: 190, overflowY: 'auto' }}>
                        {historyList.map((booking, idx) => (
                          <div key={idx} className="dbk-history-item-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontWeight: 700, color: '#111827' }}>
                                {booking.tanggal_booking || booking.tanggal}
                              </span>
                              <span className={getStatusBadgeClass(booking.status)}>{booking.status}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                              <div style={{ color: '#6b7280' }}>
                                <div>
                                  {booking.jam_booking || booking.jam} • {booking.jenis_service || booking.jenis}
                                </div>
                                <div style={{ fontStyle: 'italic', fontSize: 10.5, marginTop: 2 }}>
                                  &quot;{booking.keluhan || 'Tanpa keluhan'}&quot;
                                </div>
                              </div>
                              <span style={{ fontSize: 10, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                                {booking.user_pencatat || booking.user}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="dbk-modal-foot">
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="dbk-btn dbk-btn-gray"
                >
                  Batal
                </button>
                {paginatedData.findIndex((r) => r.id === selectedKonsumen.id) < paginatedData.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNextData}
                    className="dbk-btn dbk-btn-white"
                    style={{ color: '#2563eb' }}
                  >
                    <span>Next Data</span>
                    <HiOutlineChevronRight size={15} />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="dbk-btn dbk-btn-red"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUploadModal && (
        <div className="dbk-modal-backdrop" onClick={() => setShowUploadModal(false)}>
          <div className="dbk-modal-box is-lg" onClick={(e) => e.stopPropagation()}>
            <div className="dbk-modal-top" style={{ backgroundColor: '#ffffff', padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    backgroundColor: '#eff6ff',
                    color: '#2563eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <RiFileExcel2Line size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: 17 }}>Upload Data STNK</h3>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    Update data survey garansi dan konsumen booking via Excel
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="dbk-modal-close-btn"
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content" style={{ padding: 24 }}>
              <div
                style={{
                  backgroundColor: '#eff6ff',
                  border: '1px solid #dbeafe',
                  padding: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <HiOutlineArrowDownTray size={18} style={{ color: '#2563eb', marginTop: 2 }} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1e3a8a' }}>Download Template</div>
                    <div style={{ fontSize: 12, color: '#1d4ed8', marginTop: 2 }}>
                      Gunakan format Excel (No Rangka &amp; No Polisi) agar otomatis sinkron dengan tabel penjualan.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={downloadTemplate}
                  className="dbk-btn dbk-btn-white"
                  style={{ color: '#2563eb', borderColor: '#bfdbfe', height: 34, fontSize: 12 }}
                >
                  Unduh Excel
                </button>
              </div>

              {uploadPreview.length === 0 ? (
                <label
                  style={{
                    border: '2px dashed #e5e7eb',
                    padding: '44px 24px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#f9fafb',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    style={{ display: 'none' }}
                  />
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      backgroundColor: '#ffffff',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#6b7280',
                      marginBottom: 12
                    }}
                  >
                    <HiOutlineArrowUpTray size={28} />
                  </div>
                  <div style={{ fontWeight: 700, color: '#111827' }}>Pilih file Excel Anda</div>
                  <div style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
                    atau klik area ini untuk memilih file
                  </div>
                </label>
              ) : (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                      Preview Data ({uploadPreview.length} baris)
                    </span>
                    <button
                      type="button"
                      onClick={() => setUploadPreview([])}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#dc2626',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <HiOutlineTrash size={13} />
                      <span>Hapus &amp; Ulangi</span>
                    </button>
                  </div>

                  <div style={{ border: '1px solid #f3f4f6', maxHeight: 220, overflowY: 'auto' }}>
                    <table className="kbk-table" style={{ fontSize: 12.5 }}>
                      <thead>
                        <tr>
                          <th style={{ padding: '10px 16px' }}>No</th>
                          <th style={{ padding: '10px 16px' }}>No. Rangka</th>
                          <th style={{ padding: '10px 16px' }}>No. Polisi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadPreview.map((row, idx) => (
                          <tr key={idx}>
                            <td style={{ padding: '10px 16px' }}>{idx + 1}</td>
                            <td style={{ padding: '10px 16px', fontFamily: 'monospace', fontWeight: 700 }}>
                              {row.no_rangka}
                            </td>
                            <td style={{ padding: '10px 16px', fontWeight: 700, color: '#e60012' }}>
                              {row.no_polisi}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="dbk-modal-foot">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="dbk-btn dbk-btn-gray"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadPreview.length === 0 || isProcessing}
                onClick={handleBulkUpload}
                className="dbk-btn dbk-btn-red"
              >
                {isProcessing ? 'Memproses...' : `Proses (${uploadPreview.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast.show && (
        <div className={`dbk-toast ${toast.type === 'error' ? 'is-error' : 'is-success'}`}>
          <HiOutlineCheck size={16} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
