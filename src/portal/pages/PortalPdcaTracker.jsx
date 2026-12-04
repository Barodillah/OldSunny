import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import {
  HiOutlineClipboardDocumentCheck,
  HiOutlineFlag,
  HiOutlineCheckCircle,
  HiOutlineChevronLeft,
  HiOutlineCalendarDays,
  HiOutlineUser,
  HiOutlineLightBulb,
  HiOutlineArrowPath,
  HiOutlineTrash,
  HiOutlineShieldCheck,
  HiOutlineCpuChip,
  HiOutlineMagnifyingGlass,
  HiOutlinePlus,
  HiOutlineXMark
} from 'react-icons/hi2'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import PdcaMarkdown from '../utils/pdcaMarkdown.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import './PortalPdca.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api').replace(/\/+$/, '')

function computeProgress(proj) {
  const list = proj?.action_plans || []
  if (list.length === 0) return 0
  const done = list.filter((a) => a.status === 'done').length
  return Math.round((done / list.length) * 100)
}

export default function PortalPdcaTracker() {
  const { user } = usePortalAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10))
  const [projects, setProjects] = useState([])
  const [selectedProjectId, setSelectedProjectId] = useState(
    () => location.state?.openProjectId || null
  )
  const [isLoading, setIsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'active' | 'completed'
  const [searchInput, setSearchInput] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)

  // Inline evaluation form
  const [evaluatingActionId, setEvaluatingActionId] = useState(null)
  const [evaluationText, setEvaluationText] = useState('')
  const [isUpdatingAction, setIsUpdatingAction] = useState(false)

  // AI Final Evaluation
  const [isGeneratingEval, setIsGeneratingEval] = useState(false)

  // Confirm Dialogs
  const [confirmCycle, setConfirmCycle] = useState(null) // { item, project }
  const [projectToDelete, setProjectToDelete] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Banner
  const [banner, setBanner] = useState(() =>
    location.state?.justSavedCode
      ? {
          type: 'success',
          text: `Rencana PDCA ${location.state.justSavedCode} berhasil disimpan ke database.`
        }
      : null
  )

  const portalHeaders = useCallback(
    (includeJson = false) => {
      const headers = { Accept: 'application/json' }
      if (includeJson) headers['Content-Type'] = 'application/json'
      if (user?.role) headers['X-User-Role'] = user.role
      if (user?.id) headers['X-User-Id'] = String(user.id)
      return headers
    },
    [user]
  )

  const apiCall = useCallback(
    async (path, options = {}) => {
      const hasBody = Boolean(options.body)
      const res = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
          ...portalHeaders(hasBody),
          ...(options.headers || {})
        }
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json.success === false) {
        throw new Error(json.message || `Permintaan gagal (HTTP ${res.status})`)
      }
      return json
    },
    [portalHeaders]
  )

  useEffect(() => {
    if (location.state?.openProjectId || location.state?.justSavedCode) {
      window.history.replaceState({}, document.title)
    }
  }, [location.state])

  useEffect(() => {
    let cancelled = false
    const loadProjects = async () => {
      try {
        const res = await apiCall('/portal/pdca/projects')
        if (cancelled) return
        // Tracker displays active & completed cycles (drafts live inside PDCA Generator)
        const list = (Array.isArray(res.data) ? res.data : []).filter((p) => p.status !== 'draft')
        setProjects(list)
      } catch (err) {
        if (!cancelled) {
          setBanner({ type: 'error', text: err.message || 'Gagal memuat daftar PDCA.' })
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    loadProjects()
    return () => {
      cancelled = true
    }
  }, [apiCall, reloadNonce])

  const triggerReload = () => {
    setIsLoading(true)
    setReloadNonce((n) => n + 1)
  }

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  )

  const filteredProjects = useMemo(() => {
    const kw = searchInput.trim().toLowerCase()
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (!kw) return true
      return (
        String(p.problem || '').toLowerCase().includes(kw) ||
        String(p.code || '').toLowerCase().includes(kw) ||
        String(p.category || '').toLowerCase().includes(kw)
      )
    })
  }, [projects, statusFilter, searchInput])

  const kpiStats = useMemo(() => {
    const total = projects.length
    const active = projects.filter((p) => p.status === 'active').length
    const completed = projects.filter((p) => p.status === 'completed').length
    const avgProgress =
      total > 0
        ? Math.round(projects.reduce((sum, p) => sum + computeProgress(p), 0) / total)
        : 0
    return { total, active, completed, avgProgress }
  }, [projects])

  const mergeUpdatedProject = (updatedProj) => {
    setProjects((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)))
  }

  const handleToggleAction = (plan) => {
    if (!selectedProject || selectedProject.status === 'completed') return
    if (plan.status === 'done') {
      submitActionUpdate(plan.id, '', 'pending')
    } else {
      setEvaluatingActionId(plan.id)
      setEvaluationText(plan.evaluation || '')
    }
  }

  const submitActionUpdate = async (actionId, evalText, nextStatus = 'done') => {
    if (!selectedProject) return
    setIsUpdatingAction(true)
    setBanner(null)
    try {
      const res = await apiCall(
        `/portal/pdca/projects/${selectedProject.id}/actions/${actionId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            evaluation: evalText
          })
        }
      )
      if (res.data) {
        mergeUpdatedProject(res.data)
      }
      setEvaluatingActionId(null)
      setEvaluationText('')
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal memperbarui status aksi.' })
    } finally {
      setIsUpdatingAction(false)
    }
  }

  const handleGenerateFinalEval = async () => {
    if (!selectedProject) return
    setIsGeneratingEval(true)
    setBanner(null)
    try {
      const res = await apiCall(`/portal/pdca/projects/${selectedProject.id}/evaluate`, {
        method: 'POST'
      })
      if (res.data) {
        mergeUpdatedProject(res.data)
      }
      setBanner({
        type: 'success',
        text: 'Evaluasi akhir siklus PDCA berhasil dibuat dan disimpan.'
      })
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal membuat evaluasi akhir AI.' })
    } finally {
      setIsGeneratingEval(false)
    }
  }

  const handleConfirmDeleteProject = async () => {
    if (!projectToDelete) return
    setIsDeleting(true)
    try {
      await apiCall(`/portal/pdca/projects/${projectToDelete.id}`, { method: 'DELETE' })
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id))
      if (selectedProjectId === projectToDelete.id) {
        setSelectedProjectId(null)
      }
      setBanner({ type: 'info', text: `Proyek ${projectToDelete.code} telah dihapus.` })
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal menghapus proyek PDCA.' })
    } finally {
      setIsDeleting(false)
      setProjectToDelete(null)
    }
  }

  // ==================== DETAIL VIEW ====================
  if (selectedProject) {
    const actions = selectedProject.action_plans || []
    const allActionsDone = actions.length > 0 && actions.every((a) => a.status === 'done')
    const progress = computeProgress(selectedProject)
    const params = Array.isArray(selectedProject.parameters) ? selectedProject.parameters : []
    const aiEval = selectedProject.ai_evaluation

    return (
      <div className="pdca-page">
        <div className="pdca-toolbar">
          <button
            type="button"
            onClick={() => setSelectedProjectId(null)}
            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
          >
            <HiOutlineChevronLeft size={16} aria-hidden="true" />
            <span>Kembali ke Daftar Tracker</span>
          </button>

          <button
            type="button"
            className="pdca-btn pdca-btn-danger-ghost"
            onClick={() => setProjectToDelete(selectedProject)}
          >
            <HiOutlineTrash size={16} aria-hidden="true" />
            <span>Hapus Siklus</span>
          </button>
        </div>

        {banner && (
          <div className={`pdca-banner is-${banner.type}`} role="status">
            <div className="pdca-banner-left">
              <HiOutlineLightBulb size={17} aria-hidden="true" />
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              className="pdca-banner-close"
              onClick={() => setBanner(null)}
              aria-label="Tutup notifikasi"
            >
              <HiOutlineXMark size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="pdca-card pdca-form-stack">
          <div className="pdca-detail-top">
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <span className="pdca-badge is-slate">{selectedProject.code}</span>
                {selectedProject.cycle_number > 1 && (
                  <span className="pdca-badge is-amber">Siklus #{selectedProject.cycle_number}</span>
                )}
                <span className="pdca-badge is-blue">
                  {selectedProject.category || 'Operasional Dealer'}
                </span>
                <span
                  className={`pdca-badge ${
                    selectedProject.status === 'completed' ? 'is-green' : 'is-amber'
                  }`}
                >
                  {selectedProject.status === 'completed' ? 'Siklus Selesai' : 'Siklus Aktif'}
                </span>
              </div>

              <h2 className="pdca-title">Kendala: {selectedProject.problem}</h2>
              <p className="pdca-subtitle">
                Dibuat pada{' '}
                {new Date(selectedProject.created_at).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
                {selectedProject.created_by_name ? ` · oleh ${selectedProject.created_by_name}` : ''}
              </p>
              {selectedProject.context && (
                <p style={{ margin: '10px 0 0', fontSize: '0.84rem', color: '#475569', lineHeight: 1.5 }}>
                  {selectedProject.context}
                </p>
              )}
            </div>

            <div className="pdca-detail-progress">
              <strong>{progress}%</strong>
              <span>Progress Pelaksanaan</span>
            </div>
          </div>

          {/* Root Cause */}
          {selectedProject.rca_result && (
            <div className="pdca-rca-box is-tracker">
              <h3 className="pdca-rca-title" style={{ color: '#9a3412' }}>
                <HiOutlineFlag size={18} aria-hidden="true" />
                <span>Akar Masalah (Root Cause)</span>
              </h3>
              <PdcaMarkdown content={selectedProject.rca_result} />
            </div>
          )}

          {/* Parameters KPI */}
          {params.length > 0 && (
            <div>
              <h3 className="pdca-rca-title">
                <HiOutlineClipboardDocumentCheck size={18} aria-hidden="true" />
                <span>Parameter Kunci Target (KPI)</span>
              </h3>
              <div className="pdca-params-grid">
                {params.map((prm, idx) => (
                  <div key={`${prm.name}-${idx}`} className="pdca-param-pill-card">
                    <span>{prm.name}</span>
                    <strong>Target: {prm.target}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Plans Checklist */}
          <div>
            <div className="pdca-step-head" style={{ marginBottom: '12px' }}>
              <h2>Daftar Rencana Aksi (Do & Check)</h2>
              <span className="pdca-badge is-slate">
                {actions.filter((a) => a.status === 'done').length} / {actions.length} selesai
              </span>
            </div>

            <div className="pdca-actions-list">
              {actions.map((plan) => {
                const isDone = plan.status === 'done'
                const isOverdue = Boolean(plan.deadline && plan.deadline < todayIso && !isDone)

                return (
                  <div key={plan.id} className={`pdca-action-item ${isDone ? 'is-done' : ''}`}>
                    <div className="pdca-action-main">
                      <button
                        type="button"
                        onClick={() => handleToggleAction(plan)}
                        disabled={selectedProject.status === 'completed' || isUpdatingAction}
                        className={`pdca-action-check-btn ${isDone ? 'is-done' : ''}`}
                        aria-label={isDone ? 'Kembalikan ke pending' : 'Tandai aksi selesai'}
                      >
                        <HiOutlineCheckCircle size={22} aria-hidden="true" />
                      </button>

                      <div className="pdca-action-body">
                        <p className={`pdca-action-goal ${isDone ? 'is-done' : ''}`}>{plan.goal}</p>

                        <div className="pdca-action-meta">
                          <span className="pdca-badge is-slate">
                            <HiOutlineUser size={13} aria-hidden="true" />
                            <span>{plan.pic || 'PIC Belum Diisi'}</span>
                          </span>

                          {plan.deadline && (
                            <span className={`pdca-badge ${isOverdue ? 'is-red' : 'is-slate'}`}>
                              <HiOutlineCalendarDays size={13} aria-hidden="true" />
                              <span>
                                {plan.deadline}
                                {isOverdue ? ' (Lewat DL)' : ''}
                              </span>
                            </span>
                          )}
                        </div>

                        {isDone && plan.evaluation && (
                          <div className="pdca-eval-note">
                            <span className="pdca-eval-note-label">Evaluasi Pelaksanaan</span>
                            <span>{plan.evaluation}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {evaluatingActionId === plan.id && (
                      <div className="pdca-inline-eval-form">
                        <label
                          htmlFor={`eval-${plan.id}`}
                          className="pdca-label"
                          style={{ color: '#1e3a8a' }}
                        >
                          Evaluasi Hasil Pelaksanaan (Wajib)
                        </label>
                        <textarea
                          id={`eval-${plan.id}`}
                          className="pdca-textarea"
                          placeholder="Bagaimana hasilnya? Apakah berjalan sesuai rencana? Adakah kendala saat eksekusi?"
                          value={evaluationText}
                          onChange={(e) => setEvaluationText(e.target.value)}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          <button
                            type="button"
                            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
                            onClick={() => setEvaluatingActionId(null)}
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={!evaluationText.trim() || isUpdatingAction}
                            onClick={() => submitActionUpdate(plan.id, evaluationText.trim(), 'done')}
                            className="pdca-btn pdca-btn-primary pdca-btn-sm"
                          >
                            {isUpdatingAction ? 'Menyimpan...' : 'Simpan & Tandai Selesai'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Final AI Evaluation Section */}
          {allActionsDone && (
            <div style={{ paddingTop: '12px', borderTop: '1px dashed #cbd5e1' }}>
              {!aiEval ? (
                <div className="pdca-eval-cta-card">
                  <HiOutlineShieldCheck size={44} aria-hidden="true" />
                  <h3>Semua Rencana Aksi Telah Selesai!</h3>
                  <p>
                    Sistem siap mengevaluasi efektivitas siklus ini berdasarkan Root Cause awal dan
                    evaluasi pelaksanaan tiap tindakan, lalu menyarankan poin Retain, Update, dan Discard.
                  </p>
                  <button
                    type="button"
                    onClick={handleGenerateFinalEval}
                    disabled={isGeneratingEval}
                    className="pdca-btn pdca-btn-primary"
                  >
                    {isGeneratingEval ? (
                      <>
                        <HiOutlineArrowPath size={18} className="pdca-spin" aria-hidden="true" />
                        <span>Menganalisis Hasil Siklus...</span>
                      </>
                    ) : (
                      <>
                        <HiOutlineLightBulb size={18} aria-hidden="true" />
                        <span>Generate Evaluasi Akhir (AI)</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="pdca-eval-result-shell">
                  <h3 className="pdca-rca-title" style={{ marginBottom: 0 }}>
                    <HiOutlineCpuChip size={20} style={{ color: '#e3000c' }} aria-hidden="true" />
                    <span>Hasil Evaluasi & Rekomendasi AI (Check & Act)</span>
                  </h3>

                  <p className="pdca-eval-summary">{aiEval.summary}</p>

                  <div className="pdca-eval-grid">
                    {/* Retain */}
                    <div className="pdca-eval-col is-retain">
                      <h4>
                        <HiOutlineCheckCircle size={17} aria-hidden="true" />
                        <span>Dipertahankan (Retain)</span>
                      </h4>
                      <ul>
                        {(aiEval.retain || []).length > 0 ? (
                          aiEval.retain.map((item, idx) => (
                            <li key={idx}>
                              <span className="pdca-eval-dot" />
                              <span>{item}</span>
                            </li>
                          ))
                        ) : (
                          <li style={{ color: '#94a3b8' }}>Tidak ada</li>
                        )}
                      </ul>
                    </div>

                    {/* Update (triggers continuous PDCA cycle) */}
                    <div className="pdca-eval-col is-update">
                      <h4>
                        <HiOutlineArrowPath size={17} aria-hidden="true" />
                        <span>Diperbarui (Update)</span>
                      </h4>
                      <ul>
                        {(aiEval.update || []).length > 0 ? (
                          aiEval.update.map((item, idx) => (
                            <li key={idx}>
                              <span className="pdca-eval-dot" />
                              <button
                                type="button"
                                className="pdca-update-link-btn"
                                onClick={() => setConfirmCycle({ item, project: selectedProject })}
                                title="Klik untuk memulai siklus PDCA lanjutan dari poin ini"
                              >
                                {item}
                              </button>
                            </li>
                          ))
                        ) : (
                          <li style={{ color: '#94a3b8' }}>Tidak ada</li>
                        )}
                      </ul>
                    </div>

                    {/* Discard */}
                    <div className="pdca-eval-col is-discard">
                      <h4>
                        <HiOutlineTrash size={17} aria-hidden="true" />
                        <span>Dibuang (Discard)</span>
                      </h4>
                      <ul>
                        {(aiEval.discard || []).length > 0 ? (
                          aiEval.discard.map((item, idx) => (
                            <li key={idx}>
                              <span className="pdca-eval-dot" />
                              <span>{item}</span>
                            </li>
                          ))
                        ) : (
                          <li style={{ color: '#94a3b8' }}>Tidak ada</li>
                        )}
                      </ul>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <span className="pdca-draft-meta">
                      Klik poin kuning pada kolom "Diperbarui (Update)" untuk memulai siklus PDCA
                      lanjutan.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(null)}
                      className="pdca-btn pdca-btn-dark pdca-btn-sm"
                    >
                      Kembali ke Daftar Proyek
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Continuous PDCA Confirm Dialog */}
        <ConfirmDialog
          isOpen={Boolean(confirmCycle)}
          onClose={() => setConfirmCycle(null)}
          onConfirm={() => {
            if (!confirmCycle) return
            navigate('/portal/tools/pdca-generator', {
              state: {
                newCycle: true,
                parentProjectId: confirmCycle.project.id,
                cycleNumber: (confirmCycle.project.cycle_number || 1) + 1,
                category: confirmCycle.project.category || 'Operasional Dealer',
                problem: confirmCycle.item,
                context: `Siklus lanjutan (${confirmCycle.project.code}) dari kendala sebelumnya:\n"${confirmCycle.project.problem}"\n\nKesimpulan RCA:\n${confirmCycle.project.rca_result || '-'}`
              }
            })
          }}
          title="Mulai Siklus PDCA Lanjutan?"
          message="Anda akan diarahkan ke PDCA Generator untuk menindaklanjuti poin perbaikan ini pada siklus baru."
          confirmText="Mulai Analisis"
          cancelText="Batal"
          variant="info"
          itemIdentifier={confirmCycle?.item}
        />

        {/* Delete Project Confirm Dialog */}
        <ConfirmDialog
          isOpen={Boolean(projectToDelete)}
          onClose={() => setProjectToDelete(null)}
          onConfirm={handleConfirmDeleteProject}
          title="Hapus Proyek PDCA?"
          message="Seluruh data analisis Root Cause dan daftar rencana aksi pada proyek ini akan dihapus permanen dari database."
          confirmText="Ya, Hapus Permanen"
          cancelText="Batal"
          variant="danger"
          isLoading={isDeleting}
          itemIdentifier={projectToDelete ? `${projectToDelete.code} — ${projectToDelete.problem}` : null}
        />
      </div>
    )
  }

  // ==================== LIST VIEW ====================
  return (
    <div className="pdca-page">
      <header className="pdca-header">
        <div className="pdca-header-left">
          <div className="pdca-header-icon">
            <HiOutlineClipboardDocumentCheck size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 className="pdca-title">PDCA Tracker</h2>
            <p className="pdca-subtitle">
              Pantau eksekusi rencana aksi, catat evaluasi lapangan, dan hasilkan evaluasi akhir
              siklus PDCA dealer.
            </p>
          </div>
        </div>

        <div className="pdca-header-actions">
          <button
            type="button"
            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
            onClick={triggerReload}
            disabled={isLoading}
          >
            <HiOutlineArrowPath
              size={15}
              className={isLoading ? 'pdca-spin' : ''}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>

          <Link to="/portal/tools/pdca-generator" className="pdca-btn pdca-btn-primary pdca-btn-sm">
            <HiOutlinePlus size={16} aria-hidden="true" />
            <span>Buat PDCA Baru</span>
          </Link>
        </div>
      </header>

      {banner && (
        <div className={`pdca-banner is-${banner.type}`} role="status">
          <div className="pdca-banner-left">
            <HiOutlineLightBulb size={17} aria-hidden="true" />
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            className="pdca-banner-close"
            onClick={() => setBanner(null)}
            aria-label="Tutup notifikasi"
          >
            <HiOutlineXMark size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="pdca-kpi-strip">
        <div className="pdca-kpi-box">
          <span>Total Siklus PDCA</span>
          <strong>{kpiStats.total}</strong>
        </div>
        <div className="pdca-kpi-box">
          <span>Siklus Aktif</span>
          <strong style={{ color: '#1d4ed8' }}>{kpiStats.active}</strong>
        </div>
        <div className="pdca-kpi-box">
          <span>Siklus Selesai</span>
          <strong style={{ color: '#15803d' }}>{kpiStats.completed}</strong>
        </div>
        <div className="pdca-kpi-box">
          <span>Rata-rata Progress</span>
          <strong>{kpiStats.avgProgress}%</strong>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="pdca-toolbar">
        <div className="pdca-search-wrap">
          <HiOutlineMagnifyingGlass size={16} className="pdca-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="pdca-input pdca-search-input"
            placeholder="Cari kode, kendala, atau kategori PDCA..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div className="pdca-focus-row" role="group" aria-label="Filter status PDCA">
          {[
            { id: 'all', label: 'Semua' },
            { id: 'active', label: 'Aktif' },
            { id: 'completed', label: 'Selesai' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pdca-focus-btn ${statusFilter === tab.id ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <div className="pdca-empty-state">
          <HiOutlineArrowPath size={28} className="pdca-spin" aria-hidden="true" />
          <span>Memuat daftar siklus PDCA dari database...</span>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="pdca-empty-state">
          <HiOutlineClipboardDocumentCheck size={36} aria-hidden="true" />
          <strong>
            {projects.length === 0
              ? 'Belum ada proyek PDCA yang disimpan.'
              : 'Tidak ada siklus PDCA yang cocok dengan filter.'}
          </strong>
          <span>
            {projects.length === 0
              ? 'Mulai analisis kendala operasional dealer lewat PDCA Generator.'
              : 'Coba ubah kata kunci pencarian atau pilih tab Semua.'}
          </span>
          <Link to="/portal/tools/pdca-generator" className="pdca-btn pdca-btn-primary pdca-btn-sm">
            <HiOutlinePlus size={16} aria-hidden="true" />
            <span>Buat PDCA Pertama</span>
          </Link>
        </div>
      ) : (
        <div className="pdca-projects-grid">
          {filteredProjects.map((proj) => {
            const progress = computeProgress(proj)
            const totalActions = proj.action_plans?.length || 0
            const doneActions = proj.action_plans?.filter((a) => a.status === 'done').length || 0

            return (
              <div key={proj.id} className="pdca-project-card">
                <div className="pdca-project-card-top">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    <span className="pdca-draft-code">{proj.code}</span>
                    <span
                      className={`pdca-badge ${
                        proj.status === 'completed' ? 'is-green' : 'is-blue'
                      }`}
                    >
                      {proj.status === 'completed' ? 'Selesai' : 'Aktif'}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="pdca-btn pdca-btn-danger-ghost"
                    onClick={() => setProjectToDelete(proj)}
                    aria-label={`Hapus proyek ${proj.code}`}
                  >
                    <HiOutlineTrash size={16} aria-hidden="true" />
                  </button>
                </div>

                <h3 className="pdca-project-title">{proj.problem}</h3>

                <div className="pdca-project-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <HiOutlineCalendarDays size={14} aria-hidden="true" />
                    <span>{new Date(proj.created_at).toLocaleDateString('id-ID')}</span>
                  </span>
                  <span>{proj.category || 'Operasional Dealer'}</span>
                  {proj.cycle_number > 1 && <span>Siklus #{proj.cycle_number}</span>}
                </div>

                <div className="pdca-progress-wrap">
                  <div className="pdca-progress-top">
                    <span>
                      Progress ({doneActions}/{totalActions} aksi)
                    </span>
                    <strong>{progress}%</strong>
                  </div>
                  <div className="pdca-progress-track">
                    <div
                      className={`pdca-progress-fill ${progress === 100 ? 'is-done' : ''}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProjectId(proj.id)}
                  className="pdca-btn pdca-btn-secondary pdca-btn-sm"
                  style={{ width: '100%' }}
                >
                  Buka Tracker
                </button>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(projectToDelete)}
        onClose={() => setProjectToDelete(null)}
        onConfirm={handleConfirmDeleteProject}
        title="Hapus Proyek PDCA?"
        message="Seluruh data analisis dan rencana aksi pada proyek ini akan dihapus permanen dari database."
        confirmText="Ya, Hapus Permanen"
        cancelText="Batal"
        variant="danger"
        isLoading={isDeleting}
        itemIdentifier={projectToDelete ? `${projectToDelete.code} — ${projectToDelete.problem}` : null}
      />
    </div>
  )
}
