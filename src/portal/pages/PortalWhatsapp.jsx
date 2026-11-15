import { useState, useEffect, useCallback } from 'react'
import * as XLSX from 'xlsx'
import {
  HiOutlinePhone,
  HiOutlineClock,
  HiOutlineCalendarDays,
  HiOutlineArrowPath,
  HiOutlineCheck,
  HiOutlineShieldExclamation,
  HiOutlineArrowUpTray,
  HiOutlineTrash
} from 'react-icons/hi2'
import { RiWhatsappLine } from 'react-icons/ri'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import './PortalDataBooking.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'

const genderCache = new Map()

function getHariIndonesia(dateStr) {
  if (!dateStr) return 'Tidak diketahui'
  let ds = String(dateStr).trim()
  if (ds.length === 10) ds += 'T00:00:00+07:00'
  else if (!ds.includes('T')) ds = ds.replace(' ', 'T') + '+07:00'

  const map = {
    Sun: 'MINGGU',
    Mon: 'SENIN',
    Tue: 'SELASA',
    Wed: 'RABU',
    Thu: 'KAMIS',
    Fri: "JUM'AT",
    Sat: 'SABTU'
  }
  const dt = new Date(ds)
  if (Number.isNaN(dt.getTime())) return 'Tidak diketahui'
  const day = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Jakarta' })
  return map[day] || 'Tidak diketahui'
}

function formatTanggal(dateStr) {
  if (!dateStr) return '-'
  let ds = String(dateStr).trim()
  if (ds.length === 10) ds += 'T00:00:00+07:00'
  else if (!ds.includes('T')) ds = ds.replace(' ', 'T') + '+07:00'

  const d = new Date(ds)
  if (Number.isNaN(d.getTime())) return String(dateStr)
  const dateJakarta = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
  const dd = String(dateJakarta.getDate()).padStart(2, '0')
  const mm = String(dateJakarta.getMonth() + 1).padStart(2, '0')
  const yyyy = dateJakarta.getFullYear()
  return `${dd}-${mm}-${yyyy}`
}

function getSalam() {
  const nowJakarta = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
  const jam = nowJakarta.getHours()
  if (jam < 11) return 'Selamat Pagi'
  if (jam < 15) return 'Selamat Siang'
  if (jam < 18) return 'Selamat Sore'
  return 'Selamat Malam'
}

function formatPhone(telp) {
  if (!telp) return ''
  let phone = String(telp).replace(/\D/g, '')
  if (phone.startsWith('0')) phone = phone.substring(1)
  if (!phone.startsWith('62')) phone = '62' + phone
  return phone
}

function openWhatsapp(telp, message) {
  const phone = formatPhone(telp)
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
  window.open(url, '_blank')
}

async function guessGender(name) {
  try {
    if (!name) return 'Bapak/Ibu'
    const cacheKey = String(name).trim().toLowerCase()
    if (genderCache.has(cacheKey)) return genderCache.get(cacheKey)

    const res = await fetch(`${API_BASE_URL}/portal/whatsapp/guess-gender`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name })
    })
    if (!res.ok) return 'Bapak/Ibu'
    const json = await res.json()
    const sapaan = json.sapaan || 'Bapak/Ibu'
    genderCache.set(cacheKey, sapaan)
    return sapaan
  } catch {
    return 'Bapak/Ibu'
  }
}

async function buildKonfirmasiMessage(item) {
  const salam = getSalam()
  const tglRaw = item.tanggal_booking || item.tanggal
  const jamRaw = item.jam_booking || item.jam
  const nopolRaw = item.no_polisi || item.nopol
  const jenisRaw = item.jenis_service || item.jenis
  const hari = getHariIndonesia(tglRaw)
  const tgl = formatTanggal(tglRaw)
  const isUpdate = item.status === 'UBAH'
  const sapaan = await guessGender(item.nama)

  let pesan = `${salam} ${sapaan} *${item.nama}*, kami dari Mitsubishi Sun Star Prima Motor Margahayu\n\n`

  if (isUpdate) {
    pesan += `*KONFIRMASI PERUBAHAN JADWAL*\n`
    pesan += `Booking Service Anda telah kami perbarui.\n\n`
  } else {
    pesan += `Berikut adalah Konfirmasi Booking Service Anda.\n\n`
  }

  pesan += `Waktu : *${hari} ${tgl}, ${jamRaw}*\n`
  pesan += `Kendaraan : *${item.kendaraan}, ${nopolRaw}*\n`
  pesan += `Jenis Service : *${jenisRaw}* ${item.keluhan && item.keluhan !== '-' ? item.keluhan : ''}\n\n`
  pesan += `Mohon datang *tepat waktu* sesuai jadwal ya, karena stall & mekanik sudah kami siapkan.\n\n`
  pesan += `*Disclaimer:* Cuci kendaraan hanya body luar & vacuum.\n\n`
  pesan += `Perkenalkan layanan 24/7 kami *SUNNY* Assistant Virtual:\n`
  pesan += `• Booking Service\n`
  pesan += `• Info Service\n`
  pesan += `• Sparepart & Aksesoris\n`
  pesan += `• Promo & Harga Kendaraan\n`
  pesan += `• Simulasi Kredit\n`
  pesan += `• Emergency Service\n\n`
  pesan += `Jika ada kesalahan data, silakan balas pesan ini.`

  return pesan
}

