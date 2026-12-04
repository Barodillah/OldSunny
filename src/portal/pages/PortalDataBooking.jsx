import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  HiOutlineCalendarDays,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlinePlus,
  HiOutlineMagnifyingGlass,
  HiOutlineArrowUpTray,
  HiOutlineArrowDownTray,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlinePencilSquare,
  HiOutlineTrash,
  HiOutlineClipboardDocument,
  HiOutlineArrowsUpDown,
  HiOutlineArrowUp,
  HiOutlineArrowDown,
  HiOutlineCircleStack,
  HiOutlineShieldExclamation,
  HiOutlineSparkles,
  HiOutlineArrowPath
} from 'react-icons/hi2'
import { RiWhatsappLine } from 'react-icons/ri'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import './PortalDataBooking.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]
const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const SLOT_HOURS = ['08:00', '09:00', '10:00', '11:00', '13:00']

const VEHICLE_SUGGESTIONS = [
  'MITSUBISHI DESTINATOR',
  'MITSUBISHI NEW XPANDER',
  'MITSUBISHI NEW XPANDER CROSS',
  'MITSUBISHI NEW XFORCE',
  'MITSUBISHI PAJERO SPORT',
  'MITSUBISHI ALL NEW TRITON',
  'MITSUBISHI NEW L300',
  'MITSUBISHI OUTLANDER PHEV',
  'MITSUBISHI MIRAGE',
  'FUSO CANTER'
]

const SERVICE_SUGGESTIONS = [
  '1.000 KM',
  '10.000 KM',
  '20.000 KM',
  '30.000 KM',
  '40.000 KM',
  '50.000 KM',
  '60.000 KM',
  '80.000 KM',
  '100.000 KM',
  'Ganti Oli',
  'Servis Berkala',
  'Keluhan / Umum'
]

const WA_TEMPLATE_OPTIONS = [
  { key: 'konfirmasi', label: 'Konfirmasi Booking' },
  { key: 'h1', label: 'Reminder H-1' },
  { key: 'h30', label: 'Reminder H-30 Menit' },
  { key: 'reschedule', label: 'Follow-Up Reschedule' }
]

const AI_QUICK_PROMPTS = [
  'Buat bahasa lebih ramah, sopan, dan hangat',
  'Buat lebih singkat dan padat langsung ke inti jadwal',
  'Tambahkan pengingat untuk membawa Buku Servis & STNK'
]

