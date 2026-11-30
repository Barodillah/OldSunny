import { useState, useEffect, useCallback, useRef } from 'react'
import * as XLSX from 'xlsx'
import {
  HiOutlineClipboardDocumentCheck,
  HiOutlineMagnifyingGlass,
  HiOutlineXMark,
  HiOutlineCheck,
  HiOutlineDocumentText,
  HiOutlineCalendarDays,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineArrowDownTray,
  HiOutlineSparkles,
  HiOutlinePencilSquare,
  HiOutlineChatBubbleLeftRight,
  HiOutlineExclamationTriangle,
  HiOutlineClock
} from 'react-icons/hi2'
import { RiCarLine, RiTruckLine, RiWhatsappLine } from 'react-icons/ri'
import { usePortalAuth } from '../context/PortalAuthContext'
import './PortalSalesSurvey.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const FOLLOW_UP_STATUSES = [
  'PERLU FOLLOW UP',
  'PUAS',
  'BIASA SAJA',
  'TIDAK PUAS',
  'KOMPLEN',
  'SARAN',
  'TIDAK DIANGKAT',
  'NOMOR SALAH',
  'DITOLAK/REJECT',
  'PERJANJIAN',
  'SALAH SAMBUNG',
  'SURVEY WA'
]

const SCORED_STATUSES = ['PUAS', 'BIASA SAJA', 'TIDAK PUAS', 'KOMPLEN']
const WA_ELIGIBLE_STATUSES = ['DITOLAK/REJECT', 'NOMOR SALAH', 'SURVEY WA', 'SURVEY_WA']

const calculateWarrantyAge = (pktDate) => {
  if (!pktDate || pktDate === '0000-00-00') return { text: '-', days: 0 }
  const cleanDate = String(pktDate).substring(0, 10)
  const start = new Date(`${cleanDate}T00:00:00+07:00`)
  if (isNaN(start.getTime())) return { text: '-', days: 0 }

  const now = new Date()
  const jakartaNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
  jakartaNow.setHours(0, 0, 0, 0)
  start.setHours(0, 0, 0, 0)

  const diffTime = Math.max(0, jakartaNow - start)
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
  return { text: `${diffDays} Hari`, days: diffDays }
}

const getWarrantyAgeClass = (days) => {
  if (days >= 30) return 'pss-age-expired'
  if (days > 20) return 'pss-age-danger'
  if (days > 3) return 'pss-age-warning'
  return ''
}

const getFollowUpBadgeClass = (status) => {
  const s = String(status || 'PERLU FOLLOW UP').toUpperCase()
  if (!status || s === 'PERLU FOLLOW UP') return 'pss-badge-red'
  if (s === 'PUAS') return 'pss-badge-green'
  if (s === 'BIASA SAJA' || s === 'SARAN') return 'pss-badge-blue'
  if (s === 'TIDAK PUAS' || s === 'KOMPLEN') return 'pss-badge-orange'
  if (s === 'SURVEY WA' || s === 'SURVEY_WA') return 'pss-badge-purple'
  return 'pss-badge-yellow'
}

const formatDisplayDate = (dateStr) => {
  if (!dateStr || dateStr === '0000-00-00') return 'Pilih Tanggal'
  const clean = String(dateStr).substring(0, 10)
  const parts = clean.split('-')
  if (parts.length !== 3) return clean
  const y = parseInt(parts[0], 10)
  const m = parseInt(parts[1], 10) - 1
  const d = parseInt(parts[2], 10)
  if (isNaN(y) || isNaN(m) || isNaN(d)) return clean
  return `${d} ${MONTH_NAMES[m] || ''} ${y}`
}