async function buildH1Message(item) {
  const salam = getSalam()
  const tglRaw = item.tanggal_booking || item.tanggal
  const jamRaw = item.jam_booking || item.jam
  const nopolRaw = item.no_polisi || item.nopol
  const hari = getHariIndonesia(tglRaw)
  const tgl = formatTanggal(tglRaw)
  const sapaan = 'Bapak/Ibu'

  let pesan = `*REMINDER BOOKING SERVICE*\n\n`
  pesan += `${salam} ${sapaan} *${item.nama}*\n\n`
  pesan += `Kami mengingatkan bahwa *besok* Anda memiliki jadwal service:\n\n`
  pesan += `Waktu : *${hari} ${tgl}, ${jamRaw}*\n`
  pesan += `Kendaraan : *${item.kendaraan}, ${nopolRaw}*\n\n`
  pesan += `Mohon datang *tepat waktu* sesuai jadwal, karena stall & mekanik sudah kami siapkan.\n\n`
  pesan += `*Disclaimer:* Pencucian hanya body luar & vacuum.\n\n`
  pesan += `Untuk kemudahan layanan, Anda juga dapat menggunakan *SUNNY Assistant 24/7*:\n`
  pesan += `• Booking Service\n`
  pesan += `• Info Service\n`
  pesan += `• Sparepart & Aksesoris\n`
  pesan += `• Promo & Harga Kendaraan\n`
  pesan += `• Simulasi Kredit\n`
  pesan += `• Emergency Service On Road\n\n`
  pesan += `Mohon konfirmasi *kedatangan / reschedule / pembatalan* dengan membalas pesan ini ya.`

  return pesan
}

async function buildH30MenitMessage(item) {
  const salam = getSalam()
  const tglRaw = item.tanggal_booking || item.tanggal
  const jamRaw = item.jam_booking || item.jam
  const nopolRaw = item.no_polisi || item.nopol
  const hari = getHariIndonesia(tglRaw)
  const tgl = formatTanggal(tglRaw)
  const sapaan = 'Bapak/Ibu'

  let pesan = `${salam}, mengingatkan kembali bahwa hari ini *${hari} ${tgl}*, Pukul *${jamRaw}*, ada jadwal booking service untuk kendaraan ${sapaan}\n`
  pesan += `Kendaraan : *${item.kendaraan}, ${nopolRaw}*\n\n`
  pesan += `_Demi kenyamanan ${sapaan} ${item.nama}, Kami ingatkan datang *tepat waktu*, tidak lebih awal maupun terlambat, dikarenakan Stall dan Mekaniknya sudah kami siapkan sesuai Jam Booking._\n\n`
  pesan += `_*Note* : Mohon konfirmasi kedatangan, Reschedule, atau Pembatalan dengan membalas pesan ini_`

  return pesan
}

async function buildPktMessage(item) {
  const salam = getSalam()
  const sapaan = await guessGender(item.nama)
  const rangkaVal = item.no_rangka || item.rangka || '-'
  let pesan = `${salam} ${sapaan} *${item.nama}*,\n\n`
  pesan += `Terima kasih telah melakukan pembelian kendaraan *${item.kendaraan}* dengan nomor rangka *${rangkaVal}*.\n\n`
  pesan += `Saya ingin menanyakan bagaimana pelayanan sales kami:\n`
  pesan += `- Apakah sales kami sudah menjelaskan fitur-fitur kendaraannya?\n`
  pesan += `- Apakah ${sapaan} puas dan merasa terbantu dengan pelayanan sales kami?\n`
  pesan += `- Apakah sales mengikuti proses penyerahan kendaraan?\n`
  pesan += `- Apakah ${sapaan} ada saran atau masukan untuk pelayanan sales kami?\n\n`
  pesan += `Jika ada kendala atau ingin booking service bisa hubungi kami dengan membalas pesan ini, atau melalui SUNNY dengan layanan 24 jam.`
  return pesan
}

async function buildStnkMessage(item) {
  const salam = getSalam()
  const sapaan = 'Bapak/Ibu'
  const stnkIso = item.pajak_stnk || item.one_year
  const nopolVal = item.no_polisi || item.nopol
  const dateObj = new Date(stnkIso)
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ]
  const formatTgl = !Number.isNaN(dateObj.getTime())
    ? `${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`
    : stnkIso

  let pesan = `${salam} ${sapaan} *${item.nama}*,\n\n`
  pesan += `Kami dari Mitsubishi Sun Star Prima Motor Margahayu ingin mengingatkan Anda untuk membayar pajak STNK tahunan mobil *${item.kendaraan}* No. Polisi *${nopolVal}*, yang jatuh tempo pada *${formatTgl}*.\n\n`
  pesan += `Pesan ini kami kirim sebagai pengingat rutin. Kami sangat menghargai perhatian ${sapaan} agar tidak melewatkan pembayaran ini untuk menjaga legalitas kendaraan dan menghindari denda.\n\n`
  pesan += `_*Jika ${sapaan} sudah membayar, silakan abaikan pesan ini.*_\n\n`
  pesan += `Silakan hubungi kami jika ada pertanyaan atau butuh bantuan. Terima kasih atas kerjasamanya.\n\n`
  pesan += `Hormat kami,\nMitsubishi Sun Star Prima Motor Margahayu.`

  return pesan
}

