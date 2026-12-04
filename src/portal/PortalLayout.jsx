import { useState, useEffect, useCallback } from 'react'
import { Outlet, NavLink, Link, useNavigate, useLocation, Navigate } from 'react-router-dom'
import { usePortalAuth } from './context/PortalAuthContext.jsx'
import {
  HiOutlineSquares2X2,
  HiOutlineUsers,
  HiOutlineChatBubbleLeftRight,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineArrowRightOnRectangle,
  HiOutlineBars3,
  HiOutlineXMark,
  HiOutlineShieldCheck,
  HiOutlineClipboardDocumentList,
  HiOutlineChevronDown,
  HiOutlineUserGroup,
  HiOutlineBookOpen,
  HiOutlineNewspaper,
  HiOutlineClock,
  HiOutlineWrenchScrewdriver,
  HiOutlineCog6Tooth
} from 'react-icons/hi2'
import { RiCarLine, RiWhatsappLine } from 'react-icons/ri'
import './PortalLayout.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api'
const VISIBILITY_COOLDOWN_MS = 30000

export default function PortalLayout() {
  const { isAuthenticated, user, logout } = usePortalAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [dbStatus, setDbStatus] = useState('checking') // 'connected' | 'disconnected' | 'checking'

  // Real-time clock in topbar (Format: "HH:mm:ss Hari, DD Bulan YYYY")
  const [currentTime, setCurrentTime] = useState(() => {
    const pad = (n) => String(n).padStart(2, '0')
    const now = new Date()
    const daysId = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
    const monthsId = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ]
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${daysId[now.getDay()]}, ${now.getDate()} ${monthsId[now.getMonth()]} ${now.getFullYear()}`
  })

  useEffect(() => {
    const pad = (n) => String(n).padStart(2, '0')
    const daysId = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
    const monthsId = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ]

    const updateClock = () => {
      const now = new Date()
      setCurrentTime(
        `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${daysId[now.getDay()]}, ${now.getDate()} ${monthsId[now.getMonth()]} ${now.getFullYear()}`
      )
    }

    const clockInterval = setInterval(updateClock, 1000)
    return () => clearInterval(clockInterval)
  }, [])

  // Real-time count of new leads (by total and per-type)
  const [newLeadCounts, setNewLeadCounts] = useState({
    all: 0,
    booking: 0,
    test_drive: 0,
    prospect: 0,
    emergency: 0,
    sparepart: 0,
    complaint: 0
  })

  const fetchLeadCounts = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/ai/leads/counts`, {
        headers: { 'Accept': 'application/json' }
      })
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.new_counts) {
          setNewLeadCounts(json.new_counts)
        }
      }
    } catch {
      // Silently catch network error
    }
  }, [])

  useEffect(() => {
    let lastFetchedAt = Date.now()
    fetchLeadCounts()
    const timer = setInterval(() => {
      if (!document.hidden) {
        lastFetchedAt = Date.now()
        fetchLeadCounts()
      }
    }, 120000)

    const handleLeadsUpdated = () => {
      lastFetchedAt = Date.now()
      fetchLeadCounts()
    }
    const handleVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastFetchedAt >= VISIBILITY_COOLDOWN_MS) {
        lastFetchedAt = Date.now()
        fetchLeadCounts()
      }
    }
    window.addEventListener('leads_updated', handleLeadsUpdated)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(timer)
      window.removeEventListener('leads_updated', handleLeadsUpdated)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [fetchLeadCounts])

  const [waFollowupCount, setWaFollowupCount] = useState(0)

  const fetchWaCounts = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/portal/whatsapp/counts`, {
        headers: { Accept: 'application/json' }
      })
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.counts) {
          setWaFollowupCount(Number(json.counts.total || 0))
        }
      }
    } catch {
      // Silently catch network error
    }
  }, [])

  useEffect(() => {
    let lastFetchedAt = Date.now()
    fetchWaCounts()
    const timer = setInterval(() => {
      if (!document.hidden) {
        lastFetchedAt = Date.now()
        fetchWaCounts()
      }
    }, 120000)

    const handleWaUpdated = () => {
      lastFetchedAt = Date.now()
      fetchWaCounts()
    }
    const handleVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastFetchedAt >= VISIBILITY_COOLDOWN_MS) {
        lastFetchedAt = Date.now()
        fetchWaCounts()
      }
    }
    window.addEventListener('wa-followup-updated', handleWaUpdated)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(timer)
      window.removeEventListener('wa-followup-updated', handleWaUpdated)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [fetchWaCounts])

  // Health check database connection
  useEffect(() => {
    let isMounted = true

    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/health`, {
          cache: 'no-store'
        })
        if (!isMounted) return

        if (res.ok) {
          const json = await res.json()
          const isConnected =
            json.status === 'ok' ||
            json.database === 'connected' ||
            (json.database && json.database.connected === true)

          setDbStatus(isConnected ? 'connected' : 'disconnected')
        } else {
          setDbStatus('disconnected')
        }
      } catch (err) {
        if (isMounted) setDbStatus('disconnected')
      }
    }

    let lastCheckedAt = Date.now()
    checkHealth()
    const interval = setInterval(() => {
      if (!document.hidden) {
        lastCheckedAt = Date.now()
        checkHealth()
      }
    }, 300000)

    const handleVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastCheckedAt >= VISIBILITY_COOLDOWN_MS) {
        lastCheckedAt = Date.now()
        checkHealth()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isMounted = false
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  const isLeadsActive = location.pathname.startsWith('/portal/leads')
  const [isLeadsSubmenuOpen, setIsLeadsSubmenuOpen] = useState(false)
  const currentSearchType = new URLSearchParams(location.search).get('type')

  const isEmployeeActive = location.pathname.startsWith('/portal/employees')
  const [isEmployeeSubmenuOpen, setIsEmployeeSubmenuOpen] = useState(false)

  const isKnowledgeActive = location.pathname.startsWith('/portal/knowledge')
  const [isKnowledgeSubmenuOpen, setIsKnowledgeSubmenuOpen] = useState(false)

  const isSalesActive = location.pathname.startsWith('/portal/sales') || location.pathname === '/portal/sales-rate'
  const [isSalesSubmenuOpen, setIsSalesSubmenuOpen] = useState(false)

  const isBookingActive = location.pathname.startsWith('/portal/booking')
  const [isBookingSubmenuOpen, setIsBookingSubmenuOpen] = useState(false)

  const isToolsActive = location.pathname.startsWith('/portal/tools')
  const [isToolsSubmenuOpen, setIsToolsSubmenuOpen] = useState(false)

  // Auto-close leads submenu when navigating away from portal leads
  useEffect(() => {
    if (location.pathname.startsWith('/portal/leads')) {
      setIsLeadsSubmenuOpen(true)
    } else {
      setIsLeadsSubmenuOpen(false)
    }
  }, [location.pathname])

  // Auto-close employee submenu when navigating away from portal employees
  useEffect(() => {
    if (location.pathname.startsWith('/portal/employees')) {
      setIsEmployeeSubmenuOpen(true)
    } else {
      setIsEmployeeSubmenuOpen(false)
    }
  }, [location.pathname])

  // Auto-close knowledge submenu when navigating away from portal knowledge
  useEffect(() => {
    if (location.pathname.startsWith('/portal/knowledge')) {
      setIsKnowledgeSubmenuOpen(true)
    } else {
      setIsKnowledgeSubmenuOpen(false)
    }
  }, [location.pathname])

  // Auto-close sales submenu when navigating away from portal sales
  useEffect(() => {
    if (location.pathname.startsWith('/portal/sales') || location.pathname === '/portal/sales-rate') {
      setIsSalesSubmenuOpen(true)
    } else {
      setIsSalesSubmenuOpen(false)
    }
  }, [location.pathname])

  useEffect(() => {
    if (location.pathname.startsWith('/portal/booking')) {
      setIsBookingSubmenuOpen(true)
    } else {
      setIsBookingSubmenuOpen(false)
    }
  }, [location.pathname])

  // Auto-close tools submenu when navigating away from portal tools
  useEffect(() => {
    if (location.pathname.startsWith('/portal/tools')) {
      setIsToolsSubmenuOpen(true)
    } else {
      setIsToolsSubmenuOpen(false)
    }
  }, [location.pathname])

  const BOOKING_SUBMENU = [
    { label: 'Data Booking', path: '/portal/booking/data' },
    { label: 'Konsumen Booking', path: '/portal/booking/konsumen' },
  ]

  const LEAD_SUBMENU = [
    { label: 'Semua Lead', path: '/portal/leads', type: null },
    { label: 'Booking Servis', path: '/portal/leads?type=booking', type: 'booking' },
    { label: 'Test Drive', path: '/portal/leads?type=test_drive', type: 'test_drive' },
    { label: 'Pemesanan Unit', path: '/portal/leads?type=prospect', type: 'prospect' },
    { label: 'Emergency SOS', path: '/portal/leads?type=emergency', type: 'emergency' },
    { label: 'Sparepart & Aksesoris', path: '/portal/leads?type=sparepart', type: 'sparepart' },
    { label: 'Keluhan & Pertanyaan', path: '/portal/leads?type=complaint', type: 'complaint' },
  ]

  const EMPLOYEE_SUBMENU = [
    { label: 'Struktur Organisasi', path: '/portal/employees/organization' },
    { label: 'Sales', path: '/portal/employees/sales' },
    { label: 'Non aktif', path: '/portal/employees/inactive' },
  ]

  const SALES_SUBMENU = [
    { label: 'Cek Aktifasi Garansi', path: '/portal/sales/warranty-activation' },
    { label: 'Sales Survey', path: '/portal/sales/survey' },
    { label: 'NPS & SSI', path: '/portal/sales/nps-ssi' },
    { label: 'Sales Rate', path: '/portal/sales-rate' },
  ]

  const PUBLIC_KNOWLEDGE_SUBMENU = [
    { label: 'Price List', path: '/portal/knowledge/price-list' },
    { label: 'Aksesoris', path: '/portal/knowledge/accessories' },
    { label: 'Sparepart', path: '/portal/knowledge/sparepart' },
    { label: 'Promo & Event', path: '/portal/knowledge/promo-event' },
    { label: 'Extended Package', path: '/portal/knowledge/extended-package' },
    { label: 'Service Data', path: '/portal/knowledge/service-data' },
  ]

  const TOOLS_SUBMENU = [
    { label: 'PDCA Generator', path: '/portal/tools/pdca-generator' },
    { label: 'PDCA Tracker', path: '/portal/tools/pdca-tracker' },
    { label: 'NPS Calculator', path: '/portal/tools/nps-calculator' },
  ]

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/portal/login" state={{ from: location }} replace />
  }

  const handleLogout = () => {
    logout()
    navigate('/portal/login')
  }

  const getPageTitle = () => {
    if (location.pathname === '/portal/profile' || location.pathname.includes('/portal/profile')) return 'Pengaturan Profil Akun'
    if (location.pathname.includes('/knowledge/price-list')) return 'Public Knowledge - Price List'
    if (location.pathname.includes('/knowledge/accessories')) return 'Public Knowledge - Aksesoris'
    if (location.pathname.includes('/knowledge/sparepart')) return 'Public Knowledge - Sparepart'
    if (location.pathname.includes('/knowledge/promo-event')) return 'Public Knowledge - Promo & Event'
    if (location.pathname.includes('/knowledge/extended-package')) return 'Public Knowledge - Extended Package'
    if (location.pathname.includes('/knowledge/service-data')) return 'Public Knowledge - Service Data'
    if (location.pathname.includes('/employees/organization')) return 'Struktur Organisasi Dealer'
    if (location.pathname.includes('/employees/sales')) return 'Manajemen Sales'
    if (location.pathname.includes('/employees/inactive')) return 'Arsip Nonaktif (Employee & Sales)'
    if (location.pathname.includes('/articles/create')) return 'Tulis Artikel Baru'
    if (location.pathname.includes('/articles/edit')) return 'Edit Artikel'
    if (location.pathname.includes('/articles')) return 'Manajemen Artikel & Berita'
    if (location.pathname.includes('/sales/warranty-activation')) return 'Penjualan - Cek Aktifasi Garansi'
    if (location.pathname.includes('/sales/survey')) return 'Penjualan - Sales Survey'
    if (location.pathname.includes('/sales/nps-ssi')) return 'Penjualan - NPS & SSI'
    if (location.pathname.includes('/sales-rate') || location.pathname.includes('/sales/sales-rate')) return 'Sales Rate & Kinerja Sales'
    if (location.pathname.includes('/booking/data')) return 'Booking Service - Data Booking'
    if (location.pathname.includes('/booking/konsumen')) return 'Booking Service - Konsumen Booking'
    if (location.pathname.includes('/whatsapp')) return 'Panel Whatsapp Follow-Up'
    if (location.pathname.includes('/tools/pdca-generator')) return 'Tools - PDCA Generator'
    if (location.pathname.includes('/tools/pdca-tracker')) return 'Tools - PDCA Tracker'
    if (location.pathname.includes('/tools/nps-calculator')) return 'Tools - NPS Calculator'
    if (location.pathname.includes('/leads')) return 'Manajemen Leads (Sunny AI)'
    if (location.pathname.includes('/users')) return 'Manajemen Pengguna'
    if (location.pathname.includes('/chat-history')) return 'Riwayat Chat (Sunny AI)'
    return 'Dashboard Operasional'
  }

  return (
    <div className="portal-app">
      {/* Mobile Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="portal-mobile-backdrop"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`portal-sidebar ${isMobileSidebarOpen ? 'is-open' : ''}`}>
        <div className="portal-sidebar-inner">
          {/* Brand Row */}
          <div className="portal-sidebar-brand">
            <Link to="/portal" className="portal-brand-link" onClick={() => setIsMobileSidebarOpen(false)}>
              <img
                src="https://cssunmotor.com/wp-content/uploads/url_6ae03aca9c4102.54906789.webp"
                alt="Logo Sunny"
                className="portal-sidebar-logo"
                onError={(e) => {
                  e.currentTarget.src = '/logo-brand.webp'
                }}
              />
              <div className="portal-brand-col">
                <span className="portal-brand-name">Sunny Portal</span>
                <span className="portal-brand-tagline">Sun Margahayu</span>
              </div>
            </Link>

            <button
              type="button"
              className="portal-sidebar-close-btn"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-label="Tutup Menu"
            >
              <HiOutlineXMark size={20} />
            </button>
          </div>

          {/* Nav List */}
          <nav className="portal-nav-section" aria-label="Menu Utama Portal">
            <span className="portal-nav-heading">MENU UTAMA</span>
            <ul className="portal-nav-list">
              <li>
                <NavLink
                  to="/portal"
                  end
                  className={({ isActive }) => `portal-nav-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => setIsMobileSidebarOpen(false)}
                >
                  <HiOutlineSquares2X2 size={19} className="nav-item-icon" />
                  <span>Dashboard</span>
                </NavLink>
              </li>

              {/* Chat History */}
              <li>
                <NavLink
                  to="/portal/chat-history"
                  className={({ isActive }) => `portal-nav-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => setIsMobileSidebarOpen(false)}
                >
                  <HiOutlineChatBubbleLeftRight size={19} className="nav-item-icon" />
                  <span>Chat History</span>
                </NavLink>
              </li>

              {/* Booking Service Dropdown Submenu */}
              <li className={`portal-nav-group ${isBookingActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isBookingActive ? 'is-active' : ''}`}
                  onClick={() => setIsBookingSubmenuOpen(prev => !prev)}
                  aria-expanded={isBookingSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Booking Service"
                >
                  <div className="portal-nav-parent-label">
                    <HiOutlineWrenchScrewdriver size={19} className="nav-item-icon" />
                    <span>Booking Service</span>
                  </div>

                  <div className="portal-nav-parent-actions">
                    <span className={`portal-nav-toggle-icon ${isBookingSubmenuOpen ? 'is-open' : ''}`}>
                      <HiOutlineChevronDown size={14} />
                    </span>
                  </div>
                </button>

                {isBookingSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {BOOKING_SUBMENU.map((sub) => {
                      const isSubActive = location.pathname === sub.path
                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-dot" />
                            <span className="subnav-label-text">{sub.label}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Leads Dropdown Submenu (Toggle only, no direct page navigation) */}
              <li className={`portal-nav-group ${isLeadsActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isLeadsActive ? 'is-active' : ''}`}
                  onClick={() => setIsLeadsSubmenuOpen(prev => !prev)}
                  aria-expanded={isLeadsSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Leads"
                >
                  <div className="portal-nav-parent-label">
                    <HiOutlineClipboardDocumentList size={19} className="nav-item-icon" />
                    <span>Leads</span>
                  </div>

                  <div className="portal-nav-parent-actions">
                    {newLeadCounts.all > 0 && (
                      <span
                        className="portal-nav-badge-count"
                        title={`${newLeadCounts.all} lead baru`}
                      >
                        {newLeadCounts.all > 99 ? '99+' : newLeadCounts.all}
                      </span>
                    )}
                    <span className={`portal-nav-toggle-icon ${isLeadsSubmenuOpen ? 'is-open' : ''}`}>
                      <HiOutlineChevronDown size={14} />
                    </span>
                  </div>
                </button>

                {isLeadsSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {LEAD_SUBMENU.map((sub) => {
                      const isSubActive =
                        isLeadsActive &&
                        (sub.type === null
                          ? !currentSearchType || currentSearchType === 'all'
                          : currentSearchType === sub.type)

                      const count = sub.type === null ? newLeadCounts.all : (newLeadCounts[sub.type] || 0)

                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-indicator-dot" />
                            <span className="subnav-item-label">{sub.label}</span>
                            {count > 0 && (
                              <span
                                className="portal-subnav-badge-count"
                                title={`${count} lead ${sub.label.toLowerCase()} berstatus baru`}
                              >
                                {count > 99 ? '99+' : count}
                              </span>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Employee Dropdown Submenu (Toggle only, no direct page navigation) */}
              <li className={`portal-nav-group ${isEmployeeActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isEmployeeActive ? 'is-active' : ''}`}
                  onClick={() => setIsEmployeeSubmenuOpen(prev => !prev)}
                  aria-expanded={isEmployeeSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Employee"
                >
                  <div className="portal-nav-parent-label">
                    <HiOutlineUserGroup size={19} className="nav-item-icon" />
                    <span>Employee</span>
                  </div>

                  <span className={`portal-nav-toggle-icon ${isEmployeeSubmenuOpen ? 'is-open' : ''}`}>
                    <HiOutlineChevronDown size={14} />
                  </span>
                </button>

                {isEmployeeSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {EMPLOYEE_SUBMENU.map((sub) => {
                      const isSubActive = location.pathname === sub.path

                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-indicator-dot" />
                            <span className="subnav-item-label">{sub.label}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Artikel (Single Nav Link) */}
              <li>
                <NavLink
                  to="/portal/articles"
                  className={({ isActive }) => `portal-nav-item ${isActive || location.pathname.startsWith('/portal/articles') ? 'is-active' : ''}`}
                  onClick={() => setIsMobileSidebarOpen(false)}
                >
                  <HiOutlineNewspaper size={19} className="nav-item-icon" />
                  <span>Artikel</span>
                </NavLink>
              </li>

              {/* Penjualan Dropdown Submenu */}
              <li className={`portal-nav-group ${isSalesActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isSalesActive ? 'is-active' : ''}`}
                  onClick={() => setIsSalesSubmenuOpen(prev => !prev)}
                  aria-expanded={isSalesSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Penjualan"
                >
                  <div className="portal-nav-parent-label">
                    <RiCarLine size={19} className="nav-item-icon" />
                    <span>Penjualan</span>
                  </div>

                  <span className={`portal-nav-toggle-icon ${isSalesSubmenuOpen ? 'is-open' : ''}`}>
                    <HiOutlineChevronDown size={14} />
                  </span>
                </button>

                {isSalesSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {SALES_SUBMENU.map((sub) => {
                      const isSubActive = location.pathname === sub.path

                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-indicator-dot" />
                            <span className="subnav-item-label">{sub.label}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Panel Whatsapp (Single Nav Link after Penjualan) */}
              <li>
                <NavLink
                  to="/portal/whatsapp"
                  className={({ isActive }) => `portal-nav-item ${isActive || location.pathname.startsWith('/portal/whatsapp') ? 'is-active' : ''}`}
                  onClick={() => setIsMobileSidebarOpen(false)}
                >
                  <RiWhatsappLine size={19} className="nav-item-icon" />
                  <span style={{ flex: 1 }}>Panel Whatsapp</span>
                  {waFollowupCount > 0 && (
                    <span
                      className="portal-nav-badge-count"
                      style={{ marginLeft: 'auto' }}
                      title={`${waFollowupCount} antrean WhatsApp perlu ditindaklanjuti`}
                    >
                      {waFollowupCount > 99 ? '99+' : waFollowupCount}
                    </span>
                  )}
                </NavLink>
              </li>

              {/* Tools Dropdown Submenu */}
              <li className={`portal-nav-group ${isToolsActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isToolsActive ? 'is-active' : ''}`}
                  onClick={() => setIsToolsSubmenuOpen(prev => !prev)}
                  aria-expanded={isToolsSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Tools"
                >
                  <div className="portal-nav-parent-label">
                    <HiOutlineCog6Tooth size={19} className="nav-item-icon" />
                    <span>Tools</span>
                  </div>

                  <span className={`portal-nav-toggle-icon ${isToolsSubmenuOpen ? 'is-open' : ''}`}>
                    <HiOutlineChevronDown size={14} />
                  </span>
                </button>

                {isToolsSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {TOOLS_SUBMENU.map((sub) => {
                      const isSubActive = location.pathname === sub.path

                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-indicator-dot" />
                            <span className="subnav-item-label">{sub.label}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Public Knowledge Dropdown Submenu */}
              <li className={`portal-nav-group ${isKnowledgeActive ? 'has-active-child' : ''}`}>
                <button
                  type="button"
                  className={`portal-nav-parent-row ${isKnowledgeActive ? 'is-active' : ''}`}
                  onClick={() => setIsKnowledgeSubmenuOpen(prev => !prev)}
                  aria-expanded={isKnowledgeSubmenuOpen}
                  aria-label="Buka atau Tutup Submenu Public Knowledge"
                >
                  <div className="portal-nav-parent-label">
                    <HiOutlineBookOpen size={19} className="nav-item-icon" />
                    <span>Public Knowledge</span>
                  </div>

                  <span className={`portal-nav-toggle-icon ${isKnowledgeSubmenuOpen ? 'is-open' : ''}`}>
                    <HiOutlineChevronDown size={14} />
                  </span>
                </button>

                {isKnowledgeSubmenuOpen && (
                  <ul className="portal-subnav-list">
                    {PUBLIC_KNOWLEDGE_SUBMENU.map((sub) => {
                      const isSubActive = location.pathname === sub.path

                      return (
                        <li key={sub.path}>
                          <Link
                            to={sub.path}
                            className={`portal-subnav-item ${isSubActive ? 'is-active' : ''}`}
                            onClick={() => setIsMobileSidebarOpen(false)}
                          >
                            <span className="subnav-indicator-dot" />
                            <span className="subnav-item-label">{sub.label}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>

              {/* Users Menu - Hanya untuk Admin dan Superadmin */}
              {user?.role && user.role !== 'user' && (
                <li>
                  <NavLink
                    to="/portal/users"
                    className={({ isActive }) => `portal-nav-item ${isActive ? 'is-active' : ''}`}
                    onClick={() => setIsMobileSidebarOpen(false)}
                  >
                    <HiOutlineUsers size={19} className="nav-item-icon" />
                    <span>Users</span>
                  </NavLink>
                </li>
              )}
            </ul>

            <span className="portal-nav-heading portal-nav-heading-sec">NAVIGASI EKSTERNAL</span>
            <ul className="portal-nav-list">
              <li>
                <Link
                  to="/"
                  className="portal-nav-item portal-nav-item-external"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <HiOutlineArrowTopRightOnSquare size={18} className="nav-item-icon" />
                  <span>Website Public</span>
                </Link>
              </li>
              <li>
                <Link
                  to="http://mivision.mitsubishi-motors.co.id/"
                  className="portal-nav-item portal-nav-item-external"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <HiOutlineArrowTopRightOnSquare size={18} className="nav-item-icon" />
                  <span>Mi Vision</span>
                </Link>
              </li>
              <li>
                <Link
                  to="https://csm-sunmargahayu.com/"
                  className="portal-nav-item portal-nav-item-external"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <HiOutlineArrowTopRightOnSquare size={18} className="nav-item-icon" />
                  <span>Digital Checksheet</span>
                </Link>
              </li>
            </ul>
          </nav>

          {/* User Bottom Card */}
          <div className="portal-sidebar-footer">
            <div className={`portal-user-card ${location.pathname === '/portal/profile' ? 'is-active-profile' : ''}`}>
              <Link
                to="/portal/profile"
                className="portal-user-profile-link"
                title="Buka Pengaturan Profil Saya"
              >
                <img
                  src={user.avatar || 'https://bewhy.id/wp-content/uploads/asset_6ad472d88f4b22.95376401.jpg'}
                  alt={user.name}
                  className="portal-user-avatar"
                  onError={(e) => {
                    e.currentTarget.src = 'https://bewhy.id/wp-content/uploads/asset_6ad472d88f4b22.95376401.jpg'
                  }}
                />
                <div className="portal-user-meta">
                  <span className="portal-user-name">{user.name}</span>
                  <span className="portal-user-position">{user.position}</span>
                </div>
              </Link>
              <button
                type="button"
                className="portal-btn-logout"
                onClick={handleLogout}
                title="Keluar dari Portal"
                aria-label="Keluar dari Portal"
              >
                <HiOutlineArrowRightOnRectangle size={18} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="portal-main">
        {/* Top Header */}
        <header className="portal-topbar">
          <div className="portal-topbar-left">
            <button
              type="button"
              className="portal-mobile-toggle-btn"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Buka Menu"
            >
              <HiOutlineBars3 size={22} />
            </button>

            <div className="portal-topbar-breadcrumb">
              <span className="portal-crumb-tag">Portal Dealer</span>
              <span className="portal-crumb-sep">/</span>
              <h1 className="portal-crumb-current">{getPageTitle()}</h1>
            </div>
          </div>

          <div className="portal-topbar-right">
            <div
              className={`portal-status-pill ${dbStatus}`}
              title={
                dbStatus === 'connected'
                  ? 'Koneksi Database MySQL: Terhubung & Normal'
                  : dbStatus === 'disconnected'
                    ? 'Koneksi Database Terputus / Gangguan Server'
                    : 'Sedang memeriksa status koneksi database...'
              }
            >
              <span className={`portal-status-dot ${dbStatus}`} />
              <span>
                {dbStatus === 'connected'
                  ? 'System Normal'
                  : dbStatus === 'disconnected'
                    ? 'Database Terputus'
                    : 'Memeriksa DB...'}
              </span>
            </div>

            <div className="portal-topbar-clock" title="Waktu Sistem Saat Ini">
              <HiOutlineClock size={16} />
              <span>{currentTime}</span>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="portal-page-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