function formatNopolClean(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function normalizeExcelDate(val, fallbackIso) {
  if (val === undefined || val === null || val === '') return fallbackIso
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF?.parse_date_code?.(val)
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear()
    const m = String(val.getMonth() + 1).padStart(2, '0')
    const d = String(val.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const str = String(val).trim()
  if (!str) return fallbackIso
  const isoMatch = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (isoMatch) {
    return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`
  }
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (dmyMatch) {
    return `${dmyMatch[3]}-${String(dmyMatch[2]).padStart(2, '0')}-${String(dmyMatch[1]).padStart(2, '0')}`
  }
  const dt = new Date(str)
  if (!Number.isNaN(dt.getTime())) {
    const y = dt.getFullYear()
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    const d = String(dt.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return fallbackIso
}

const BOOKING_UPLOAD_HEADERS = [
  'Tanggal',
  'Jam',
  'No Polisi',
  'No Rangka',
  'Nama',
  'No Telepon',
  'Kendaraan',
  'Jenis Service',
  'Keluhan'
]

function normalizeExcelTime(val, fallback = '08:00') {
  if (val === undefined || val === null || val === '') return fallback
  if (typeof val === 'number' && val >= 0 && val < 1) {
    const totalMinutes = Math.round(val * 24 * 60)
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0')
    const mm = String(totalMinutes % 60).padStart(2, '0')
    return `${hh}:${mm}`
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const hh = String(val.getHours()).padStart(2, '0')
    const mm = String(val.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }
  const clean = String(val).trim().replace(/\./g, ':')
  if (!clean) return fallback
  const match = clean.match(/^(\d{1,2}):(\d{2})/)
  if (match) {
    return `${String(match[1]).padStart(2, '0')}:${match[2]}`
  }
  const hourOnly = clean.match(/^(\d{1,2})$/)
  if (hourOnly) {
    return `${String(hourOnly[1]).padStart(2, '0')}:00`
  }
  return fallback
}

function normalizeExcelPhone(val) {
  if (val === undefined || val === null || val === '') return ''
  const raw = String(val).trim()
  if (!raw || raw === '-') return ''
  const digitsOnly = raw.replace(/\D/g, '')
  if (/^8\d{8,12}$/.test(digitsOnly) && !raw.startsWith('+')) {
    return `0${digitsOnly}`
  }
  return raw
}

function getTodayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getTimeAgo(timestamp) {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.floor((new Date() - date) / 1000)
  if (seconds < 60) return 'Baru saja'

  const intervals = [
    { label: 'tahun', seconds: 31536000 },
    { label: 'bulan', seconds: 2592000 },
    { label: 'hari', seconds: 86400 },
    { label: 'jam', seconds: 3600 },
    { label: 'menit', seconds: 60 }
  ]
  for (let i = 0; i < intervals.length; i++) {
    const count = Math.floor(seconds / intervals[i].seconds)
    if (count >= 1) return `${count} ${intervals[i].label} yang lalu`
  }
  return 'Baru saja'
}

function getStatusBadgeClass(status) {
  const s = String(status || 'REQUEST').toUpperCase()
  if (s === 'BOOKING') return 'dbk-status-badge dbk-status-booking'
  if (s === 'UBAH' || s === 'EDIT') return 'dbk-status-badge dbk-status-ubah'
  if (s === 'DATANG' || s === 'SELESAI') return 'dbk-status-badge dbk-status-datang'
  if (s === 'WALK IN' || s === 'WALK-IN' || s === 'WALKIN') return 'dbk-status-badge dbk-status-walkin'
  if (s === 'CANCEL' || s === 'BATAL') return 'dbk-status-badge dbk-status-cancel'
  return 'dbk-status-badge dbk-status-request'
}

function formatDateShortId(iso) {
  if (!iso) return '-'
  const parts = String(iso).substring(0, 10).split('-')
  if (parts.length !== 3) return iso
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatDateTimeId(iso) {
  if (!iso) return '-'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function normalizeWaNumber(phone) {
  if (!phone) return ''
  let clean = String(phone).replace(/\D/g, '')
  if (clean.startsWith('0')) clean = '62' + clean.slice(1)
  if (clean.startsWith('8')) clean = '62' + clean
  return clean
}

function CustomDatePickerPopover({ currentDate, onSelect, onClose }) {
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
    <div className="dbk-datepicker-popover" onClick={(e) => e.stopPropagation()}>
      <div className="dbk-dp-header">
        <button type="button" className="dbk-nav-arrow-btn" onClick={prevMonth}>
          <HiOutlineChevronLeft size={15} />
        </button>
        <span className="dbk-dp-title">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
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
          onClick={() => onSelect(todayStr)}
        >
          Hari Ini
        </button>
        {onClose && (
          <button
            type="button"
            className="dbk-dp-link-btn"
            style={{ color: '#6b7280' }}
            onClick={onClose}
          >
            Tutup
          </button>
        )}
      </div>
    </div>
  )
}

export default function PortalDataBooking() {
  const { user } = usePortalAuth()
  const currentUserName = user?.name || user?.username || 'STAFF'

  const [currentDate, setCurrentDate] = useState(getTodayIso)
  const [bookings, setBookings] = useState([])
  const [isLoading, setIsLoading] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [searchModalResults, setSearchModalResults] = useState([])
  const [isSearchingModal, setIsSearchingModal] = useState(false)

  const [showDatePicker, setShowDatePicker] = useState(false)
  const datePickerRef = useRef(null)

  const [jamSort, setJamSort] = useState(null)

  const [detailModalData, setDetailModalData] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [copiedKey, setCopiedKey] = useState(null)

  const [waModalItem, setWaModalItem] = useState(null)
  const [waTemplateType, setWaTemplateType] = useState('konfirmasi')
  const [waMessageText, setWaMessageText] = useState('')
  const [waSapaan, setWaSapaan] = useState('Bapak/Ibu')
  const [waCustomPrompt, setWaCustomPrompt] = useState('')
  const [isGeneratingWaAi, setIsGeneratingWaAi] = useState(false)
  const [isSendingWa, setIsSendingWa] = useState(false)

  const [isFormModalOpen, setIsFormModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [formData, setFormData] = useState({
    no_polisi: '',
    no_rangka: '',
    tanggal_booking: getTodayIso(),
    jam_booking: '08:00',
    nama: '',
    phone: '',
    kendaraan: 'MITSUBISHI NEW XPANDER',
    jenis_service: '10.000 KM',
    keluhan: '',
    status: 'REQUEST',
    ubahStatus: true,
    catatan: ''
  })
  const [nopolLookupNote, setNopolLookupNote] = useState('')
  const [slotQuotas, setSlotQuotas] = useState([])
  const [isSaving, setIsSaving] = useState(false)

  const [deleteConfirmId, setDeleteConfirmId] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const [isUploadMenuOpen, setIsUploadMenuOpen] = useState(false)
  const [uploadMode, setUploadMode] = useState('kedatangan')
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const [uploadRows, setUploadRows] = useState([])
  const [uploadFileName, setUploadFileName] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const uploadMenuRef = useRef(null)
  const fileInputRef = useRef(null)

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast((prev) => (prev.message === message ? { show: false, message: '', type: 'success' } : prev))
    }, 3000)
  }, [])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target)) {
        setShowDatePicker(false)
      }
      if (uploadMenuRef.current && !uploadMenuRef.current.contains(e.target)) {
        setIsUploadMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowDatePicker(false)
        setIsUploadMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const fetchBookings = useCallback(async () => {
    setIsLoading(true)
    try {
      let url = `${API_BASE_URL}/portal/bookings?tanggal=${encodeURIComponent(currentDate)}`
      if (searchQuery.trim()) {
        url = `${API_BASE_URL}/portal/bookings?search=${encodeURIComponent(searchQuery.trim())}`
      }
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      const json = await res.json()
      if (json.success && Array.isArray(json.data)) {
        setBookings(json.data)
      } else {
        setBookings([])
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [currentDate, searchQuery, showToast])

  useEffect(() => {
    fetchBookings()
  }, [fetchBookings])

  const sortedBookings = useMemo(() => {
    if (!jamSort) return bookings
    return [...bookings].sort((a, b) => {
      const jamA = String(a.jam_booking || a.jam || '')
      const jamB = String(b.jam_booking || b.jam || '')
      return jamSort === 'asc' ? jamA.localeCompare(jamB) : jamB.localeCompare(jamA)
    })
  }, [bookings, jamSort])

  const toggleJamSort = () => {
    if (jamSort === null) setJamSort('asc')
    else if (jamSort === 'asc') setJamSort('desc')
    else setJamSort(null)
  }

  const handlePrevDay = () => {
    const parts = currentDate.split('-').map(Number)
    const dt = new Date(parts[0], parts[1] - 1, parts[2])
    dt.setDate(dt.getDate() - 1)
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    setCurrentDate(iso)
    setSearchQuery('')
  }

  const handleNextDay = () => {
    const parts = currentDate.split('-').map(Number)
    const dt = new Date(parts[0], parts[1] - 1, parts[2])
    dt.setDate(dt.getDate() + 1)
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    setCurrentDate(iso)
    setSearchQuery('')
  }

  const isToday = currentDate === getTodayIso()

  const openDetailModal = async (item) => {
    setDetailModalData(item)
    setDetailLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/bookings/${item.id}`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success && json.data) {
        setDetailModalData(json.data)
      }
    } catch {
      // keep row data
    } finally {
      setDetailLoading(false)
    }
  }

  const copyField = (text, key) => {
    if (!text || text === '-') return
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  const generateAiWaMessage = useCallback(async (bookingItem, templateType, customInstruction = '') => {
    if (!bookingItem?.id) return
    setIsGeneratingWaAi(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/bookings/${bookingItem.id}/ai-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          template_type: templateType,
          custom_instruction: customInstruction
        })
      })
      const json = await res.json()
      if (json.success && json.message) {
        setWaMessageText(json.message)
        if (json.sapaan) setWaSapaan(json.sapaan)
      } else {
        showToast(json.message || 'Gagal membuat pesan AI', 'error')
      }
    } catch {
      showToast('Gagal menghubungi layanan AI WhatsApp', 'error')
    } finally {
      setIsGeneratingWaAi(false)
    }
  }, [showToast])

  const openWaAiModal = (bookingItem) => {
    const defaultTpl =
      bookingItem.status === 'REQUEST' || bookingItem.status === 'UBAH'
        ? 'konfirmasi'
        : 'h1'
    setWaModalItem(bookingItem)
    setWaTemplateType(defaultTpl)
    setWaCustomPrompt('')
    setWaMessageText('Menyusun pesan dengan AI...')
    generateAiWaMessage(bookingItem, defaultTpl, '')
  }

  const handleSendWaFromModal = async () => {
    if (!waModalItem) return
    const phone = normalizeWaNumber(waModalItem.phone || waModalItem.telp)
    if (!phone) {
      showToast('Nomor WhatsApp konsumen tidak valid', 'error')
      return
    }

    setIsSendingWa(true)
    try {
      const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(waMessageText)}`
      window.open(waUrl, '_blank')

      const shouldConfirmStatus =
        waTemplateType === 'konfirmasi' &&
        (waModalItem.status === 'REQUEST' || waModalItem.status === 'UBAH')

      if (shouldConfirmStatus) {
        const res = await fetch(`${API_BASE_URL}/portal/whatsapp/action`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            id: waModalItem.id,
            action: 'Whatsapp Konfirmasi',
            status: 'BOOKING',
            user: currentUserName
          })
        })
        const json = await res.json()
        if (json.success || json.status) {
          showToast(`WA terkirim & status ${waModalItem.nama} diubah ke BOOKING`)
          window.dispatchEvent(new Event('wa-followup-updated'))
          await fetchBookings()
          if (detailModalData && detailModalData.id === waModalItem.id) {
            openDetailModal(waModalItem)
          }
        }
      } else {
        showToast(`Pesan WhatsApp dibuka untuk ${waModalItem.nama}`)
      }

      setWaModalItem(null)
    } catch {
      showToast('Terjadi kesalahan saat memproses pengiriman WA', 'error')
    } finally {
      setIsSendingWa(false)
    }
  }

  const fetchSlotsForForm = useCallback(async (dateIso) => {
    if (!dateIso) return
    try {
      const res = await fetch(`${API_BASE_URL}/booking/slots?tanggal=${encodeURIComponent(dateIso)}`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success && Array.isArray(json.data)) {
        setSlotQuotas(json.data)
      }
    } catch {
      setSlotQuotas([])
    }
  }, [])

  const openAddForm = () => {
    setEditingItem(null)
    setNopolLookupNote('')
    setFormData({
      no_polisi: '',
      no_rangka: '',
      tanggal_booking: currentDate,
      jam_booking: '08:00',
      nama: '',
      phone: '',
      kendaraan: 'MITSUBISHI NEW XPANDER',
      jenis_service: '10.000 KM',
      keluhan: '',
      status: 'REQUEST',
      ubahStatus: false,
      catatan: ''
    })
    fetchSlotsForForm(currentDate)
    setIsFormModalOpen(true)
  }

  const openEditForm = (item) => {
    setEditingItem(item)
    setNopolLookupNote('')
    const dt = item.tanggal_booking || item.tanggal || currentDate
    const rawPhone = item.phone || item.telp || ''
    setFormData({
      no_polisi: formatNopolClean(item.no_polisi || item.nopol || ''),
      no_rangka: item.no_rangka || '',
      tanggal_booking: dt,
      jam_booking: String(item.jam_booking || item.jam || '08:00').slice(0, 5),
      nama: item.nama || '',
      phone: rawPhone !== '-' ? rawPhone : '',
      kendaraan: item.kendaraan && item.kendaraan !== '-' ? item.kendaraan : 'MITSUBISHI NEW XPANDER',
      jenis_service: item.jenis_service || item.jenis || '10.000 KM',
      keluhan: item.keluhan && item.keluhan !== '-' ? item.keluhan : '',
      status: item.status || 'REQUEST',
      ubahStatus: true,
      catatan: ''
    })
    fetchSlotsForForm(dt)
    setDetailModalData(null)
    setIsFormModalOpen(true)
  }

  const handleLookupNopol = async (rawNopol) => {
    const clean = formatNopolClean(rawNopol)
    if (clean.length < 3 || editingItem) return
    try {
      const res = await fetch(`${API_BASE_URL}/booking/check-nopol?no_polisi=${encodeURIComponent(clean)}`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.status === 'found' && json.data) {
        const d = json.data
        const foundPhone = d.phone || d.telp || ''
        setFormData((prev) => ({
          ...prev,
          no_polisi: formatNopolClean(d.no_polisi || d.nopol || prev.no_polisi),
          no_rangka: d.no_rangka || prev.no_rangka,
          nama: d.nama && d.nama !== '-' ? d.nama : prev.nama,
          phone: foundPhone && foundPhone !== '-' ? foundPhone : prev.phone,
          kendaraan: d.kendaraan && d.kendaraan !== '-' ? d.kendaraan : prev.kendaraan
        }))
        setNopolLookupNote(`Ditemukan di Konsumen Booking: ${d.nama} (${d.kendaraan})`)
      } else {
        setNopolLookupNote('')
      }
    } catch {
      // ignore
    }
  }

  const handleSaveBooking = async (e) => {
    e.preventDefault()
    const cleanNopol = formatNopolClean(formData.no_polisi)
    if (!cleanNopol || !formData.nama.trim() || !formData.tanggal_booking) {
      showToast('Nomor Polisi, Tanggal, dan Nama wajib diisi', 'error')
      return
    }
    setIsSaving(true)
    try {
      const url = editingItem
        ? `${API_BASE_URL}/portal/bookings/${editingItem.id}`
        : `${API_BASE_URL}/portal/bookings`
      const method = editingItem ? 'PUT' : 'POST'
      const targetStatus = editingItem
        ? formData.ubahStatus
          ? 'UBAH'
          : formData.status
        : 'REQUEST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          no_polisi: cleanNopol,
          no_rangka: formData.no_rangka.trim() ? formData.no_rangka.trim().toUpperCase() : null,
          tanggal_booking: formData.tanggal_booking,
          jam_booking: formData.jam_booking,
          nama: formData.nama.trim().toUpperCase(),
          phone: formData.phone.trim(),
          kendaraan: formData.kendaraan.trim().toUpperCase(),
          jenis_service: formData.jenis_service.trim(),
          keluhan: formData.keluhan.trim(),
          status: targetStatus,
          user_pencatat: currentUserName,
          catatan: formData.catatan
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast(json.message || 'Booking berhasil disimpan')
        window.dispatchEvent(new Event('wa-followup-updated'))
        setIsFormModalOpen(false)
        setEditingItem(null)
        if (formData.tanggal_booking !== currentDate) {
          setCurrentDate(formData.tanggal_booking)
        } else {
          fetchBookings()
        }
      } else {
        showToast(json.message || 'Gagal menyimpan data', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const executeCancelBooking = async () => {
    if (!deleteConfirmId) return
    setIsDeleting(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/bookings/${deleteConfirmId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          status: 'CANCEL',
          user_pencatat: currentUserName,
          catatan: `Booking dibatalkan (CANCEL) oleh ${currentUserName}`
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast('Status booking diubah menjadi Cancel')
        window.dispatchEvent(new Event('wa-followup-updated'))
        setDetailModalData(null)
        setDeleteConfirmId(null)
        fetchBookings()
      } else {
        showToast(json.message || 'Gagal cancel booking', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  const executeDelete = async () => {
    if (!deleteConfirmId) return
    setIsDeleting(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/bookings/${deleteConfirmId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success) {
        showToast('Booking berhasil dihapus')
        window.dispatchEvent(new Event('wa-followup-updated'))
        setDetailModalData(null)
        setDeleteConfirmId(null)
        fetchBookings()
      } else {
        showToast(json.message || 'Gagal menghapus booking', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  useEffect(() => {
    if (!isSearchOpen) return
    const q = searchInput.trim()
    if (!q) {
      setSearchModalResults([])
      return
    }
    const timer = setTimeout(async () => {
      setIsSearchingModal(true)
      try {
        const res = await fetch(`${API_BASE_URL}/portal/bookings?search=${encodeURIComponent(q)}`, {
          headers: { Accept: 'application/json' }
        })
        const json = await res.json()
        setSearchModalResults(json.success && Array.isArray(json.data) ? json.data : [])
      } catch {
        setSearchModalResults([])
      } finally {
        setIsSearchingModal(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput, isSearchOpen])

  const openUploadModal = (mode) => {
    setUploadMode(mode)
    setIsUploadMenuOpen(false)
    setUploadRows([])
    setUploadFileName('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setIsUploadModalOpen(true)
  }

  const handleFileUploadSelect = (file) => {
    if (!file) return
    setUploadFileName(file.name)
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result
        const wb = XLSX.read(bstr, { type: 'binary' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rawJson = XLSX.utils.sheet_to_json(ws, { defval: '' })
        const extracted = []
        const seenInFile = new Set()

        rawJson.forEach((row) => {
          const keys = Object.keys(row)
          const dateKey = keys.find((k) => /tanggal|tgl|date/i.test(k))
          const jamKey = keys.find((k) => /^jam|waktu|time/i.test(k.trim()))
          let nopolKey = keys.find((k) => /no\.?\s*pol|nopol|polisi|plat|stnk/i.test(k))
          if (!nopolKey && keys.length === 1 && keys[0] !== dateKey) {
            nopolKey = keys[0]
          }
          const rangkaKey = keys.find((k) => /rangka|vin|chassis/i.test(k))
          const namaKey = keys.find((k) => /nama|customer|pelanggan|konsumen/i.test(k))
          const phoneKey = keys.find((k) => /telp|telepon|phone|hp|handphone|wa|whatsapp/i.test(k))
          const kendaraanKey = keys.find((k) => /kendaraan|mobil|model|merk|tipe|unit/i.test(k))
          const jenisKey = keys.find((k) => /jenis|service|servis|pekerjaan/i.test(k))
          const keluhanKey = keys.find((k) => /keluhan|catatan|note|keterangan/i.test(k))

          const rawNopol = nopolKey ? formatNopolClean(row[nopolKey] || '') : ''
          if (rawNopol && rawNopol.length >= 3 && !/^(NOPOL|NOPOLISI|PLAT)$/i.test(rawNopol)) {
            const normalizedDate =
              dateKey && row[dateKey] !== ''
                ? normalizeExcelDate(row[dateKey], currentDate)
                : currentDate
            const dedupKey = `${normalizedDate}|${rawNopol}`
            const isDuplicateInFile = seenInFile.has(dedupKey)
            seenInFile.add(dedupKey)

            extracted.push({
              tanggal_booking: normalizedDate,
              jam_booking:
                jamKey && row[jamKey] !== ''
                  ? normalizeExcelTime(row[jamKey], '')
                  : '',
              no_polisi: rawNopol,
              no_rangka:
                rangkaKey && row[rangkaKey] !== ''
                  ? String(row[rangkaKey]).trim().toUpperCase()
                  : '',
              nama:
                namaKey && row[namaKey] !== ''
                  ? String(row[namaKey]).trim().toUpperCase()
                  : '',
              phone:
                phoneKey && row[phoneKey] !== ''
                  ? normalizeExcelPhone(row[phoneKey])
                  : '',
              kendaraan:
                kendaraanKey && row[kendaraanKey] !== ''
                  ? String(row[kendaraanKey]).trim().toUpperCase()
                  : '',
              jenis_service:
                jenisKey && row[jenisKey] !== ''
                  ? String(row[jenisKey]).trim()
                  : '',
              keluhan:
                keluhanKey && row[keluhanKey] !== ''
                  ? String(row[keluhanKey]).trim()
                  : '',
              isDuplicateInFile
            })
          }
        })
        setUploadRows(extracted)
      } catch {
        showToast('Gagal membaca file Excel', 'error')
      }
    }
    reader.readAsBinaryString(file)
  }

  const handleDownloadUploadTemplate = () => {
    const sample = [
      {
        Tanggal: currentDate,
        Jam: '08:00',
        'No Polisi': 'B1234XYZ',
        'No Rangka': 'MK2NCWPARNJ001234',
        Nama: 'BUDI SANTOSO',
        'No Telepon': '081234567890',
        Kendaraan: 'MITSUBISHI NEW XPANDER',
        'Jenis Service': '10.000 KM',
        Keluhan: 'Ganti oli dan cek rem'
      },
      {
        Tanggal: currentDate,
        Jam: '09:00',
        'No Polisi': 'B8899KLM',
        'No Rangka': 'MMBGUKL10NH005678',
        Nama: 'SITI AMINAH',
        'No Telepon': '081398765432',
        Kendaraan: 'MITSUBISHI PAJERO SPORT',
        'Jenis Service': 'Servis Berkala',
        Keluhan: '-'
      }
    ]
    const ws = XLSX.utils.json_to_sheet(sample, { header: BOOKING_UPLOAD_HEADERS })
    ws['!cols'] = [
      { wch: 13 },
      { wch: 8 },
      { wch: 13 },
      { wch: 22 },
      { wch: 22 },
      { wch: 16 },
      { wch: 26 },
      { wch: 16 },
      { wch: 28 }
    ]
    const wb = XLSX.utils.book_new()
    const isBookingMode = uploadMode === 'booking'
    XLSX.utils.book_append_sheet(wb, ws, isBookingMode ? 'Template Booking' : 'Template Kedatangan')
    XLSX.writeFile(wb, `${isBookingMode ? 'Template_Booking' : 'Template_Kedatangan'}_${currentDate}.xlsx`)
  }

  const uploadInFileDuplicateCount = useMemo(() => {
    if (uploadMode !== 'booking' || uploadRows.length === 0) return 0
    return uploadRows.filter((r) => r.isDuplicateInFile).length
  }, [uploadMode, uploadRows])

  const handleSubmitUpload = async () => {
    if (uploadRows.length === 0) return
    setIsUploading(true)
    const endpoint =
      uploadMode === 'booking'
        ? `${API_BASE_URL}/portal/bookings/upload-booking`
        : `${API_BASE_URL}/portal/bookings/upload-kedatangan`
    const payloadRows = uploadRows.map(({ isDuplicateInFile: _dup, ...row }) => row)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          tanggal: currentDate,
          user: currentUserName,
          data: payloadRows
        })
      })
      const json = await res.json()
      if (json.success) {
        setIsUploadModalOpen(false)
        setUploadRows([])
        setUploadFileName('')
        showToast(json.message || (uploadMode === 'booking' ? 'Data booking berhasil diunggah' : 'Kedatangan berhasil diupdate'))
        window.dispatchEvent(new Event('wa-followup-updated'))
        fetchBookings()
      } else {
        showToast(json.message || 'Gagal memproses upload', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="dbk-page">
      <div className="dbk-header">
        <div className="dbk-header-left">
          <div className="dbk-header-icon">
            <HiOutlineCircleStack size={22} />
          </div>
          <div className="dbk-header-text">
            <h1 className="dbk-title">Data Booking</h1>
            <p className="dbk-subtitle">
              Kelola jadwal dan permohonan booking service kendaraan.
            </p>
          </div>
        </div>

        <div className="dbk-header-actions">
          <div className="dbk-date-bar" ref={datePickerRef}>
            <button
              type="button"
              onClick={() => {
                setSearchInput(searchQuery)
                setIsSearchOpen(true)
              }}
              className="dbk-search-icon-btn"
              title="Cari Data Booking"
            >
              <HiOutlineMagnifyingGlass size={15} />
            </button>

            <span className="dbk-date-bar-divider" aria-hidden="true" />

            <button
              type="button"
              onClick={handlePrevDay}
              className="dbk-nav-arrow-btn"
              title="Hari Sebelumnya"
            >
              <HiOutlineChevronLeft size={15} />
            </button>

            {searchQuery ? (
              <div className="dbk-search-active-chip">
                <span className="dbk-search-chip-text">Hasil: &quot;{searchQuery}&quot;</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="dbk-search-chip-clear"
                  title="Reset pencarian"
                >
                  <HiOutlineXMark size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="dbk-date-trigger"
                onClick={() => setShowDatePicker((prev) => !prev)}
              >
                <HiOutlineCalendarDays size={15} className="dbk-date-trigger-icon" />
                <span>{isToday ? 'Hari Ini' : formatDateShortId(currentDate)}</span>
              </button>
            )}

            {showDatePicker && (
              <CustomDatePickerPopover
                currentDate={currentDate}
                onSelect={(dateStr) => {
                  setCurrentDate(dateStr)
                  setShowDatePicker(false)
                  setSearchQuery('')
                }}
                onClose={() => setShowDatePicker(false)}
              />
            )}

            <button
              type="button"
              onClick={handleNextDay}
              className="dbk-nav-arrow-btn"
              title="Hari Berikutnya"
            >
              <HiOutlineChevronRight size={15} />
            </button>
          </div>

          <div className="dbk-action-buttons">
            <div className="dbk-dropdown-wrap" ref={uploadMenuRef}>
              <button
                type="button"
                onClick={() => setIsUploadMenuOpen((prev) => !prev)}
                className="dbk-btn dbk-btn-green"
                aria-expanded={isUploadMenuOpen}
                aria-haspopup="menu"
              >
                <HiOutlineArrowUpTray size={15} />
                <span>Upload Data</span>
                <HiOutlineChevronDown
                  size={14}
                  className={`dbk-dropdown-chevron ${isUploadMenuOpen ? 'is-open' : ''}`}
                />
              </button>

              {isUploadMenuOpen && (
                <div className="dbk-dropdown-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="dbk-dropdown-item"
                    onClick={() => openUploadModal('booking')}
                  >
                    <span className="dbk-dropdown-item-icon is-red">
                      <HiOutlineCalendarDays size={16} />
                    </span>
                    <span className="dbk-dropdown-item-body">
                      <span className="dbk-dropdown-item-title">Upload Booking</span>
                      <span className="dbk-dropdown-item-desc">
                        Tambah data booking dengan status REQUEST
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="dbk-dropdown-item"
                    onClick={() => openUploadModal('kedatangan')}
                  >
                    <span className="dbk-dropdown-item-icon is-green">
                      <HiOutlineCheck size={16} />
                    </span>
                    <span className="dbk-dropdown-item-body">
                      <span className="dbk-dropdown-item-title">Upload Kedatangan</span>
                      <span className="dbk-dropdown-item-desc">
                        Update jadi DATANG, atau WALK IN jika belum ada
                      </span>
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="dbk-btn dbk-btn-red"
            >
              <HiOutlinePlus size={16} />
              <span>Tambah Booking</span>
            </button>
          </div>
        </div>
      </div>

      <div className="dbk-table-box">
        <div className={`dbk-grid-head ${searchQuery ? 'has-date-col' : ''}`}>
          <div className="dbk-sort-col" onClick={toggleJamSort}>
            <span>Jam</span>
            {jamSort === 'asc' ? (
              <HiOutlineArrowUp size={13} style={{ color: '#e60012' }} />
            ) : jamSort === 'desc' ? (
              <HiOutlineArrowDown size={13} style={{ color: '#e60012' }} />
            ) : (
              <HiOutlineArrowsUpDown size={13} style={{ color: '#d1d5db' }} />
            )}
          </div>
          {searchQuery && <div>Tanggal</div>}
          <div>No. Polisi</div>
          <div>Nama</div>
          <div>Kendaraan</div>
          <div>Service</div>
          <div>Status</div>
        </div>

        <div className="dbk-grid-body">
          {isLoading ? (
            <div style={{ padding: '64px 20px', textAlign: 'center', color: '#6b7280' }}>
              Memuat jadwal booking...
            </div>
          ) : sortedBookings.length === 0 ? (
            <div style={{ padding: '72px 20px', textAlign: 'center' }}>
              <HiOutlineCalendarDays size={36} style={{ color: '#d1d5db', marginBottom: 10 }} />
              <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>
                Tidak ada booking untuk tanggal ini.
              </p>
            </div>
          ) : (
            sortedBookings.map((item) => {
              const jamVal = item.jam_booking || item.jam
              const tglVal = item.tanggal_booking || item.tanggal
              const nopolVal = item.no_polisi || item.nopol
              const jenisVal = item.jenis_service || item.jenis
              return (
                <div
                  key={item.id}
                  onClick={() => openDetailModal(item)}
                  className={`dbk-grid-row ${searchQuery ? 'has-date-col' : ''}`}
                >
                  <div>
                    <span className="dbk-jam-pill">{jamVal}</span>
                  </div>

                  {searchQuery && (
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#111111' }}>
                      {formatDateShortId(tglVal)}
                    </div>
                  )}

                  <div>
                    <div className="dbk-nopol-text">{nopolVal}</div>
                  </div>

                  <div>
                    <div className="dbk-nama-text">{item.nama}</div>
                  </div>

                  <div>
                    <div className="dbk-kendaraan-text">{item.kendaraan}</div>
                  </div>

                  <div>
                    <span className="dbk-service-pill">{jenisVal || '-'}</span>
                  </div>

                  <div className="dbk-status-wrap">
                    <span className={getStatusBadgeClass(item.status)}>
                      {item.status || 'REQUEST'}
                    </span>
                    {item.created_at && (
                      <span className="dbk-time-ago">{getTimeAgo(item.created_at)}</span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {detailModalData && (
        <div className="dbk-modal-backdrop" onClick={() => setDetailModalData(null)}>
          <div className="dbk-modal-box is-lg" onClick={(e) => e.stopPropagation()}>
            <div className="dbk-modal-top is-dark">
              <div>
                <h3>Detail Booking Servis</h3>
                <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>
                  Jadwal: {formatDateShortId(detailModalData.tanggal_booking || detailModalData.tanggal)} • Pukul{' '}
                  {detailModalData.jam_booking || detailModalData.jam} WIB
                </div>
              </div>
              <button
                type="button"
                className="dbk-modal-close-btn"
                onClick={() => setDetailModalData(null)}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content">
              <div className="dbk-info-grid-2x2">
                <div
                  className="dbk-copy-box"
                  onClick={() => copyField(detailModalData.nama, 'nama')}
                >
                  <div>
                    <span className="dbk-copy-label">Nama Pelanggan:</span>
                    <span className="dbk-copy-val">{detailModalData.nama || '-'}</span>
                  </div>
                  {copiedKey === 'nama' ? (
                    <HiOutlineCheck size={15} style={{ color: '#16a34a' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={15} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => copyField(detailModalData.phone || detailModalData.telp, 'phone')}
                >
                  <div>
                    <span className="dbk-copy-label">Telepon / WhatsApp:</span>
                    <span className="dbk-copy-val">{detailModalData.phone || detailModalData.telp || '-'}</span>
                  </div>
                  {copiedKey === 'phone' ? (
                    <HiOutlineCheck size={15} style={{ color: '#16a34a' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={15} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => copyField(detailModalData.kendaraan, 'kendaraan')}
                >
                  <div>
                    <span className="dbk-copy-label">Kendaraan:</span>
                    <span className="dbk-copy-val">{detailModalData.kendaraan || '-'}</span>
                  </div>
                  {copiedKey === 'kendaraan' ? (
                    <HiOutlineCheck size={15} style={{ color: '#16a34a' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={15} style={{ color: '#9ca3af' }} />
                  )}
                </div>

                <div
                  className="dbk-copy-box"
                  onClick={() => copyField(detailModalData.no_polisi || detailModalData.nopol, 'no_polisi')}
                >
                  <div>
                    <span className="dbk-copy-label">Nomor Polisi:</span>
                    <span className="dbk-copy-val" style={{ fontFamily: 'monospace' }}>
                      {detailModalData.no_polisi || detailModalData.nopol}
                    </span>
                  </div>
                  {copiedKey === 'no_polisi' ? (
                    <HiOutlineCheck size={15} style={{ color: '#16a34a' }} />
                  ) : (
                    <HiOutlineClipboardDocument size={15} style={{ color: '#9ca3af' }} />
                  )}
                </div>
              </div>

              <div className="dbk-info-grid-2x2">
                <div>
                  <span className="dbk-copy-label">Jenis Service:</span>
                  <span className="dbk-copy-val">{detailModalData.jenis_service || detailModalData.jenis || '-'}</span>
                </div>
                <div>
                  <span className="dbk-copy-label">Nomor Rangka:</span>
                  <span className="dbk-copy-val" style={{ fontFamily: 'monospace' }}>
                    {detailModalData.no_rangka || '-'}
                  </span>
                </div>
                <div>
                  <span className="dbk-copy-label">Status Saat Ini:</span>
                  <div style={{ marginTop: 3 }}>
                    <span className={getStatusBadgeClass(detailModalData.status)}>
                      {detailModalData.status || 'REQUEST'}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="dbk-copy-label">Sumber / Pencatat:</span>
                  <span className="dbk-copy-val">
                    {detailModalData.sumber || 'MANUAL'} • {detailModalData.user_pencatat || detailModalData.user || 'STAFF'}
                  </span>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <span className="dbk-copy-label">Keluhan / Catatan:</span>
                  <div style={{ fontSize: 13.5, color: '#1f2937', marginTop: 2 }}>
                    {detailModalData.keluhan || '-'}
                  </div>
                </div>
              </div>

              {(detailModalData.phone || detailModalData.telp) &&
                (detailModalData.phone || detailModalData.telp) !== '-' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px' }}>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#14532d' }}>
                        Follow-Up &amp; Konfirmasi WhatsApp
                      </div>
                      <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 1 }}>
                        {detailModalData.status === 'REQUEST' || detailModalData.status === 'UBAH'
                          ? 'Status masih menunggu konfirmasi WhatsApp untuk menjadi BOOKING.'
                          : 'Kirim pengingat atau pesan WhatsApp dengan bantuan AI.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openWaAiModal(detailModalData)}
                      className="dbk-btn dbk-btn-green"
                      style={{ height: 34, padding: '0 14px', fontSize: 12.5 }}
                    >
                      <RiWhatsappLine size={16} />
                      <span>Hubungi WA (AI)</span>
                    </button>
                  </div>
                )}

              <div style={{ borderTop: '1px solid #f3f4f6', paddingTop: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#111827', marginBottom: 10 }}>
                  Riwayat Record Status Booking ({detailModalData.logs?.length || 0})
                </div>
                {detailLoading ? (
                  <div style={{ fontSize: 12.5, color: '#6b7280' }}>Memuat riwayat...</div>
                ) : !detailModalData.logs || detailModalData.logs.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: '#9ca3af' }}>Belum ada riwayat perubahan status.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                    {detailModalData.logs.map((log) => (
                      <div key={log.id} className="dbk-history-item-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className={getStatusBadgeClass(log.status)}>{log.status}</span>
                          <span style={{ fontSize: 11, color: '#6b7280' }}>
                            {formatDateTimeId(log.created_at)} • <b>{log.user_pencatat || log.recorded_by || 'STAFF'}</b>
                          </span>
                        </div>
                        {log.catatan && (
                          <div style={{ color: '#374151', fontSize: 12 }}>{log.catatan}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="dbk-modal-foot">
              <button
                type="button"
                className="dbk-btn dbk-btn-gray"
                style={{ color: '#e60012' }}
                onClick={() => setDeleteConfirmId(detailModalData.id)}
              >
                <HiOutlineTrash size={16} />
                <span>Hapus / Cancel</span>
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="dbk-btn dbk-btn-gray"
                  onClick={() => setDetailModalData(null)}
                >
                  Tutup
                </button>
                <button
                  type="button"
                  className="dbk-btn dbk-btn-red"
                  onClick={() => openEditForm(detailModalData)}
                >
                  <HiOutlinePencilSquare size={16} />
                  <span>Edit Booking</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {waModalItem && (
        <div className="dbk-modal-backdrop" onClick={() => !isSendingWa && setWaModalItem(null)}>
          <div className="dbk-modal-box is-lg" onClick={(e) => e.stopPropagation()}>
            <div className="dbk-modal-top is-dark">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: 'rgba(37, 211, 102, 0.18)',
                    color: '#25d366',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <RiWhatsappLine size={20} />
                </div>
                <div>
                  <h3>Kirim WhatsApp &amp; Asisten AI</h3>
                  <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 1 }}>
                    {waModalItem.nama} ({waModalItem.no_polisi || waModalItem.nopol}) • Sapaan AI: <b>{waSapaan}</b>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="dbk-modal-close-btn"
                onClick={() => setWaModalItem(null)}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content">
              <div>
                <label className="dbk-field-label" style={{ display: 'block', marginBottom: 6 }}>
                  Pilih Jenis Pesan WhatsApp
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {WA_TEMPLATE_OPTIONS.map((opt) => {
                    const active = waTemplateType === opt.key
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={isGeneratingWaAi}
                        onClick={() => {
                          setWaTemplateType(opt.key)
                          generateAiWaMessage(waModalItem, opt.key, waCustomPrompt)
                        }}
                        className={`dbk-btn ${active ? 'dbk-btn-red' : 'dbk-btn-gray'}`}
                        style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#1e293b', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <HiOutlineSparkles size={15} style={{ color: '#e60012' }} />
                    Instruksi AI (Kustomisasi Gaya Bahasa / Tambahan Info)
                  </span>
                  {isGeneratingWaAi && (
                    <span style={{ fontSize: 11.5, color: '#e60012', fontWeight: 700 }}>
                      AI sedang menyusun...
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="dbk-input"
                    placeholder="Contoh: Ingatkan konsumen datang 10 menit lebih awal & bawa STNK..."
                    value={waCustomPrompt}
                    onChange={(e) => setWaCustomPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        generateAiWaMessage(waModalItem, waTemplateType, waCustomPrompt)
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isGeneratingWaAi}
                    onClick={() => generateAiWaMessage(waModalItem, waTemplateType, waCustomPrompt)}
                    className="dbk-btn dbk-btn-white"
                    style={{ borderColor: '#fecaca', color: '#e60012' }}
                  >
                    <HiOutlineArrowPath size={15} />
                    <span>Generate AI</span>
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {AI_QUICK_PROMPTS.map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      disabled={isGeneratingWaAi}
                      onClick={() => {
                        setWaCustomPrompt(promptText)
                        generateAiWaMessage(waModalItem, waTemplateType, promptText)
                      }}
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '4px 9px',
                        borderRadius: 999,
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      + {promptText}
                    </button>
                  ))}
                </div>
              </div>

              <div className="dbk-field-row">
                <label className="dbk-field-label">Preview Pesan WhatsApp (Dapat Diedit)</label>
                <textarea
                  rows={10}
                  className="dbk-textarea"
                  value={waMessageText}
                  onChange={(e) => setWaMessageText(e.target.value)}
                  style={{ fontFamily: 'inherit', lineHeight: 1.5 }}
                />
              </div>
            </div>

            <div className="dbk-modal-foot">
              <button
                type="button"
                className="dbk-btn dbk-btn-gray"
                onClick={() => setWaModalItem(null)}
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isGeneratingWaAi || isSendingWa || !waMessageText.trim()}
                onClick={handleSendWaFromModal}
                className="dbk-btn dbk-btn-green"
              >
                <RiWhatsappLine size={16} />
                <span>
                  {waTemplateType === 'konfirmasi' &&
                  (waModalItem.status === 'REQUEST' || waModalItem.status === 'UBAH')
                    ? 'Kirim WA & Konfirmasi (BOOKING)'
                    : 'Kirim ke WhatsApp'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isFormModalOpen && (
        <div className="dbk-modal-backdrop" onClick={() => setIsFormModalOpen(false)}>
          <div className="dbk-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="dbk-modal-top is-dark">
              <h3>{editingItem ? 'Edit Data Booking' : 'Tambah Booking Baru'}</h3>
              <button
                type="button"
                className="dbk-modal-close-btn"
                onClick={() => setIsFormModalOpen(false)}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveBooking}>
              <div className="dbk-modal-content">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Nomor Polisi (Tanpa Spasi) *</label>
                    <input
                      type="text"
                      className="dbk-input"
                      placeholder="B1234XYZ"
                      value={formData.no_polisi}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, no_polisi: formatNopolClean(e.target.value) }))
                      }
                      onBlur={(e) => handleLookupNopol(e.target.value)}
                      required
                    />
                  </div>

                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Tanggal Booking *</label>
                    <input
                      type="date"
                      className="dbk-input"
                      value={formData.tanggal_booking}
                      onChange={(e) => {
                        const val = e.target.value
                        setFormData((p) => ({ ...p, tanggal_booking: val }))
                        fetchSlotsForForm(val)
                      }}
                      required
                    />
                  </div>
                </div>

                {nopolLookupNote && (
                  <div style={{ fontSize: 12, color: '#15803d', fontWeight: 700, marginTop: -8 }}>
                    {nopolLookupNote}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Jam Kedatangan *</label>
                    <select
                      className="dbk-select"
                      value={formData.jam_booking}
                      onChange={(e) => setFormData((p) => ({ ...p, jam_booking: e.target.value }))}
                    >
                      {SLOT_HOURS.map((jam) => {
                        const q = slotQuotas.find((s) => s.jam === jam)
                        return (
                          <option key={jam} value={jam}>
                            {jam} WIB{q ? ` (${q.total}/${q.max})` : ''}
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Jenis Service *</label>
                    <input
                      type="text"
                      list="dbk-service-options"
                      className="dbk-input"
                      value={formData.jenis_service}
                      onChange={(e) => setFormData((p) => ({ ...p, jenis_service: e.target.value }))}
                      required
                    />
                    <datalist id="dbk-service-options">
                      {SERVICE_SUGGESTIONS.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Nama Pelanggan *</label>
                    <input
                      type="text"
                      className="dbk-input"
                      value={formData.nama}
                      onChange={(e) => setFormData((p) => ({ ...p, nama: e.target.value.toUpperCase() }))}
                      required
                    />
                  </div>

                  <div className="dbk-field-row">
                    <label className="dbk-field-label">No. Telepon / WA</label>
                    <input
                      type="text"
                      className="dbk-input"
                      placeholder="0812..."
                      value={formData.phone}
                      onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Kendaraan *</label>
                    <input
                      type="text"
                      list="dbk-vehicle-options"
                      className="dbk-input"
                      value={formData.kendaraan}
                      onChange={(e) => setFormData((p) => ({ ...p, kendaraan: e.target.value.toUpperCase() }))}
                      required
                    />
                    <datalist id="dbk-vehicle-options">
                      {VEHICLE_SUGGESTIONS.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  </div>

                  <div className="dbk-field-row">
                    <label className="dbk-field-label">Nomor Rangka (Opsional)</label>
                    <input
                      type="text"
                      className="dbk-input"
                      placeholder="MHMM..."
                      value={formData.no_rangka}
                      onChange={(e) => setFormData((p) => ({ ...p, no_rangka: e.target.value.toUpperCase() }))}
                    />
                  </div>
                </div>

                <div className="dbk-field-row">
                  <label className="dbk-field-label">Keluhan / Catatan</label>
                  <textarea
                    rows={2}
                    className="dbk-textarea"
                    value={formData.keluhan}
                    onChange={(e) => setFormData((p) => ({ ...p, keluhan: e.target.value }))}
                  />
                </div>

                {editingItem && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.ubahStatus}
                      onChange={(e) => setFormData((p) => ({ ...p, ubahStatus: e.target.checked }))}
                    />
                    <span>Ubah status otomatis menjadi UBAH (Perlu Konfirmasi WA Ulang)</span>
                  </label>
                )}
              </div>

              <div className="dbk-modal-foot">
                <button
                  type="button"
                  className="dbk-btn dbk-btn-gray"
                  onClick={() => setIsFormModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="dbk-btn dbk-btn-red"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSearchOpen && (
        <div className="dbk-modal-backdrop" onClick={() => setIsSearchOpen(false)}>
          <div className="dbk-modal-box is-lg" onClick={(e) => e.stopPropagation()}>
            <div className="dbk-modal-top">
              <h3>Cari Data Booking</h3>
              <button
                type="button"
                className="dbk-modal-close-btn"
                onClick={() => setIsSearchOpen(false)}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (searchInput.trim()) {
                    setSearchQuery(searchInput.trim())
                    setIsSearchOpen(false)
                  }
                }}
                style={{ display: 'flex', gap: 8 }}
              >
                <input
                  type="text"
                  className="dbk-input"
                  placeholder="Ketik No. Polisi, No. Rangka, Nama, atau No. Telepon..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="dbk-btn dbk-btn-red">
                  Cari
                </button>
              </form>

              <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                {isSearchingModal ? (
                  <div style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>Mencari...</div>
                ) : searchModalResults.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                    {searchInput.trim() ? 'Tidak ditemukan hasil.' : 'Ketik kata kunci pencarian di atas.'}
                  </div>
                ) : (
                  searchModalResults.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setIsSearchOpen(false)
                        openDetailModal(item)
                      }}
                      style={{
                        padding: '12px 14px',
                        borderBottom: '1px solid #f3f4f6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                          <span style={{ fontFamily: 'monospace', color: '#e60012' }}>
                            {item.no_polisi || item.nopol}
                          </span>{' '}
                          — {item.nama}
                        </div>
                        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                          {formatDateShortId(item.tanggal_booking || item.tanggal)} ({item.jam_booking || item.jam}) •{' '}
                          {item.kendaraan} • {item.jenis_service || item.jenis}
                        </div>
                      </div>
                      <span className={getStatusBadgeClass(item.status)}>{item.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmId && (
        <div className="dbk-modal-backdrop" onClick={() => !isDeleting && setDeleteConfirmId(null)}>
          <div
            className="dbk-modal-box is-sm"
            style={{ padding: 24, textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                backgroundColor: '#fef2f2',
                border: '1px solid #fee2e2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
                color: '#e60012'
              }}
            >
              <HiOutlineTrash size={30} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#111111' }}>
              Hapus Booking?
            </h3>
            <p style={{ fontSize: 13.5, color: '#6b7280', margin: '0 0 24px' }}>
              Apakah Anda yakin ingin menghapus data booking ini? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmId(null)}
                className="dbk-btn dbk-btn-gray"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={executeCancelBooking}
                className="dbk-btn dbk-btn-dark-gray"
              >
                {isDeleting ? 'Proses...' : 'Cancel Booking'}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={executeDelete}
                className="dbk-btn dbk-btn-red"
              >
                {isDeleting ? 'Hapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isUploadModalOpen && (
        <div className="dbk-modal-backdrop" onClick={() => setIsUploadModalOpen(false)}>
          <div
            className={`dbk-modal-box ${uploadRows.length > 0 ? 'is-xl' : 'is-lg'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dbk-modal-top">
              <h3>
                {uploadMode === 'booking' ? 'Upload Data Booking' : 'Upload Kedatangan Servis'}
              </h3>
              <button
                type="button"
                className="dbk-modal-close-btn"
                onClick={() => setIsUploadModalOpen(false)}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <div className="dbk-modal-content">
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#14532d' }}>
                    Download Template Excel
                  </div>
                  <div style={{ fontSize: 11.5, color: '#15803d', lineHeight: 1.45, marginTop: 2 }}>
                    <div>
                      Kolom: Tanggal, Jam, No Polisi, No Rangka (opsional), Nama, No Telepon, Kendaraan, Jenis Service (opsional), Keluhan (opsional).
                    </div>
                    <div>
                      {uploadMode === 'booking'
                        ? 'Data ditambahkan dengan status REQUEST; duplikat No Polisi pada tanggal yang sama dilewati.'
                        : 'Booking yang cocok diupdate menjadi DATANG beserta pembaruan data dari file; jika belum ada di data booking, otomatis ditambahkan dengan status WALK IN.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadUploadTemplate}
                  className="dbk-btn dbk-btn-white"
                  style={{ height: 34, fontSize: 12, flexShrink: 0 }}
                >
                  <HiOutlineArrowDownTray size={14} />
                  <span>Unduh</span>
                </button>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const f = e.dataTransfer.files?.[0]
                  if (f) handleFileUploadSelect(f)
                }}
                style={{
                  border: '2px dashed #d1d5db',
                  padding: '26px 20px',
                  textAlign: 'center',
                  backgroundColor: '#f9fafb',
                  cursor: 'pointer'
                }}
              >
                <HiOutlineArrowUpTray size={28} style={{ color: '#16a34a', marginBottom: 8 }} />
                <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>
                  {uploadFileName || 'Pilih file Excel atau tarik ke sini'}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: 'none' }}
                  onChange={(e) => handleFileUploadSelect(e.target.files?.[0])}
                />
              </div>

              {uploadRows.length > 0 && (
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                    Preview Data Terbaca ({uploadRows.length} baris):
                  </div>
                  {uploadInFileDuplicateCount > 0 && (
                    <div
                      style={{
                        fontSize: 12,
                        color: '#b45309',
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fde68a',
                        padding: '6px 10px',
                        borderRadius: 6,
                        marginBottom: 8
                      }}
                    >
                      {uploadInFileDuplicateCount} baris duplikat nopol di tanggal yang sama dalam file akan otomatis dilewati.
                    </div>
                  )}
                  <div className="dbk-upload-preview-wrap">
                    <table className="dbk-upload-preview-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Tanggal</th>
                          <th>Jam</th>
                          <th>No Polisi</th>
                          <th>Nama</th>
                          <th>No Telepon</th>
                          <th>Kendaraan</th>
                          <th>No Rangka</th>
                          <th>Jenis Service</th>
                          <th>Keluhan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadRows.map((r, i) => (
                          <tr
                            key={`${r.no_polisi}-${r.tanggal_booking}-${i}`}
                            className={uploadMode === 'booking' && r.isDuplicateInFile ? 'is-dup-row' : ''}
                          >
                            <td>{i + 1}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{r.tanggal_booking}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{r.jam_booking || (uploadMode === 'booking' ? '08:00' : '-')}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <span className="dbk-preview-nopol">{r.no_polisi}</span>
                              {uploadMode === 'booking' && r.isDuplicateInFile && (
                                <span className="dbk-dup-badge">Duplikat</span>
                              )}
                            </td>
                            <td>{r.nama || '-'}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{r.phone || '-'}</td>
                            <td>{r.kendaraan || '-'}</td>
                            <td style={{ fontFamily: 'monospace' }}>{r.no_rangka || '-'}</td>
                            <td>{r.jenis_service || '-'}</td>
                            <td>{r.keluhan || '-'}</td>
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
                className="dbk-btn dbk-btn-gray"
                onClick={() => setIsUploadModalOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadRows.length === 0 || isUploading}
                onClick={handleSubmitUpload}
                className="dbk-btn dbk-btn-green"
              >
                {isUploading
                  ? 'Memproses...'
                  : uploadMode === 'booking'
                    ? `Upload Booking (${uploadRows.length})`
                    : `Proses (${uploadRows.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast.show && (
        <div className={`dbk-toast ${toast.type === 'error' ? 'is-error' : 'is-success'}`}>
          {toast.type === 'error' ? <HiOutlineShieldExclamation size={16} /> : <HiOutlineCheck size={16} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