async function buildBpkbMessage(item) {
  const salam = getSalam()
  const sapaan = 'Bapak/Ibu'
  const rangkaVal = item.no_rangka || item.rangka || '-'

  let pesan = `${salam}, Kami dari Mitsubishi Sun Star Prima Motor Margahayu ingin dengan hormat mengingatkan ${sapaan} *${item.nama}* bahwa BPKB untuk kendaraan *${item.kendaraan || 'Mitsubishi'}* dengan nomor rangka *${rangkaVal}* sudah dapat diambil. Kami sangat berharap ${sapaan} berkenan untuk mengambilnya di kantor kami pada waktu yang memungkinkan. Mohon maaf apabila pemberitahuan ini mengganggu kesibukan ${sapaan}, namun hal ini merupakan upaya kami untuk memberikan pelayanan terbaik kepada pelanggan kami.\n\n`

  pesan += `*SYARAT SYARAT PENGAMBILAN BPKB*\n`
  pesan += `_Waktu pengambilan Senin - Jumat, 09:00 s/d 15:00_\n\n`

  pesan += `PERORANGAN / PERUSAHAAN / CV / YAYASAN\n\n`
  pesan += `A. Diambil sendiri oleh pemilik\n1. Membawa KTP asli/SIM asli\n\n`

  pesan += `B. Diambil oleh kuasa dari pemilik\n1. Membawa KTP asli Pemilik BPKB ( pemberi kuasa)\n2. Membawa KTP asli Penerima Kuasa\n3. Membawa surat kuasa bermaterai yang telah ditandatangani oleh Pemilik BPKB dan penerima kuasanya\n\n`

  pesan += `C. Jika pemilik BPKB meninggal dunia\n1. Membawa surat kematian pemilik BPKB\n2. Membawa kartu keluarga pemilik BPKB\n3. Membawa surat kuasa dari seluruh ahli waris dan KTP asli ahli waris pemberi kuasa\n4. Membawa surat keterangan ahli waris\n5. Membawa KTP asli penerima kuasa\n\n`

  pesan += `D. Oleh Perusahaan/CV/Yayasan\n1. Membawa surat kuasa bermaterai dari Perusahaan ( diatas kop surat ) + Stempel Perusahaan/CV/Yayasan dan ditandatangani oleh pejabat berwenang\n2. Membawa copy KTP pemberi kuasa dan penerima kuasa\n3. Membawa Stempel Perusahaan/CV/Yayasan\n\n`

  pesan += `Terima kasih atas kerjasama dan kepercayaan Anda sebagai pelanggan kami.\n\n`
  pesan += `Hormat kami,\nMitsubishi Sun Star Prima Motor Margahayu`

  return pesan
}

function getBadgeClass(status) {
  const s = String(status || 'REQUEST').toUpperCase()
  if (s === 'REQUEST') return 'dbk-status-badge dbk-status-request'
  if (s === 'UBAH') return 'dbk-status-badge dbk-status-ubah'
  if (s === 'BOOKING') return 'dbk-status-badge dbk-status-booking'
  if (s === 'PKT' || s === 'PERLU FOLLOW UP' || s === 'READY') return 'dbk-status-badge dbk-status-datang'
  return 'dbk-status-badge dbk-status-request'
}

function isJamPassed(jamStr) {
  if (!jamStr) return true
  const nowStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })
  const nowJakarta = new Date(nowStr)
  const [h, m] = String(jamStr).split(':').map(Number)
  const jamDate = new Date(nowStr)
  jamDate.setHours(h || 0, m || 0, 0, 0)
  return nowJakarta > jamDate
}

function isTooEarlyForH30(jamStr) {
  if (!jamStr) return false
  const nowStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })
  const nowJakarta = new Date(nowStr)
  const [h, m] = String(jamStr).split(':').map(Number)
  const jamDate = new Date(nowStr)
  jamDate.setHours(h || 0, m || 0, 0, 0)
  const oneHourBefore = new Date(jamDate.getTime() - 60 * 60 * 1000)
  return nowJakarta < oneHourBefore
}