const CustomDatePicker = ({ value, onChange, label }) => {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)

  const initialDate = value && value !== '0000-00-00' ? new Date(`${String(value).substring(0, 10)}T00:00:00`) : new Date()
  const [viewMonth, setViewMonth] = useState(isNaN(initialDate.getTime()) ? new Date().getMonth() : initialDate.getMonth())
  const [viewYear, setViewYear] = useState(isNaN(initialDate.getTime()) ? new Date().getFullYear() : initialDate.getFullYear())

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const firstDay = new Date(viewYear, viewMonth, 1).getDay()

  const handleSelectDay = (day) => {
    const formatted = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    onChange(formatted)
    setIsOpen(false)
  }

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

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {label && <label className="pss-form-label" style={{ display: 'block', marginBottom: '0.3rem' }}>{label}</label>}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="pss-input"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', textAlign: 'left' }}
      >
        <span>{formatDisplayDate(value)}</span>
        <HiOutlineCalendarDays size={16} style={{ color: '#64748b' }} />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 80,
            width: '260px',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '0.85rem',
            boxShadow: '0 16px 32px -8px rgba(15, 23, 42, 0.2)',
            padding: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <button type="button" onClick={prevMonth} className="pss-month-arrow">
              <HiOutlineChevronLeft size={15} />
            </button>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button type="button" onClick={nextMonth} className="pss-month-arrow">
              <HiOutlineChevronRight size={15} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', marginBottom: '4px' }}>
            {DAY_NAMES.map((d) => (
              <span key={d} style={{ fontSize: '0.65rem', fontWeight: 700, color: '#94a3b8' }}>{d}</span>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1
              const dateCandidate = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const isSelected = String(value || '').substring(0, 10) === dateCandidate
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  style={{
                    border: 'none',
                    borderRadius: '0.4rem',
                    padding: '0.35rem 0',
                    fontSize: '0.74rem',
                    fontWeight: isSelected ? 800 : 600,
                    background: isSelected ? '#e60012' : 'transparent',
                    color: isSelected ? '#ffffff' : '#1e293b',
                    cursor: 'pointer'
                  }}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const SalesSurveyFollowUpModal = ({ isOpen, data, onClose, onSave, isLoading, userName }) => {
  const [statusFollowUp, setStatusFollowUp] = useState('PERLU FOLLOW UP')
  const [catatan, setCatatan] = useState('')
  const [estimasiNilai, setEstimasiNilai] = useState('')
  const [ikutPenyerahan, setIkutPenyerahan] = useState(false)
  const [waModalData, setWaModalData] = useState(null)

  useEffect(() => {
    if (data) {
      setStatusFollowUp(data.status_follow_up || 'PERLU FOLLOW UP')
      setCatatan(data.catatan_survey || '')
      setEstimasiNilai(data.estimasi_nilai_survey ? String(data.estimasi_nilai_survey) : '')
      setIkutPenyerahan(data.ikut_penyerahan === 'Yes')
      setWaModalData(null)
    }
  }, [data])

  if (!isOpen || !data) return null

  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour >= 4 && hour < 11) return 'Pagi'
    if (hour >= 11 && hour < 15) return 'Siang'
    if (hour >= 15 && hour < 18) return 'Sore'
    return 'Malam'
  }

  const handleOpenWaPreview = (type) => {
    const greeting = getGreeting()
    const csmName = userName || 'Tim Customer Satisfaction'
    let msg = ''
    let title = ''

    if (type === 1) {
      title = 'Pesan Singkat (WA 1)'
      msg = `Selamat ${greeting} Bapak/Ibu *${data.nama}*. Saya ${csmName} dari Dealer *Mitsubishi Sun Motor Margahayu Bekasi*.\n\nApakah saat ini Bapak/Ibu ada waktu luang sebentar? Ada hal penting yang ingin saya konfirmasi terkait proses pembelian dan pelayanan kendaraan *${data.kendaraan || 'Mitsubishi'}* yang baru saja Bapak/Ibu terima.\n\nTerima kasih.`
    } else if (type === 2) {
      title = 'Konfirmasi Pelayanan (WA 2)'
      msg = `Terima kasih atas waktunya Bapak/Ibu *${data.nama}*.\n\nSaya ingin mengonfirmasi, bagaimana pelayanan dari tim sales kami (*${data.salesman || '-'}*) selama proses pembelian hingga penyerahan kendaraan *${data.kendaraan || 'Mitsubishi'}*? Apakah semuanya sudah berjalan baik dan sesuai dengan harapan Bapak/Ibu?`
    } else if (type === '3_puas') {
      title = 'Feedback Puas (WA 3)'
      msg = `Alhamdulillah, senang sekali mendengarnya Bapak/Ibu *${data.nama}*. Terima kasih banyak atas kepercayaannya memilih Dealer *Mitsubishi Sun Motor Margahayu Bekasi*.\n\nSebagai informasi, dalam beberapa waktu ke depan akan ada *Survey Kepuasan Pelanggan Resmi dari Mitsubishi Motors (MMKSI)* yang dikirimkan melalui *Email atau WhatsApp* Bapak/Ibu.\n\nMohon kesediaannya untuk dapat mengisi survey tersebut dan memberikan *nilai sempurna (10)* untuk pelayanan kami. Penilaian Bapak/Ibu sangat berarti bagi kami.\n\nJika ke depannya ada hal yang ingin ditanyakan terkait kendaraan atau booking service, jangan ragu untuk menghubungi kami kembali. Terima kasih, sehat dan sukses selalu untuk Bapak/Ibu sekeluarga! 🙏😊`
    } else if (type === '3_tidak_puas') {
      title = 'Feedback Tidak Puas (WA 3)'
      msg = `Terima kasih banyak atas masukannya Bapak/Ibu *${data.nama}*.\n\nSebelumnya saya mewakili manajemen *Mitsubishi Sun Motor Margahayu Bekasi* memohon maaf yang sebesar-besarnya atas ketidaknyamanan yang Bapak/Ibu alami.\n\nMasukan dan keluhan Bapak/Ibu sudah saya catat dan akan segera saya sampaikan kepada Kepala Cabang serta Supervisor terkait (*${data.spv || '-'}*) agar segera ditindaklanjuti dan menjadi evaluasi perbaikan layanan kami.\n\nTerima kasih atas kejujuran dan waktunya Bapak/Ibu. Kami berkomitmen untuk memberikan pelayanan yang jauh lebih baik lagi ke depannya. Sehat selalu untuk Bapak/Ibu sekeluarga. 🙏`
    }

    setWaModalData({ title, message: msg })
  }

  const handleConfirmSendWa = () => {
    if (!waModalData) return
    let phone = String(data.phone || '').replace(/[^0-9]/g, '')
    if (phone.startsWith('0')) {
      phone = '62' + phone.substring(1)
    }
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(waModalData.message)}`
    window.open(url, '_blank')

    const newNote = catatan
      ? `${catatan}\n[Kirim ${waModalData.title}]`
      : `[Kirim ${waModalData.title}]`

    setWaModalData(null)
    onSave({
      ...data,
      status_follow_up: 'SURVEY WA',
      catatan_survey: newNote,
      estimasi_nilai_survey: estimasiNilai,
      ikut_penyerahan: ikutPenyerahan ? 'Yes' : 'No'
    })
  }

  const isWaMode = WA_ELIGIBLE_STATUSES.includes(String(data.status_follow_up || '').toUpperCase())
  const isScored = SCORED_STATUSES.includes(statusFollowUp)

  return (
    <div className="pss-modal-backdrop" onClick={onClose}>
      <div className="pss-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="pss-modal-header">
          <h2 className="pss-modal-title">
            <HiOutlineChatBubbleLeftRight size={20} style={{ color: '#e60012' }} />
            <span>Follow Up Survey Penjualan</span>
          </h2>
          <button type="button" onClick={onClose} className="pss-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pss-modal-body">
          {isWaMode ? (
            <div className="pss-script-box" style={{ background: '#f0fdf4', borderColor: '#bbf7d0', color: '#14532d' }}>
              <div className="pss-script-title" style={{ color: '#15803d' }}>Kirim Pesan WhatsApp Survey:</div>
              <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.76rem' }}>
                Status saat ini memungkinkan tindak lanjut via WhatsApp ke nomor <strong>{data.phone || '-'}</strong>:
              </p>
              <div className="pss-wa-grid">
                <button type="button" onClick={() => handleOpenWaPreview(1)} className="pss-wa-btn">
                  <RiWhatsappLine size={15} />
                  <span>Whatsapp 1 (Salam)</span>
                </button>
                <button type="button" onClick={() => handleOpenWaPreview(2)} className="pss-wa-btn">
                  <RiWhatsappLine size={15} />
                  <span>Whatsapp 2 (Konfirmasi)</span>
                </button>
                <button type="button" onClick={() => handleOpenWaPreview('3_puas')} className="pss-wa-btn">
                  <RiWhatsappLine size={15} />
                  <span>WA 3 (Respon Puas)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenWaPreview('3_tidak_puas')}
                  className="pss-wa-btn"
                  style={{ background: '#ea580c' }}
                >
                  <RiWhatsappLine size={15} />
                  <span>WA 3 (Tidak Puas)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pss-script-box">
              <div className="pss-script-title">Script Follow Up:</div>
              <p style={{ margin: 0 }}>
                &ldquo;Selamat {getGreeting()} Bapak/Ibu <strong>{data.nama}</strong>, saya{' '}
                <strong>{userName || 'Admin CSM'}</strong> dari Dealer{' '}
                <strong>Mitsubishi Sun Motor Margahayu Bekasi</strong>. Gimana untuk mobil{' '}
                <strong>{data.kendaraan || 'Mitsubishi'}</strong> yang baru dikirim, apakah semua proses pembelian dan
                pelayanan dari sales kami (<strong>{data.salesman || '-'}</strong>) sudah sesuai harapan Bapak/Ibu?
                <br />
                <br />
                Sekalian saya ingin menginformasikan bahwa nanti akan ada survey resmi dari Mitsubishi Motors (MMKSI)
                melalui Email/WhatsApp, mohon dibantu untuk pengisian nilai pelayanannya ya Pak/Bu. Terima kasih.&rdquo;
              </p>
            </div>
          )}

          <div className="pss-form-group">
            <label className="pss-form-label">Status Follow Up</label>
            <select
              value={statusFollowUp}
              onChange={(e) => {
                const nextStatus = e.target.value
                setStatusFollowUp(nextStatus)
                if (!SCORED_STATUSES.includes(nextStatus)) {
                  setEstimasiNilai('')
                  setIkutPenyerahan(false)
                }
              }}
              className="pss-select"
            >
              {FOLLOW_UP_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {isScored && (
            <>
              <div className="pss-form-group">
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '0.6rem',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#1e293b'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={ikutPenyerahan}
                    onChange={(e) => setIkutPenyerahan(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#e60012', cursor: 'pointer' }}
                  />
                  <span>Apakah sales mengikuti proses penyerahan kendaraan?</span>
                </label>
              </div>

              <div className="pss-form-group">
                <label className="pss-form-label">Estimasi Nilai Survey (1 - 10)</label>
                <div className="pss-score-grid">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setEstimasiNilai(String(num))}
                      className={`pss-score-btn ${String(estimasiNilai) === String(num) ? 'is-selected' : ''}`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="pss-form-group" style={{ marginBottom: 0 }}>
            <label className="pss-form-label">Catatan Survey</label>
            <textarea
              rows={4}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Masukkan catatan hasil perbincangan survey..."
              className="pss-textarea"
            />
          </div>
        </div>

        <div className="pss-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="pss-btn"
            style={{ background: '#f1f5f9', color: '#475569' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              onSave({
                ...data,
                status_follow_up: statusFollowUp,
                catatan_survey: catatan,
                estimasi_nilai_survey: isScored ? estimasiNilai : null,
                ikut_penyerahan: isScored ? (ikutPenyerahan ? 'Yes' : 'No') : null
              })
            }
            className="pss-btn"
            style={{ background: '#e60012', color: '#ffffff' }}
          >
            {isLoading ? 'Menyimpan...' : 'Simpan Follow Up'}
          </button>
        </div>

        {waModalData && (
          <div className="pss-modal-backdrop" onClick={() => setWaModalData(null)}>
            <div className="pss-modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
              <div className="pss-modal-header">
                <h3 className="pss-modal-title">
                  <RiWhatsappLine size={19} style={{ color: '#16a34a' }} />
                  <span>Preview {waModalData.title}</span>
                </h3>
                <button type="button" onClick={() => setWaModalData(null)} className="pss-modal-close">
                  <HiOutlineXMark size={18} />
                </button>
              </div>
              <div className="pss-modal-body">
                <label className="pss-form-label" style={{ display: 'block', marginBottom: '0.4rem' }}>
                  Pesan yang akan dikirim (dapat diedit):
                </label>
                <textarea
                  rows={8}
                  value={waModalData.message}
                  onChange={(e) => setWaModalData({ ...waModalData, message: e.target.value })}
                  className="pss-textarea"
                />
              </div>
              <div className="pss-modal-footer">
                <button
                  type="button"
                  onClick={() => setWaModalData(null)}
                  className="pss-btn"
                  style={{ background: '#f1f5f9', color: '#475569' }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSendWa}
                  className="pss-btn"
                  style={{ background: '#16a34a', color: '#ffffff' }}
                >
                  <RiWhatsappLine size={16} />
                  <span>Kirim WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const SalesSurveyEditModal = ({ isOpen, data, onClose, onSave, isLoading }) => {
  const [formData, setFormData] = useState(null)

  useEffect(() => {
    if (data) {
      setFormData({ ...data })
    }
  }, [data])

  if (!isOpen || !formData) return null

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <div className="pss-modal-backdrop" onClick={onClose}>
      <div className="pss-modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="pss-modal-header">
          <h2 className="pss-modal-title">
            <HiOutlinePencilSquare size={20} style={{ color: '#2563eb' }} />
            <span>Edit Data Survey Konsumen</span>
          </h2>
          <button type="button" onClick={onClose} className="pss-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pss-modal-body">
          <div className="pss-detail-grid">
            <div className="pss-detail-row-2">
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">Nama Konsumen</label>
                <input
                  type="text"
                  value={formData.nama || ''}
                  onChange={(e) => handleChange('nama', e.target.value)}
                  className="pss-input"
                />
              </div>
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">No. Telp / WhatsApp</label>
                <input
                  type="text"
                  value={formData.phone || ''}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  className="pss-input"
                />
              </div>
            </div>

            <div className="pss-detail-row-2">
              <CustomDatePicker
                label="Tanggal Lahir"
                value={formData.birthday ? String(formData.birthday).substring(0, 10) : ''}
                onChange={(val) => handleChange('birthday', val)}
              />
              <CustomDatePicker
                label="Tanggal Warranty (PKT)"
                value={formData.pkt_date ? String(formData.pkt_date).substring(0, 10) : ''}
                onChange={(val) => handleChange('pkt_date', val)}
              />
            </div>

            <div className="pss-detail-row-2">
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">Merk / Kendaraan</label>
                <input
                  type="text"
                  value={formData.kendaraan || ''}
                  onChange={(e) => handleChange('kendaraan', e.target.value)}
                  className="pss-input"
                />
              </div>
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">No. Rangka</label>
                <input
                  type="text"
                  value={formData.no_rangka || ''}
                  onChange={(e) => handleChange('no_rangka', e.target.value.toUpperCase())}
                  className="pss-input"
                />
              </div>
            </div>

            <div className="pss-detail-row-2">
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">Salesman</label>
                <input
                  type="text"
                  value={formData.salesman || ''}
                  onChange={(e) => handleChange('salesman', e.target.value)}
                  className="pss-input"
                />
              </div>
              <div className="pss-form-group" style={{ marginBottom: 0 }}>
                <label className="pss-form-label">SPV</label>
                <input
                  type="text"
                  value={formData.spv || ''}
                  onChange={(e) => handleChange('spv', e.target.value)}
                  className="pss-input"
                />
              </div>
            </div>

            <div className="pss-form-group" style={{ marginBottom: 0 }}>
              <label className="pss-form-label">Alamat</label>
              <textarea
                rows={2}
                value={formData.alamat || ''}
                onChange={(e) => handleChange('alamat', e.target.value)}
                className="pss-textarea"
              />
            </div>
          </div>
        </div>

        <div className="pss-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="pss-btn"
            style={{ background: '#f1f5f9', color: '#475569' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSave(formData)}
            className="pss-btn"
            style={{ background: '#2563eb', color: '#ffffff' }}
          >
            {isLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>
    </div>
  )
}

const SalesSurveyDetailModal = ({
  isOpen,
  data,
  onClose,
  onOpenFollowUp,
  onOpenEdit,
  onNext,
  canEdit
}) => {
  const [showCustomerExtra, setShowCustomerExtra] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState([])
  const [isLoadingLogs, setIsLoadingLogs] = useState(false)
  const [isAiModalOpen, setIsAiModalOpen] = useState(false)
  const [aiInsight, setAiInsight] = useState('')
  const [isGeneratingAi, setIsGeneratingAi] = useState(false)

  useEffect(() => {
    setShowCustomerExtra(false)
    setShowLogs(false)
    setIsAiModalOpen(false)
    setAiInsight('')

    if (!isOpen || !data?.id) {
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
      .catch((err) => console.error('Failed fetching logs:', err))
      .finally(() => {
        if (!cancelled) setIsLoadingLogs(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, data?.id, data?.status_follow_up, data?.catatan_survey])

  if (!isOpen || !data) return null

  const ageInfo = calculateWarrantyAge(data.pkt_date)

  const handleGenerateAiInsight = async () => {
    setIsAiModalOpen(true)
    if (aiInsight) return

    setIsGeneratingAi(true)
    try {
      const res = await fetch(`${API_BASE_URL}/vehicle-sales/${data.id}/ai-insight`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      const json = await res.json()
      if (json.success && json.insight) {
        setAiInsight(json.insight)
      } else {
        setAiInsight(json.message || 'Gagal menghasilkan rekomendasi AI.')
      }
    } catch (err) {
      console.error('Error generating AI insight:', err)
      setAiInsight('Terjadi kesalahan jaringan saat menghubungi layanan AI.')
    } finally {
      setIsGeneratingAi(false)
    }
  }

  return (
    <div className="pss-modal-backdrop" onClick={onClose}>
      <div className="pss-modal-card modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="pss-modal-header">
          <h2 className="pss-modal-title">
            <HiOutlineDocumentText size={20} style={{ color: '#e60012' }} />
            <span>Detail Survey Konsumen</span>
          </h2>
          <button type="button" onClick={onClose} className="pss-modal-close">
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="pss-modal-body">
          <div className="pss-detail-grid">
            <div className="pss-detail-row-2">
              <div className="pss-detail-item">
                <span className="pss-detail-label">ID / Tipe Kendaraan</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.1rem' }}>
                  <span className="pss-detail-value is-mono">#{data.id}</span>
                  <span className={`pss-type-pill ${data.type === 'Commercial Vehicle' ? 'is-cv' : 'is-pc'}`}>
                    {data.type}
                  </span>
                </div>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">Umur (dari Warranty)</span>
                <span className={`pss-detail-value ${getWarrantyAgeClass(ageInfo.days)}`}>
                  {ageInfo.text}
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                  PKT: {data.pkt_date ? String(data.pkt_date).substring(0, 10) : '-'}
                </span>
              </div>
            </div>

            <div className="pss-detail-row-2">
              <div className="pss-detail-item">
                <span className="pss-detail-label">Nama Konsumen</span>
                <span className="pss-detail-value" style={{ fontSize: '0.94rem' }}>{data.nama}</span>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">No. Telp / WhatsApp</span>
                <span className="pss-detail-value is-mono">{data.phone || '-'}</span>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowCustomerExtra((prev) => !prev)}
                className="pss-log-toggle"
              >
                <span>Tanggal Lahir & Alamat</span>
                {showCustomerExtra ? <HiOutlineChevronUp size={15} /> : <HiOutlineChevronDown size={15} />}
              </button>

              {showCustomerExtra && (
                <div
                  style={{
                    marginTop: '0.5rem',
                    padding: '0.65rem 0.8rem',
                    borderRadius: '0.6rem',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem'
                  }}
                >
                  <div className="pss-detail-item">
                    <span className="pss-detail-label">Tanggal Lahir</span>
                    <span className="pss-detail-value">
                      {data.birthday ? String(data.birthday).substring(0, 10) : '-'}
                    </span>
                  </div>
                  <div className="pss-detail-item">
                    <span className="pss-detail-label">Alamat</span>
                    <span className="pss-detail-value" style={{ fontWeight: 500, fontSize: '0.82rem', lineHeight: 1.45 }}>
                      {data.alamat || '-'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="pss-detail-row-2 pss-detail-divider">
              <div className="pss-detail-item">
                <span className="pss-detail-label">Merk / Kendaraan</span>
                <span className="pss-detail-value">{data.kendaraan || '-'}</span>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">No. Rangka</span>
                <span className="pss-detail-value is-mono">{data.no_rangka}</span>
              </div>
            </div>

            <div className="pss-detail-row-2">
              <div className="pss-detail-item">
                <span className="pss-detail-label">Salesman / SPV</span>
                <span className="pss-detail-value">
                  {data.salesman || '-'} / {data.spv || '-'}
                </span>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">Tanggal Warranty (PKT)</span>
                <span className="pss-detail-value">
                  {data.pkt_date ? String(data.pkt_date).substring(0, 10) : '-'}
                </span>
              </div>
            </div>

            <div className="pss-detail-row-2 pss-detail-divider">
              <div className="pss-detail-item">
                <span className="pss-detail-label">Status Follow Up</span>
                <div style={{ marginTop: '0.18rem' }}>
                  <span className={`pss-status-badge ${getFollowUpBadgeClass(data.status_follow_up)}`}>
                    {data.status_follow_up || 'PERLU FOLLOW UP'}
                  </span>
                </div>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">Sales Ikut Penyerahan</span>
                <span className="pss-detail-value">
                  {data.ikut_penyerahan === 'Yes'
                    ? 'Ya (Ikut)'
                    : data.ikut_penyerahan === 'No'
                      ? 'Tidak'
                      : '-'}
                </span>
              </div>
            </div>

            <div className="pss-detail-row-2">
              <div className="pss-detail-item">
                <span className="pss-detail-label">Estimasi Nilai Survey</span>
                <span className="pss-detail-value">
                  {data.estimasi_nilai_survey ? `${data.estimasi_nilai_survey} / 10` : '-'}
                </span>
              </div>
              <div className="pss-detail-item">
                <span className="pss-detail-label">Catatan Survey Terakhir</span>
                <span className="pss-detail-value" style={{ fontWeight: 500, whiteSpace: 'pre-wrap' }}>
                  {data.catatan_survey || '-'}
                </span>
              </div>
            </div>

            <div className="pss-detail-divider">
              <button
                type="button"
                onClick={() => setShowLogs((prev) => !prev)}
                className="pss-log-toggle"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <HiOutlineClock size={16} />
                  <span>Log Tindak Lanjut & Status ({logs.length})</span>
                </span>
                {showLogs ? <HiOutlineChevronUp size={16} /> : <HiOutlineChevronDown size={16} />}
              </button>

              {showLogs && (
                <div className="pss-log-list">
                  {isLoadingLogs ? (
                    <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '0.5rem' }}>
                      Memuat riwayat status...
                    </div>
                  ) : logs.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', padding: '0.5rem' }}>
                      Belum ada riwayat tindak lanjut.
                    </div>
                  ) : (
                    logs.map((log) => (
                      <div key={log.id} className="pss-log-item">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.25rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span className="pss-status-badge pss-badge-gray">
                              {log.jenis_status === 'proses' ? `PROSES: ${log.status_proses}` : 'SURVEY'}
                            </span>
                            {log.status_follow_up && (
                              <span className={`pss-status-badge ${getFollowUpBadgeClass(log.status_follow_up)}`}>
                                {log.status_follow_up}
                              </span>
                            )}
                            {log.estimasi_nilai && (
                              <span className="pss-status-badge pss-badge-blue">
                                Nilai: {log.estimasi_nilai}/10
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                            {log.created_at ? new Date(log.created_at).toLocaleString('id-ID') : '-'}
                          </span>
                        </div>
                        {log.catatan && (
                          <div style={{ color: '#1e293b', marginTop: '0.2rem', whiteSpace: 'pre-wrap' }}>
                            {log.catatan}
                          </div>
                        )}
                        <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '0.22rem' }}>
                          Oleh: {log.user_pencatat || 'Admin Portal'}
                          {log.ikut_penyerahan ? ` • Ikut Penyerahan: ${log.ikut_penyerahan === 'Yes' ? 'Ya' : 'Tidak'}` : ''}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pss-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="pss-btn"
            style={{ background: '#f1f5f9', color: '#475569' }}
          >
            Tutup
          </button>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
            <button
              type="button"
              onClick={handleGenerateAiInsight}
              className="pss-btn"
              style={{ background: '#9333ea', color: '#ffffff' }}
            >
              <HiOutlineSparkles size={15} />
              <span>AI Insight</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => onOpenEdit(data)}
                className="pss-btn"
                style={{ background: '#2563eb', color: '#ffffff' }}
              >
                <HiOutlinePencilSquare size={15} />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenFollowUp(data)}
              className="pss-btn"
              style={{ background: '#16a34a', color: '#ffffff' }}
            >
              <HiOutlineChatBubbleLeftRight size={15} />
              <span>Tindak Lanjut</span>
            </button>

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="pss-btn"
                style={{ background: '#e60012', color: '#ffffff' }}
              >
                <span>Next</span>
                <HiOutlineChevronRight size={15} />
              </button>
            )}
          </div>
        </div>

        {isAiModalOpen && (
          <div className="pss-modal-backdrop" onClick={() => setIsAiModalOpen(false)}>
            <div className="pss-modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
              <div className="pss-modal-header">
                <h3 className="pss-modal-title" style={{ color: '#7e22ce' }}>
                  <HiOutlineSparkles size={19} />
                  <span>Rekomendasi AI Follow Up</span>
                </h3>
                <button type="button" onClick={() => setIsAiModalOpen(false)} className="pss-modal-close">
                  <HiOutlineXMark size={18} />
                </button>
              </div>
              <div className="pss-modal-body">
                {isGeneratingAi ? (
                  <div className="pss-empty-state" style={{ padding: '2rem 1rem' }}>
                    <div className="pss-spinner" style={{ borderTopColor: '#9333ea' }} />
                    <span>Menganalisis profil & riwayat konsumen...</span>
                  </div>
                ) : (
                  <div
                    style={{
                      background: '#faf5ff',
                      border: '1px solid #e9d5ff',
                      borderRadius: '0.75rem',
                      padding: '0.95rem',
                      fontSize: '0.82rem',
                      lineHeight: 1.6,
                      color: '#3b0764',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    {aiInsight}
                  </div>
                )}
              </div>
              <div className="pss-modal-footer" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setIsAiModalOpen(false)}
                  className="pss-btn"
                  style={{ background: '#9333ea', color: '#ffffff' }}
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function PortalSalesSurvey() {
  const { user } = usePortalAuth()
  const [items, setItems] = useState([])
  const [counts, setCounts] = useState({
    pkt: 0,
    pc_survey: 0,
    cv_survey: 0,
    belum_fu: 0,
    pc_belum_fu: 0,
    cv_belum_fu: 0
  })

  const [typeFilter, setTypeFilter] = useState('Passenger Car')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [filterBelum, setFilterBelum] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear())

  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [detailData, setDetailData] = useState(null)
  const [followUpData, setFollowUpData] = useState(null)
  const [editData, setEditData] = useState(null)
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })

  const monthPickerRef = useRef(null)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast((prev) => (prev.message === message ? { show: false, message: '', type: 'success' } : prev))
    }, 3500)
  }, [])

  useEffect(() => {
    const handleOutside = (e) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target)) {
        setIsMonthPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const fetchSurveyItems = useCallback(async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams()
      params.append('mode', 'survey')
      if (typeFilter !== 'all') params.append('type', typeFilter)
      if (debouncedSearchQuery.trim()) {
        params.append('search', debouncedSearchQuery.trim())
      } else if (filterBelum) {
        params.append('filter_belum', '1')
      } else if (selectedMonth) {
        params.append('month', selectedMonth)
      }

      const res = await fetch(`${API_BASE_URL}/vehicle-sales?${params.toString()}`)
      const json = await res.json()
      if (json.success) {
        const list = json.data || []
        setItems(list)
        if (json.counts) setCounts((prev) => ({ ...prev, ...json.counts }))
        setDetailData((prev) => (prev ? list.find((s) => s.id === prev.id) || prev : null))
      } else {
        showToast('Gagal memuat data Sales Survey.', 'error')
      }
    } catch (err) {
      console.error('Error fetching sales survey:', err)
      showToast('Terjadi kesalahan jaringan saat memuat data.', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [typeFilter, debouncedSearchQuery, filterBelum, selectedMonth, showToast])

  useEffect(() => {
    fetchSurveyItems()
  }, [fetchSurveyItems])

  const handlePrevMonth = () => {
    setFilterBelum(false)
    const [year, month] = selectedMonth.split('-').map(Number)
    const d = new Date(year, month - 2, 1)
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  const handleNextMonth = () => {
    setFilterBelum(false)
    const [year, month] = selectedMonth.split('-').map(Number)
    const d = new Date(year, month, 1)
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  const formatMonthLabel = (yyyyMm) => {
    if (!yyyyMm) return ''
    const [year, month] = yyyyMm.split('-').map(Number)
    return `${MONTH_NAMES[month - 1] || ''} ${year}`
  }

  const handleSaveFollowUp = async (updatedPayload) => {
    setIsSaving(true)
    try {
      const res = await fetch(`${API_BASE_URL}/vehicle-sales/${updatedPayload.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status_follow_up: updatedPayload.status_follow_up,
          catatan_survey: updatedPayload.catatan_survey,
          estimasi_nilai_survey: updatedPayload.estimasi_nilai_survey,
          ikut_penyerahan: updatedPayload.ikut_penyerahan,
          user_pencatat: user?.name || 'Admin Portal'
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast(`Follow Up Survey ${updatedPayload.nama} berhasil disimpan!`)
        setFollowUpData(null)
        if (detailData && detailData.id === updatedPayload.id) {
          setDetailData(json.data)
        }
        fetchSurveyItems()
      } else {
        showToast(json.message || 'Gagal menyimpan follow up survey.', 'error')
      }
    } catch (err) {
      console.error('Error saving follow up:', err)
      showToast('Terjadi kesalahan jaringan.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveEdit = async (editedRow) => {
    setIsSaving(true)
    try {
      const res = await fetch(`${API_BASE_URL}/vehicle-sales/${editedRow.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: editedRow.nama,
          phone: editedRow.phone,
          birthday: editedRow.birthday || null,
          pkt_date: editedRow.pkt_date || null,
          kendaraan: editedRow.kendaraan,
          no_rangka: editedRow.no_rangka,
          salesman: editedRow.salesman,
          spv: editedRow.spv,
          alamat: editedRow.alamat,
          user_pencatat: user?.name || 'Admin Portal'
        })
      })
      const json = await res.json()
      if (json.success) {
        showToast('Data konsumen berhasil diperbarui!')
        setEditData(null)
        if (detailData && detailData.id === editedRow.id) {
          setDetailData(json.data)
        }
        fetchSurveyItems()
      } else {
        showToast(json.message || 'Gagal memperbarui data konsumen.', 'error')
      }
    } catch (err) {
      console.error('Error updating survey consumer:', err)
      showToast('Terjadi kesalahan jaringan.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDownloadExcel = () => {
    if (items.length === 0) {
      showToast('Tidak ada data untuk diunduh.', 'error')
      return
    }

    const exportRows = items.map((s) => ({
      'ID': s.id,
      'Tipe': s.type,
      'Nama Konsumen': s.nama || '-',
      'No. Telp': s.phone || '-',
      'Tanggal Lahir': s.birthday ? String(s.birthday).substring(0, 10) : '-',
      'Alamat': s.alamat || '-',
      'Merk / Kendaraan': s.kendaraan || '-',
      'No. Rangka': s.no_rangka || '-',
      'No. Mesin': s.no_mesin || '-',
      'Salesman': s.salesman || '-',
      'SPV': s.spv || '-',
      'Tanggal PDI': s.pdi_date ? String(s.pdi_date).substring(0, 10) : '-',
      'Tanggal Warranty (PKT)': s.pkt_date ? String(s.pkt_date).substring(0, 10) : '-',
      'Status Proses': s.status_proses || 'PKT',
      'Status Follow Up': s.status_follow_up || 'PERLU FOLLOW UP',
      'Sales Ikut Penyerahan': s.ikut_penyerahan === 'Yes' ? 'Ya' : s.ikut_penyerahan === 'No' ? 'Tidak' : '-',
      'Estimasi Nilai': s.estimasi_nilai_survey || '-',
      'Catatan Survey': s.catatan_survey || '-'
    }))

    const ws = XLSX.utils.json_to_sheet(exportRows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Sales Survey')
    const suffix = filterBelum ? 'Belum_FU' : selectedMonth
    XLSX.writeFile(wb, `Data_Sales_Survey_${suffix}.xlsx`)
  }

  const canEdit = user?.role === 'superadmin' || user?.role === 'admin'
  const pcCount = filterBelum ? (counts.pc_belum_fu ?? 0) : (counts.pc_survey ?? 0)
  const cvCount = filterBelum ? (counts.cv_belum_fu ?? 0) : (counts.cv_survey ?? 0)

  return (
    <div className="pss-page">
      <div className="pss-header">
        <div className="pss-header-left">
          <div className="pss-header-icon">
            <HiOutlineClipboardDocumentCheck size={24} />
          </div>
          <div>
            <h1 className="pss-title">Sales Survey</h1>
            <p className="pss-subtitle">
              Kelola dan perbarui status follow up survey penjualan kendaraan (PKT).
            </p>
          </div>
        </div>

        <div className="pss-header-actions">
          <div className="pss-search-box">
            <HiOutlineMagnifyingGlass size={15} className="pss-search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, rangka, sales..."
              className="pss-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="pss-search-clear"
                title="Reset pencarian"
              >
                <HiOutlineXMark size={14} />
              </button>
            )}
          </div>

          <div className="pss-month-nav" ref={monthPickerRef}>
            <button
              type="button"
              onClick={handlePrevMonth}
              className="pss-month-arrow"
              title="Bulan Sebelumnya"
            >
              <HiOutlineChevronLeft size={15} />
            </button>

            <button
              type="button"
              onClick={() => {
                const [year] = selectedMonth.split('-').map(Number)
                setPickerYear(year)
                setIsMonthPickerOpen((prev) => !prev)
              }}
              className="pss-month-trigger"
            >
              {formatMonthLabel(selectedMonth)}
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              className="pss-month-arrow"
              title="Bulan Berikutnya"
            >
              <HiOutlineChevronRight size={15} />
            </button>

            {isMonthPickerOpen && (
              <div className="pss-month-popover">
                <div className="pss-month-year-bar">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="pss-month-arrow"
                  >
                    <HiOutlineChevronLeft size={15} />
                  </button>
                  <span style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0f172a' }}>
                    {pickerYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="pss-month-arrow"
                  >
                    <HiOutlineChevronRight size={15} />
                  </button>
                </div>

                <div className="pss-month-grid">
                  {SHORT_MONTHS.map((mName, idx) => {
                    const monthVal = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`
                    const isSelected = selectedMonth === monthVal && !filterBelum
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setSelectedMonth(monthVal)
                          setFilterBelum(false)
                          setIsMonthPickerOpen(false)
                        }}
                        className={`pss-month-cell ${isSelected ? 'is-selected' : ''}`}
                      >
                        {mName}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterBelum((prev) => !prev)}
            className={`pss-btn pss-btn-filter ${filterBelum ? 'is-active' : ''}`}
          >
            <span>Belum FU</span>
            <span className="pss-filter-badge">{counts.belum_fu ?? 0}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            className="pss-btn pss-btn-excel"
            title="Download Data ke Excel"
          >
            <HiOutlineArrowDownTray size={16} />
            <span>Download Excel</span>
          </button>
        </div>
      </div>

      <div className="pss-table-card">
        <div className="pss-type-tabs">
          <button
            type="button"
            onClick={() => setTypeFilter('Passenger Car')}
            className={`pss-type-tab ${typeFilter === 'Passenger Car' ? 'is-active' : ''}`}
          >
            <RiCarLine size={16} />
            <span>Passenger Car (PC)</span>
            <span className="pss-type-tab-count">{pcCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Commercial Vehicle')}
            className={`pss-type-tab ${typeFilter === 'Commercial Vehicle' ? 'is-active' : ''}`}
          >
            <RiTruckLine size={16} />
            <span>Commercial Vehicle (CV)</span>
            <span className="pss-type-tab-count">{cvCount}</span>
          </button>
        </div>

        <div className="pss-table-head">
          <div>Nama Konsumen</div>
          <div>No. Telp</div>
          <div>Kendaraan / No. Rangka</div>
          <div>Sales / SPV</div>
          <div>Status Follow Up / Umur</div>
        </div>

        <div className="pss-table-body">
          {isLoading ? (
            <div className="pss-empty-state">
              <div className="pss-spinner" />
              <span>Memuat data Sales Survey...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="pss-empty-state">
              <HiOutlineExclamationTriangle size={34} style={{ color: '#cbd5e1' }} />
              <div style={{ fontWeight: 700, color: '#334155', fontSize: '0.92rem' }}>
                Tidak ada data ditemukan
              </div>
              <div style={{ fontSize: '0.8rem', maxWidth: '420px' }}>
                Data penjualan yang sudah berstatus <strong>PKT</strong> pada periode atau filter ini akan otomatis tampil di halaman Sales Survey.
              </div>
            </div>
          ) : (
            items.map((item) => {
              const ageInfo = calculateWarrantyAge(item.pkt_date)
              const fuStatus = item.status_follow_up || 'PERLU FOLLOW UP'
              return (
                <div
                  key={item.id}
                  onClick={() => setDetailData(item)}
                  className="pss-row"
                >
                  <div>
                    <div className="pss-customer-name">{item.nama}</div>
                    <div style={{ marginTop: '0.2rem' }}>
                      <span className={`pss-type-pill ${item.type === 'Commercial Vehicle' ? 'is-cv' : 'is-pc'}`}>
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

                  <div className="pss-phone-text">{item.phone || '-'}</div>

                  <div>
                    <div className="pss-vehicle-name">{item.kendaraan || '-'}</div>
                    <div className="pss-rangka-text">{item.no_rangka}</div>
                  </div>

                  <div>
                    <div className="pss-sales-name">{item.salesman || '-'}</div>
                    <div className="pss-spv-name">SPV: {item.spv || '-'}</div>
                  </div>

                  <div className="pss-status-wrap">
                    <div className="pss-badge-row">
                      <span className={`pss-status-badge ${getFollowUpBadgeClass(fuStatus)}`}>
                        {fuStatus}
                      </span>
                      <span className={`pss-age-text ${getWarrantyAgeClass(ageInfo.days)}`}>
                        • {ageInfo.text}
                      </span>
                    </div>
                    {item.estimasi_nilai_survey && (
                      <span className="pss-nilai-sub">
                        Estimasi Nilai: <strong>{item.estimasi_nilai_survey}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <SalesSurveyDetailModal
        isOpen={Boolean(detailData)}
        data={detailData}
        onClose={() => setDetailData(null)}
        onOpenFollowUp={(row) => setFollowUpData(row)}
        onOpenEdit={(row) => setEditData(row)}
        canEdit={canEdit}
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

      <SalesSurveyFollowUpModal
        isOpen={Boolean(followUpData)}
        data={followUpData}
        onClose={() => setFollowUpData(null)}
        onSave={handleSaveFollowUp}
        isLoading={isSaving}
        userName={user?.name}
      />

      <SalesSurveyEditModal
        isOpen={Boolean(editData)}
        data={editData}
        onClose={() => setEditData(null)}
        onSave={handleSaveEdit}
        isLoading={isSaving}
      />

      {toast.show && (
        <div className={`pss-toast ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          {toast.type === 'error' ? <HiOutlineExclamationTriangle size={18} /> : <HiOutlineCheck size={18} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}