export default function PortalWhatsapp() {
  const { user } = usePortalAuth()
  const currentUserName = user?.name || user?.username || 'STAFF'

  const [activeTab, setActiveTab] = useState('Konfirmasi')
  const [konfirmasiData, setKonfirmasiData] = useState([])
  const [h1Data, setH1Data] = useState([])
  const [h30Data, setH30Data] = useState([])
  const [pktData, setPktData] = useState([])
  const [pajakStnkData, setPajakStnkData] = useState([])
  const [bpkbReadyData, setBpkbReadyData] = useState([])

  const [blastData, setBlastData] = useState(() => {
    try {
      const stored = localStorage.getItem('blastManualData')
      return stored ? JSON.parse(stored).data || [] : []
    } catch {
      return []
    }
  })
  const [blastHeaders, setBlastHeaders] = useState(() => {
    try {
      const stored = localStorage.getItem('blastManualData')
      return stored ? JSON.parse(stored).headers || [] : []
    } catch {
      return []
    }
  })
  const [blastTemplate, setBlastTemplate] = useState(() => {
    return localStorage.getItem('blastManualTemplate') || ''
  })

  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [updatingIds, setUpdatingIds] = useState(new Set())
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' })
  const [confirmModal, setConfirmModal] = useState({ show: false, item: null, message: '' })

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type })
    setTimeout(() => {
      setToast((prev) => (prev.message === message ? { show: false, message: '', type: 'success' } : prev))
    }, 3000)
  }, [])

  const fetchAllData = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/portal/whatsapp?tab=all`, {
        headers: { Accept: 'application/json' }
      })
      const json = await res.json()
      if (json.success && json.data) {
        setKonfirmasiData(json.data.konfirmasi || [])
        setH1Data(json.data.h1 || [])
        setH30Data(json.data.h30 || [])
        setPktData(json.data.pkt || [])
        setPajakStnkData(json.data.pajak_stnk || [])
        setBpkbReadyData(json.data.bpkb_ready || [])
      }
      window.dispatchEvent(new Event('wa-followup-updated'))
    } catch {
      showToast('Gagal memuat data follow-up WhatsApp', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  const handleKonfirmasi = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildKonfirmasiMessage(item)
      openWhatsapp(item.phone || item.telp, msg)

      const res = await fetch(`${API_BASE_URL}/portal/whatsapp/action`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          id: item.id,
          status: 'BOOKING',
          user: currentUserName,
          action: 'Whatsapp Konfirmasi'
        })
      })
      const data = await res.json()
      if (data.status || data.success) {
        showToast(`Status ${item.nama} diubah ke BOOKING`)
        fetchAllData()
      }
    } catch {
      showToast('Gagal mengonfirmasi booking', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const executeSendH1 = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildH1Message(item)
      openWhatsapp(item.phone || item.telp, msg)
      showToast(`WA H-1 dikirim ke ${item.nama}`)
      setConfirmModal({ show: false, item: null, message: '' })
    } catch {
      showToast('Gagal memproses pesan WA', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handleH1 = async (item) => {
    const nowJakarta = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
    const hours = nowJakarta.getHours()

    if (hours < 15) {
      const timeOfDay = hours < 11 ? 'pagi' : 'siang'
      setConfirmModal({
        show: true,
        item,
        message: `Masih ${timeOfDay} dan belum jam 3 sore. Apakah Anda yakin ingin mengirim WA reminder sekarang?`
      })
      return
    }

    await executeSendH1(item)
  }

  const handleH30 = async (item) => {
    const jamVal = item.jam_booking || item.jam
    if (isJamPassed(jamVal)) {
      showToast(`Jam booking ${jamVal} sudah lewat, tidak bisa kirim WA`, 'error')
      return
    }
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildH30MenitMessage(item)
      openWhatsapp(item.phone || item.telp, msg)
      showToast(`WA Reminder dikirim ke ${item.nama}`)
    } catch {
      showToast('Gagal memproses pesan WA', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handleReschedule = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const salam = getSalam()
      const sapaan = 'Bapak/Ibu'
      let pesan = `${salam} ${sapaan} *${item.nama}*,\n\n`
      pesan += `Kami dari Mitsubishi Sun Star Prima Motor Margahayu ingin mengkonfirmasi ketidakhadiran ${sapaan} untuk Booking Service hari ini.\n\n`
      pesan += `Apakah ada rencana *Reschedule* atau bagaimana kelanjutannya?\n`
      pesan += `Jika ingin melakukan booking kembali, ${sapaan} bisa membalas pesan ini.\n\n`
      pesan += `Terima kasih!`

      openWhatsapp(item.phone || item.telp, pesan)
      showToast(`WA Reschedule dikirim ke ${item.nama}`)
    } catch {
      showToast('Gagal memproses pesan WA', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handlePkt = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildPktMessage(item)
      openWhatsapp(item.phone || item.telp, msg)
      showToast(`WA PKT dikirim ke ${item.nama}`)
    } catch {
      showToast('Gagal memproses pesan WA', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handlePajakStnk = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildStnkMessage(item)
      openWhatsapp(item.phone || item.telp, msg)

      const res = await fetch(`${API_BASE_URL}/portal/whatsapp/action`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action: 'WA STNK',
          user: currentUserName
        })
      })
      const data = await res.json()
      if (data.status || data.success) {
        showToast(`Masa berlaku STNK ${item.nama} diperbarui (+1 Tahun).`)
        fetchAllData()
      } else {
        showToast(data.message || 'Gagal memperbarui STNK', 'error')
      }
    } catch {
      showToast('Gagal memproses WA STNK', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handleBpkbReady = async (item) => {
    setUpdatingIds((prev) => new Set(prev).add(item.id))
    try {
      const msg = await buildBpkbMessage(item)
      openWhatsapp(item.phone || item.telp, msg)

      const res = await fetch(`${API_BASE_URL}/portal/whatsapp/action`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          id: item.id,
          action: 'WA BPKB',
          user: currentUserName
        })
      })
      const data = await res.json()
      if (data.status || data.success) {
        showToast(`Status BPKB ${item.nama} diperbarui.`)
        fetchAllData()
      } else {
        showToast(data.message || 'Gagal memperbarui BPKB', 'error')
      }
    } catch {
      showToast('Gagal memproses WA BPKB', 'error')
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const handleFileUploadBpkb = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result
        const wb = XLSX.read(bstr, { type: 'binary' })
        const wsname = wb.SheetNames[0]
        const ws = wb.Sheets[wsname]
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 })

        const rangkas = []
        for (let i = 0; i < data.length; i++) {
          if (data[i] && data[i][0]) {
            const val = String(data[i][0]).trim()
            if (val && !/^(no\.?\s*rangka|rangka|vin)$/i.test(val)) {
              rangkas.push(val)
            }
          }
        }

        if (rangkas.length > 0) {
          const res = await fetch(`${API_BASE_URL}/portal/whatsapp/upload-bpkb`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ data: rangkas, user: currentUserName })
          })
          const resData = await res.json()
          if (resData.status || resData.success) {
            showToast(resData.message || 'BPKB Ready berhasil diupload', 'success')
            fetchAllData()
          } else {
            showToast(resData.message || 'Gagal upload BPKB', 'error')
          }
        } else {
          showToast('File excel kosong atau tidak memiliki format yang benar', 'error')
        }
      } catch {
        showToast('Gagal membaca file Excel', 'error')
      } finally {
        setIsUploading(false)
        e.target.value = ''
      }
    }
    reader.readAsBinaryString(file)
  }

  const handleBlastFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result
        const wb = XLSX.read(bstr, { type: 'binary' })
        const wsname = wb.SheetNames[0]
        const ws = wb.Sheets[wsname]
        const data = XLSX.utils.sheet_to_json(ws)

        if (data && data.length > 0) {
          const headers = Object.keys(data[0])
          const firstHeader = headers[0]

          if (!firstHeader || firstHeader.toLowerCase() !== 'wa') {
            showToast('Gagal: Kolom pertama (A1) harus berjudul "wa"', 'error')
            return
          }

          setBlastData(data)
          setBlastHeaders(headers)
          localStorage.setItem('blastManualData', JSON.stringify({ data, headers }))
          showToast('Data excel berhasil dimuat', 'success')
        } else {
          showToast('Data excel kosong atau format tidak valid', 'error')
        }
      } catch {
        showToast('Gagal memproses file Excel', 'error')
      } finally {
        setIsUploading(false)
        e.target.value = ''
      }
    }
    reader.readAsBinaryString(file)
  }

  const handleClearBlastData = () => {
    setBlastData([])
    setBlastHeaders([])
    localStorage.removeItem('blastManualData')
    showToast('Data blast manual dihapus')
  }

  const handleTemplateChange = (e) => {
    const val = e.target.value
    setBlastTemplate(val)
    localStorage.setItem('blastManualTemplate', val)
  }

  const handleSendBlast = (item) => {
    let msg = blastTemplate
    blastHeaders.forEach((header) => {
      const safeHeader = header.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
      const regex = new RegExp(`{{${safeHeader}}}`, 'g')
      msg = msg.replace(regex, item[header] != null ? String(item[header]) : '')
    })

    const phoneKey = blastHeaders[0]
    const telp = item[phoneKey]
    if (!telp) {
      showToast('Peringatan: Kolom "wa" kosong pada baris ini', 'error')
      return
    }

    openWhatsapp(String(telp), msg)
  }

  const tabs = [
    { key: 'Konfirmasi', label: 'Konfirmasi', count: konfirmasiData.length },
    { key: 'H-1', label: 'H-1', count: h1Data.length },
    { key: 'H-30 Menit', label: 'H-30 Menit', count: h30Data.length },
    { key: 'H+2 PKT', label: 'H+2 PKT', count: pktData.length },
    { key: 'Pajak STNK', label: 'Pajak STNK', count: pajakStnkData.length },
    { key: 'BPKB Ready', label: 'BPKB Ready', count: bpkbReadyData.length },
    { key: 'Blast Manual', label: 'Blast Manual', count: blastData.length }
  ]

  const currentData =
    activeTab === 'Konfirmasi'
      ? konfirmasiData
      : activeTab === 'H-1'
        ? h1Data
        : activeTab === 'H-30 Menit'
          ? h30Data
          : activeTab === 'H+2 PKT'
            ? pktData
            : activeTab === 'Pajak STNK'
              ? pajakStnkData
              : activeTab === 'BPKB Ready'
                ? bpkbReadyData
                : activeTab === 'Blast Manual'
                  ? blastData
                  : []

  const displayData = [...currentData]
  if (activeTab === 'H-30 Menit') {
    displayData.sort((a, b) => {
      const jamA = a.jam_booking || a.jam
      const jamB = b.jam_booking || b.jam
      const aCannotSend = isJamPassed(jamA) || isTooEarlyForH30(jamA)
      const bCannotSend = isJamPassed(jamB) || isTooEarlyForH30(jamB)
      if (aCannotSend && !bCannotSend) return 1
      if (!aCannotSend && bCannotSend) return -1
      return 0
    })
  }

  const handleSend = (item) => {
    if (activeTab === 'Konfirmasi') handleKonfirmasi(item)
    else if (activeTab === 'H-1') handleH1(item)
    else if (activeTab === 'H-30 Menit') handleH30(item)
    else if (activeTab === 'H+2 PKT') handlePkt(item)
    else if (activeTab === 'Pajak STNK') handlePajakStnk(item)
    else if (activeTab === 'BPKB Ready') handleBpkbReady(item)
    else if (activeTab === 'Blast Manual') handleSendBlast(item)
  }

  return (
    <div className="dbk-page">
      <div className="dbk-header">
        <div className="dbk-header-left">
          <div
            className="dbk-header-icon"
            style={{
              backgroundColor: 'rgba(37, 211, 102, 0.1)',
              borderColor: 'rgba(37, 211, 102, 0.25)',
              color: '#16a34a'
            }}
          >
            <RiWhatsappLine size={24} />
          </div>
          <div className="dbk-header-text">
            <h1 className="dbk-title">Panel Whatsapp</h1>
            <p className="dbk-subtitle">
              Follow-up WhatsApp untuk konfirmasi booking service, H-1, H-30 menit, survey PKT, pajak STNK, dan BPKB.
            </p>
          </div>
        </div>

        <div className="dbk-header-actions">
          {activeTab === 'BPKB Ready' && bpkbReadyData.length > 0 && (
            <label className="dbk-btn dbk-btn-white" style={{ cursor: 'pointer' }}>
              <HiOutlineArrowUpTray size={15} />
              <span>Upload Excel BPKB</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileUploadBpkb}
                disabled={isUploading}
                style={{ display: 'none' }}
              />
            </label>
          )}
          <button
            type="button"
            onClick={fetchAllData}
            disabled={isLoading}
            className="dbk-btn dbk-btn-white"
          >
            <HiOutlineArrowPath size={16} />
            <span>{isLoading ? 'Memuat...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      <div className="dbk-table-box">
        <div className="pwa-tabs-bar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`pwa-tab-btn ${isActive ? 'is-active' : ''}`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`pwa-tab-badge ${isActive ? 'is-active' : ''}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {activeTab !== 'Blast Manual' && (
          <div className="pwa-grid-head">
            <div>
              {activeTab === 'H+2 PKT'
                ? 'FU'
                : activeTab === 'Pajak STNK'
                  ? 'Sisa'
                  : activeTab === 'BPKB Ready'
                    ? 'Info'
                    : 'Jam'}
            </div>
            <div>
              {activeTab === 'H+2 PKT'
                ? 'Warranty'
                : activeTab === 'Pajak STNK'
                  ? 'Jatuh Tempo'
                  : 'Tanggal'}
            </div>
            <div>Nama</div>
            <div>Kendaraan</div>
            <div>
              {activeTab === 'H+2 PKT'
                ? 'Sales'
                : activeTab === 'Pajak STNK'
                  ? 'TNKB (5 Thn)'
                  : activeTab === 'BPKB Ready'
                    ? 'Sales / SPV'
                    : 'Service'}
            </div>
            <div>Status</div>
            <div style={{ textAlign: 'right' }}>Aksi</div>
          </div>
        )}

        <div className="dbk-grid-body">
          {isLoading ? (
            <div style={{ padding: '64px 20px', textAlign: 'center', color: '#6b7280' }}>
              Memuat antrean WhatsApp...
            </div>
          ) : (activeTab === 'BPKB Ready' || activeTab === 'Blast Manual') && displayData.length === 0 ? (
            <div style={{ padding: '44px 24px', maxWidth: 580, margin: '0 auto' }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, textAlign: 'center', marginBottom: 18 }}>
                Upload Data {activeTab} (Excel)
              </h2>
              <label className="pwa-upload-dropzone">
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={activeTab === 'Blast Manual' ? handleBlastFileUpload : handleFileUploadBpkb}
                  disabled={isUploading}
                  style={{ display: 'none' }}
                />
                <HiOutlineArrowUpTray size={40} style={{ color: '#e60012', marginBottom: 10 }} />
                <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>
                  {isUploading ? 'Memproses File...' : 'Klik atau tarik file Excel ke sini untuk upload'}
                </div>
                {activeTab === 'BPKB Ready' ? (
                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6, textAlign: 'center' }}>
                    Format file <b>.xlsx / .xls</b> dan Nomor Rangka berada pada kolom pertama (Kolom A).
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6, textAlign: 'center' }}>
                    Format file <b>.xlsx / .xls</b>. Baris pertama (Row 1) dijadikan variabel{' '}
                    <code>{'{{Kolom}}'}</code>.<br />
                    <b style={{ color: '#e60012' }}>Penting: Kolom pertama (A1) WAJIB berjudul &quot;wa&quot;.</b>
                  </div>
                )}
              </label>
            </div>
          ) : displayData.length === 0 ? (
            <div style={{ padding: '72px 20px', textAlign: 'center' }}>
              <HiOutlineCalendarDays size={36} style={{ color: '#d1d5db', marginBottom: 10 }} />
              <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>
                {activeTab === 'Konfirmasi' && 'Tidak ada booking dengan status REQUEST / UBAH.'}
                {activeTab === 'H-1' && 'Tidak ada booking BOOKING untuk besok.'}
                {activeTab === 'H-30 Menit' && 'Tidak ada booking BOOKING untuk hari ini.'}
                {activeTab === 'H+2 PKT' && 'Tidak ada data survey PKT dengan umur WA kurang dari 3 hari.'}
                {activeTab === 'Pajak STNK' && 'Tidak ada konsumen yang perlu diingatkan pajak STNK dalam 30 hari ke depan.'}
              </p>
            </div>
          ) : activeTab === 'Blast Manual' ? (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div style={{ padding: 16, backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                <label className="dbk-field-label" style={{ display: 'block', marginBottom: 6 }}>
                  Template Pesan WhatsApp
                </label>
                <textarea
                  rows={4}
                  className="dbk-textarea"
                  placeholder="Gunakan kurawal ganda untuk data dinamis. Contoh: Halo {{Nama}}, promo servis untuk {{Kendaraan}} Anda..."
                  value={blastTemplate}
                  onChange={handleTemplateChange}
                />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#6b7280' }}>Kolom Tersedia:</span>
                    {blastHeaders.map((h) => (
                      <span
                        key={h}
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e5e7eb',
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: '#374151'
                        }}
                      >
                        {`{{${h}}}`}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearBlastData}
                    className="dbk-btn dbk-btn-gray"
                    style={{ color: '#dc2626', height: 32, fontSize: 12 }}
                  >
                    <HiOutlineTrash size={14} />
                    <span>Hapus Data Excel</span>
                  </button>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="kbk-table">
                  <thead>
                    <tr>
                      {blastHeaders.map((header, idx) => (
                        <th key={idx}>{header}</th>
                      ))}
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayData.map((item, rowIdx) => (
                      <tr key={rowIdx}>
                        {blastHeaders.map((header, colIdx) => (
                          <td key={colIdx}>{item[header]}</td>
                        ))}
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => handleSendBlast(item)}
                            className="dbk-btn dbk-btn-green"
                            style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
                          >
                            <RiWhatsappLine size={14} />
                            <span>Kirim</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            displayData.map((item) => {
              const jamVal = item.jam_booking || item.jam
              const tglVal = item.tanggal_booking || item.tanggal
              const nopolVal = item.no_polisi || item.nopol
              const rangkaVal = item.no_rangka || item.rangka
              const phoneVal = item.phone || item.telp
              const jenisVal = item.jenis_service || item.jenis
              const stnkVal = item.pajak_stnk || item.one_year
              const tnkbVal = item.pajak_tnkb || item.five_year
              const waDateVal = item.wa_date || item.pkt_date

              const passed = activeTab === 'H-30 Menit' && isJamPassed(jamVal)
              const tooEarly = activeTab === 'H-30 Menit' && isTooEarlyForH30(jamVal)
              const isUpdating = updatingIds.has(item.id)
              const nowJakartaRender = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
              const isEarlyH1 = activeTab === 'H-1' && nowJakartaRender.getHours() < 15
              const isPast15 = nowJakartaRender.getHours() >= 15
              const isPktTab = activeTab === 'H+2 PKT'
              const isStnkTab = activeTab === 'Pajak STNK'
              const isBpkbTab = activeTab === 'BPKB Ready'

              let diffDays = item.diff_days ?? 0
              if (isPktTab && waDateVal && item.diff_days === undefined) {
                const nowJakarta = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))
                nowJakarta.setHours(0, 0, 0, 0)
                const wa = new Date(waDateVal + 'T00:00:00+07:00')
                wa.setHours(0, 0, 0, 0)
                if (!Number.isNaN(wa.getTime())) {
                  diffDays = Math.floor((nowJakarta - wa) / (1000 * 60 * 60 * 24))
                }
              }

              const stnkDays = item.stnk_days ?? 0
              const tnkbDays = item.tnkb_days ?? 0

              return (
                <div
                  key={`${activeTab}-${item.id}`}
                  className={`pwa-grid-row ${passed ? 'is-passed' : ''}`}
                >
                  <div>
                    {!isPktTab && !isStnkTab && !isBpkbTab ? (
                      <span className="dbk-jam-pill">{jamVal}</span>
                    ) : isPktTab ? (
                      <span className="dbk-status-badge dbk-status-request">H+2</span>
                    ) : isStnkTab ? (
                      <span className="dbk-status-badge dbk-status-ubah">{stnkDays} hari</span>
                    ) : (
                      <span className="dbk-status-badge dbk-status-booking">BPKB</span>
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#111111' }}>
                      {isPktTab
                        ? formatTanggal(waDateVal)
                        : isStnkTab
                          ? formatTanggal(stnkVal)
                          : formatTanggal(waDateVal || tglVal)}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#9ca3af', marginTop: 1 }}>
                      {isPktTab
                        ? getHariIndonesia(waDateVal)
                        : isStnkTab
                          ? ''
                          : getHariIndonesia(waDateVal || tglVal)}
                    </div>
                  </div>

                  <div>
                    <div className="dbk-nama-text">{item.nama}</div>
                    <div style={{ fontSize: 12, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <HiOutlinePhone size={12} />
                      <span>{phoneVal || '-'}</span>
                    </div>
                  </div>

                  <div>
                    <div className="dbk-kendaraan-text">{item.kendaraan || 'Tidak Diketahui'}</div>
                    <div style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#6b7280', marginTop: 2 }}>
                      {isPktTab || isBpkbTab ? rangkaVal : nopolVal}
                    </div>
                  </div>

                  <div>
                    {isPktTab ? (
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1f2937' }}>{item.sales || item.salesman || '-'}</div>
                    ) : isStnkTab ? (
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1f2937' }}>
                          {tnkbVal ? formatTanggal(tnkbVal) : '-'}
                        </div>
                        {tnkbVal && (
                          <div style={{ fontSize: 10.5, color: '#6b7280' }}>{tnkbDays} hari</div>
                        )}
                      </div>
                    ) : isBpkbTab ? (
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1f2937' }}>{item.sales || item.salesman || '-'}</div>
                        <div style={{ fontSize: 10.5, color: '#6b7280' }}>{item.spv || '-'}</div>
                      </div>
                    ) : (
                      <div>
                        <span className="dbk-service-pill">{jenisVal}</span>
                        {item.keluhan && item.keluhan !== '-' && (
                          <div style={{ fontSize: 11.5, color: '#6b7280', fontStyle: 'italic', marginTop: 4 }}>
                            &quot;{item.keluhan}&quot;
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className={getBadgeClass(isStnkTab ? 'STNK' : isBpkbTab ? item.bpkb : item.status)}>
                      {isStnkTab ? 'STNK' : isBpkbTab ? item.bpkb : item.status || 'REQUEST'}
                    </span>
                    {isPktTab && (
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#2563eb', marginTop: 3 }}>
                        Umur: {diffDays} Hari
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    {passed && (!isPast15 || activeTab !== 'H-30 Menit') ? (
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#f87171' }}>Jam Lewat</span>
                    ) : passed && isPast15 && activeTab === 'H-30 Menit' ? (
                      <button
                        type="button"
                        onClick={() => handleReschedule(item)}
                        disabled={isUpdating}
                        className="dbk-btn"
                        style={{
                          backgroundColor: '#f97316',
                          color: '#ffffff',
                          height: 34,
                          padding: '0 12px',
                          fontSize: 12
                        }}
                      >
                        <RiWhatsappLine size={15} />
                        <span>Reschedule</span>
                      </button>
                    ) : tooEarly ? (
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#9ca3af' }}>Belum Waktunya</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSend(item)}
                        disabled={isUpdating}
                        className={`dbk-btn ${isEarlyH1 ? 'dbk-btn-dark-gray' : 'dbk-btn-green'}`}
                        style={{ height: 34, padding: '0 12px', fontSize: 12 }}
                      >
                        <RiWhatsappLine size={15} />
                        <span>{activeTab === 'Konfirmasi' ? 'Konfirmasi' : 'Kirim WA'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {confirmModal.show && (
        <div
          className="dbk-modal-backdrop"
          onClick={() => setConfirmModal({ show: false, item: null, message: '' })}
        >
          <div
            className="dbk-modal-box is-sm"
            style={{ padding: 24, textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                backgroundColor: '#ffedd5',
                color: '#ea580c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px'
              }}
            >
              <HiOutlineClock size={26} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>Konfirmasi Pengiriman</h3>
            <p style={{ fontSize: 13.5, color: '#6b7280', margin: '0 0 20px' }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setConfirmModal({ show: false, item: null, message: '' })}
                className="dbk-btn dbk-btn-gray"
                style={{ flex: 1 }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => executeSendH1(confirmModal.item)}
                className="dbk-btn dbk-btn-green"
                style={{ flex: 1 }}
              >
                <RiWhatsappLine size={15} />
                <span>Tetap Kirim</span>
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

