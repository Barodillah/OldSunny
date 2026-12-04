import { useState, useEffect, useCallback, Fragment } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import {
  HiOutlineCpuChip,
  HiOutlineCheckCircle,
  HiOutlineListBullet,
  HiOutlineFlag,
  HiOutlineArrowPath,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePaperAirplane,
  HiOutlineLightBulb,
  HiOutlineChatBubbleLeftRight,
  HiOutlineBookmarkSquare,
  HiOutlineChevronRight,
  HiOutlineChevronLeft,
  HiOutlineSparkles,
  HiOutlineXMark,
  HiOutlineDocumentDuplicate
} from 'react-icons/hi2'
import { usePortalAuth } from '../context/PortalAuthContext.jsx'
import PdcaMarkdown from '../utils/pdcaMarkdown.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import './PortalPdca.css'

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost/OldSunny/api/public/api').replace(/\/+$/, '')

const FOCUS_AREAS = [
  { id: 'all', label: 'Semua Area' },
  { id: 'nps_ssi', label: 'NPS & SSI' },
  { id: 'booking', label: 'Booking Servis' },
  { id: 'sales', label: 'Penjualan & Garansi' },
  { id: 'leads', label: 'Leads & Sunny AI' }
]

const CATEGORIES = [
  'NPS & SSI',
  'Booking Servis',
  'Penjualan & Garansi',
  'Leads & Sunny AI',
  'Operasional Dealer'
]

function renderWhyTree(nodes, parentId = null, depth = 0) {
  const children = nodes.filter((n) => n.parentId === parentId && n.status === 'completed')
  if (children.length === 0) return null
  return (
    <ul className={`pdca-tree-ul ${depth > 0 ? 'is-nested' : ''}`}>
      {children.map((child) => (
        <li key={child.id}>
          <div className="pdca-tree-node-card">
            <p className="pdca-tree-node-q">
              <span className="pdca-tree-lvl-tag">W{child.level}</span>
              <span>{child.question}</span>
            </p>
            <div className="pdca-chip-wrap">
              {child.answers.length > 0 ? (
                child.answers.map((ans, idx) => (
                  <span key={idx} className="pdca-badge is-blue">
                    {ans}
                  </span>
                ))
              ) : (
                <span className="pdca-draft-meta">Belum dijawab</span>
              )}
            </div>
          </div>
          {renderWhyTree(nodes, child.id, depth + 1)}
        </li>
      ))}
    </ul>
  )
}

export default function PortalPdcaGenerator() {
  const { user } = usePortalAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const incomingCycle = location.state && (location.state.newCycle || location.state.problem) ? location.state : null

  const [mountTs] = useState(() => Date.now())
  const [projectId, setProjectId] = useState(null)
  const [parentProjectId, setParentProjectId] = useState(() => incomingCycle?.parentProjectId || null)
  const [cycleNumber, setCycleNumber] = useState(() => incomingCycle?.cycleNumber || 1)
  const [currentStep, setCurrentStep] = useState(1)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // Step 1: Define
  const [category, setCategory] = useState(() => incomingCycle?.category || 'NPS & SSI')
  const [problem, setProblem] = useState(() => incomingCycle?.problem || '')
  const [context, setContext] = useState(() => incomingCycle?.context || '')
  const [isProblemClear, setIsProblemClear] = useState(false)
  const [clarificationChat, setClarificationChat] = useState([])
  const [currentAnswers, setCurrentAnswers] = useState({})

  // By-Request Problem Suggestions (NEVER auto-fetched)
  const [portalSummary, setPortalSummary] = useState(null)
  const [focusArea, setFocusArea] = useState('all')
  const [customNote, setCustomNote] = useState('')
  const [problemSuggestions, setProblemSuggestions] = useState([])
  const [isSuggestingProblems, setIsSuggestingProblems] = useState(false)

  // Step 2: Analyze (5 Whys + RCA)
  const [whyNodes, setWhyNodes] = useState([])
  const [whyUIState, setWhyUIState] = useState({})
  const [rcaResult, setRcaResult] = useState('')

  // Step 3: Plan
  const [parameters, setParameters] = useState([])
  const [actionPlans, setActionPlans] = useState([])
  const [suggestedParams, setSuggestedParams] = useState([])
  const [suggestedPlans, setSuggestedPlans] = useState([])
  const [hasFetchedSuggestions, setHasFetchedSuggestions] = useState(false)
  const [newParam, setNewParam] = useState({ name: '', target: '' })
  const [newPlan, setNewPlan] = useState({ goal: '', pic: '', deadline: '' })

  // Drafts in DB
  const [drafts, setDrafts] = useState([])
  const [isDraftDrawerOpen, setIsDraftDrawerOpen] = useState(false)
  const [draftToDelete, setDraftToDelete] = useState(null)

  // Non-blocking feedback banner
  const [banner, setBanner] = useState(null) // { type: 'success'|'error'|'info', text: string }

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

  // Clear history.state if opened as continuous cycle so browser refresh doesn't re-apply
  useEffect(() => {
    if (incomingCycle) {
      window.history.replaceState({}, document.title)
    }
  }, [incomingCycle])

  // Fetch lightweight portal stats & saved drafts on mount (NO AI call!)
  useEffect(() => {
    let cancelled = false

    const loadInitial = async () => {
      try {
        const [sumRes, draftRes] = await Promise.all([
          apiCall('/portal/pdca/portal-summary'),
          apiCall('/portal/pdca/projects?status=draft')
        ])
        if (cancelled) return
        setPortalSummary(sumRes.summary || null)
        setDrafts(Array.isArray(draftRes.data) ? draftRes.data : [])
      } catch {
        // Ignore silent summary load failure
      }
    }

    loadInitial()
    return () => {
      cancelled = true
    }
  }, [apiCall])

  const refreshDrafts = async () => {
    try {
      const res = await apiCall('/portal/pdca/projects?status=draft')
      setDrafts(Array.isArray(res.data) ? res.data : [])
    } catch {
      // ignore
    }
  }

  // ==================== BY-REQUEST PROBLEM SUGGESTIONS ====================
  const handleRequestProblemSuggestions = async () => {
    setIsSuggestingProblems(true)
    setBanner(null)
    try {
      const json = await apiCall('/portal/pdca/ai/suggest-problems', {
        method: 'POST',
        body: JSON.stringify({
          focus_area: focusArea,
          custom_note: customNote.trim()
        })
      })
      setProblemSuggestions(Array.isArray(json.suggestions) ? json.suggestions : [])
      if (json.snapshot_summary) {
        setPortalSummary(json.snapshot_summary)
      }
      setBanner({
        type: 'info',
        text:
          json.source === 'ai'
            ? 'Saran kendala spesifik dealer berhasil dirumuskan dari data real portal.'
            : 'Saran kendala berhasil disusun langsung dari ringkasan metrik real portal.'
      })
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal menganalisis data portal.' })
    } finally {
      setIsSuggestingProblems(false)
    }
  }

  const handleUseSuggestion = (sug) => {
    setProblem(sug.problem || '')
    setContext(
      [sug.context, sug.data_evidence ? `Bukti Data Portal: ${sug.data_evidence}` : '']
        .filter(Boolean)
        .join('\n\n')
    )
    if (sug.category && CATEGORIES.includes(sug.category)) {
      setCategory(sug.category)
    }
    setIsProblemClear(false)
    setClarificationChat([])
    setCurrentAnswers({})
    setBanner({
      type: 'success',
      text: `Saran "${sug.title}" dimuat ke form Kendala Utama.`
    })
  }

  // ==================== STEP 1: IDENTIFY & CLARIFY ====================
  const runIdentify = async (chatToSend) => {
    if (!problem.trim()) {
      setBanner({ type: 'error', text: 'Kendala Utama wajib diisi terlebih dahulu.' })
      return
    }
    setIsLoading(true)
    setBanner(null)
    try {
      const res = await apiCall('/portal/pdca/ai/clarify', {
        method: 'POST',
        body: JSON.stringify({
          problem: problem.trim(),
          context: context.trim(),
          clarification_chat: chatToSend
        })
      })

      if (res.isClear) {
        setIsProblemClear(true)
        setClarificationChat([
          ...chatToSend,
          {
            sender: 'ai',
            content:
              res.message || 'Kendala sudah sangat jelas! Anda bisa lanjut ke tahap Analyze (5 Whys).'
          }
        ])
      } else if (Array.isArray(res.questions) && res.questions.length > 0) {
        setClarificationChat([
          ...chatToSend,
          {
            sender: 'ai',
            content: res.message || 'Mohon lengkapi detail berikut agar masalah tidak ambigu:',
            form: res.questions
          }
        ])
      } else {
        setIsProblemClear(true)
      }
    } catch (err) {
      setBanner({ type: 'error', text: `Gagal melakukan identifikasi: ${err.message}` })
    } finally {
      setIsLoading(false)
    }
  }

  const submitClarificationForm = () => {
    const answerText = Object.entries(currentAnswers)
      .map(([key, val]) => {
        if (key.endsWith('_lainnya')) return null
        if (Array.isArray(val)) {
          const combined = [...val]
          const extra = currentAnswers[`${key}_lainnya`]
          if (extra && String(extra).trim()) combined.push(String(extra).trim())
          if (combined.length === 0) return null
          return `${key}: ${combined.join(', ')}`
        }
        if (!val || !String(val).trim()) return null
        return `${key}: ${String(val).trim()}`
      })
      .filter(Boolean)
      .join('; ')

    if (!answerText) {
      setBanner({ type: 'error', text: 'Mohon isi minimal satu jawaban klarifikasi.' })
      return
    }

    const updatedChat = [...clarificationChat, { sender: 'user', content: answerText }]
    setClarificationChat(updatedChat)
    setCurrentAnswers({})
    runIdentify(updatedChat)
  }

  // ==================== STEP 2: 5 WHYS & RCA ====================
  const getPathContext = useCallback((nodeId, nodes) => {
    const path = []
    let curr = nodes.find((n) => n.id === nodeId)
    while (curr && curr.parentId) {
      const parent = nodes.find((n) => n.id === curr.parentId)
      if (parent) {
        path.unshift({
          question: parent.question,
          answer: curr.question.match(/"(.*?)"/)?.[1] || '...'
        })
        curr = parent
      } else {
        break
      }
    }
    return path
  }, [])

  const fetchWhySuggestionsForNode = useCallback(
    async (nodeId, nodes) => {
      setWhyUIState((prev) => ({
        ...prev,
        [nodeId]: {
          ...(prev[nodeId] || { selected: [], manual: [], input: '', suggestions: [] }),
          loading: true
        }
      }))

      try {
        const node = nodes.find((n) => n.id === nodeId)
        const pathContext = getPathContext(nodeId, nodes)
        const res = await apiCall('/portal/pdca/ai/suggest-why', {
          method: 'POST',
          body: JSON.stringify({
            problem: problem.trim(),
            context: context.trim(),
            level: (node?.level || 1) - 1,
            path_context: pathContext
          })
        })
        setWhyUIState((prev) => ({
          ...prev,
          [nodeId]: {
            ...(prev[nodeId] || { selected: [], manual: [], input: '' }),
            suggestions: Array.isArray(res.suggestions) ? res.suggestions : [],
            loading: false
          }
        }))
      } catch {
        setWhyUIState((prev) => ({
          ...prev,
          [nodeId]: {
            ...(prev[nodeId] || { selected: [], manual: [], input: '', suggestions: [] }),
            loading: false
          }
        }))
      }
    },
    [apiCall, context, getPathContext, problem]
  )

  const handleEnterStep2 = () => {
    setCurrentStep(2)
    if (whyNodes.length === 0) {
      const rootNode = {
        id: 'root',
        level: 1,
        parentId: null,
        question: 'Mengapa kendala utama ini terjadi?',
        answers: [],
        status: 'pending'
      }
      const nextNodes = [rootNode]
      setWhyNodes(nextNodes)
      setWhyUIState({
        root: { suggestions: [], selected: [], manual: [], input: '', loading: true }
      })
      fetchWhySuggestionsForNode('root', nextNodes)
    }
  }

  const generateRootCauseSummary = useCallback(
    async (nodesToAnalyze) => {
      setIsLoading(true)
      setBanner(null)
      try {
        const res = await apiCall('/portal/pdca/ai/analyze-rca', {
          method: 'POST',
          body: JSON.stringify({
            problem: problem.trim(),
            context: context.trim(),
            why_nodes: nodesToAnalyze
          })
        })
        setRcaResult(res.rca_result || '')
      } catch (err) {
        setBanner({ type: 'error', text: `Gagal menyimpulkan akar masalah: ${err.message}` })
      } finally {
        setIsLoading(false)
      }
    },
    [apiCall, context, problem]
  )

  const submitWhyNode = async (nodeId) => {
    const ui = whyUIState[nodeId]
    if (!ui) return
    const finalAnswers = [...ui.selected, ...ui.manual]
    if (finalAnswers.length === 0) {
      setBanner({ type: 'error', text: 'Pilih saran AI atau ketik minimal satu penyebab.' })
      return
    }

    const newNodes = whyNodes.map((n) =>
      n.id === nodeId ? { ...n, answers: finalAnswers, status: 'completed' } : n
    )
    setWhyNodes(newNodes)

    const currentNode = newNodes.find((n) => n.id === nodeId)
    const levelNodes = newNodes.filter((n) => n.level === currentNode.level)
    const allCompleted = levelNodes.every((n) => n.status === 'completed')

    if (allCompleted && currentNode.level < 5) {
      const nextLevelNodes = []
      const newUIState = { ...whyUIState }
      levelNodes.forEach((ln) => {
        ln.answers.forEach((ans, idx) => {
          const newId = `${ln.id}_${idx}`
          nextLevelNodes.push({
            id: newId,
            level: ln.level + 1,
            parentId: ln.id,
            question: `Mengapa "${ans}" terjadi?`,
            answers: [],
            status: 'pending'
          })
          newUIState[newId] = {
            suggestions: [],
            selected: [],
            manual: [],
            input: '',
            loading: true
          }
        })
      })

      const updatedNodes = [...newNodes, ...nextLevelNodes]
      setWhyNodes(updatedNodes)
      setWhyUIState(newUIState)

      nextLevelNodes.forEach((n) => {
        fetchWhySuggestionsForNode(n.id, updatedNodes)
      })
    } else if (allCompleted && currentNode.level === 5) {
      generateRootCauseSummary(newNodes)
    }
  }

  // ==================== STEP 3: PLAN SUGGESTIONS ====================
  const fetchPlanSuggestions = useCallback(async () => {
    if (!rcaResult) return
    setIsLoading(true)
    setBanner(null)
    try {
      const res = await apiCall('/portal/pdca/ai/suggest-plan', {
        method: 'POST',
        body: JSON.stringify({
          problem: problem.trim(),
          context: context.trim(),
          rca_result: rcaResult
        })
      })
      setSuggestedParams(Array.isArray(res.parameters) ? res.parameters : [])
      setSuggestedPlans(Array.isArray(res.actionPlans) ? res.actionPlans : [])
      setHasFetchedSuggestions(true)
    } catch (err) {
      setBanner({ type: 'error', text: `Gagal mengambil saran rencana aksi: ${err.message}` })
    } finally {
      setIsLoading(false)
    }
  }, [apiCall, context, problem, rcaResult])

  const handleEnterStep3 = () => {
    setCurrentStep(3)
    if (rcaResult && !hasFetchedSuggestions) {
      fetchPlanSuggestions()
    }
  }

  const approveParam = (param) => {
    setParameters((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...param }])
    setSuggestedParams((prev) => prev.filter((p) => p.name !== param.name))
  }

  const approvePlan = (plan) => {
    const dt = new Date(mountTs)
    dt.setDate(dt.getDate() + (Number(plan.deadlineDays) || 7))
    const deadlineStr = dt.toISOString().split('T')[0]

    setActionPlans((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        status: 'pending',
        evaluation: '',
        goal: plan.goal,
        pic: plan.pic || 'PIC Terkait',
        deadline: deadlineStr
      }
    ])
    setSuggestedPlans((prev) => prev.filter((p) => p.goal !== plan.goal))
  }

  // ==================== DATABASE SAVE (DRAFT & ACTIVE PLAN) ====================
  const buildProjectPayload = (targetStatus) => ({
    parent_project_id: parentProjectId,
    cycle_number: cycleNumber,
    category,
    problem: problem.trim(),
    context: context.trim() || null,
    is_problem_clear: isProblemClear,
    current_step: currentStep,
    clarification_chat: clarificationChat,
    why_nodes: whyNodes,
    rca_result: rcaResult || null,
    parameters,
    suggested_params: suggestedParams,
    suggested_plans: suggestedPlans,
    has_fetched_suggestions: hasFetchedSuggestions,
    portal_snapshot: portalSummary,
    status: targetStatus,
    created_by: user?.id || null,
    created_by_name: user?.name || null,
    action_plans: actionPlans.map((a) => ({
      goal: a.goal,
      pic: a.pic,
      deadline: a.deadline || null,
      status: a.status || 'pending',
      evaluation: a.evaluation || ''
    }))
  })

  const handleSaveDraft = async () => {
    if (!problem.trim()) {
      setBanner({ type: 'error', text: 'Isi Kendala Utama sebelum menyimpan draft ke database.' })
      return
    }
    setIsSaving(true)
    setBanner(null)
    try {
      const payload = buildProjectPayload('draft')
      const res = projectId
        ? await apiCall(`/portal/pdca/projects/${projectId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          })
        : await apiCall('/portal/pdca/projects', {
            method: 'POST',
            body: JSON.stringify(payload)
          })

      if (res.data?.id) {
        setProjectId(res.data.id)
      }
      await refreshDrafts()
      setBanner({
        type: 'success',
        text: `Draft ${res.data?.code || ''} berhasil disimpan ke database.`
      })
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal menyimpan draft.' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveActivePlan = async () => {
    if (actionPlans.length === 0) {
      setBanner({
        type: 'error',
        text: 'Tambahkan setidaknya satu Rencana Aksi sebelum menyimpan Plan.'
      })
      return
    }
    setIsSaving(true)
    setBanner(null)
    try {
      const payload = buildProjectPayload('active')
      const res = projectId
        ? await apiCall(`/portal/pdca/projects/${projectId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          })
        : await apiCall('/portal/pdca/projects', {
            method: 'POST',
            body: JSON.stringify(payload)
          })

      navigate('/portal/tools/pdca-tracker', {
        state: {
          openProjectId: res.data?.id,
          justSavedCode: res.data?.code
        }
      })
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Gagal menyimpan rencana PDCA.' })
      setIsSaving(false)
    }
  }

  const handleLoadDraft = (draft) => {
    setProjectId(draft.id)
    setParentProjectId(draft.parent_project_id || null)
    setCycleNumber(draft.cycle_number || 1)
    setCategory(draft.category || 'NPS & SSI')
    setProblem(draft.problem || '')
    setContext(draft.context || '')
    setIsProblemClear(Boolean(draft.is_problem_clear))
    setClarificationChat(Array.isArray(draft.clarification_chat) ? draft.clarification_chat : [])
    setWhyNodes(Array.isArray(draft.why_nodes) ? draft.why_nodes : [])
    setWhyUIState({})
    setRcaResult(draft.rca_result || '')
    setParameters(Array.isArray(draft.parameters) ? draft.parameters : [])
    setSuggestedParams(Array.isArray(draft.suggested_params) ? draft.suggested_params : [])
    setSuggestedPlans(Array.isArray(draft.suggested_plans) ? draft.suggested_plans : [])
    setHasFetchedSuggestions(Boolean(draft.has_fetched_suggestions))
    setActionPlans(
      Array.isArray(draft.action_plans)
        ? draft.action_plans.map((a) => ({
            id: a.id || `${Date.now()}-${Math.random()}`,
            goal: a.goal,
            pic: a.pic || '',
            deadline: a.deadline || '',
            status: a.status || 'pending',
            evaluation: a.evaluation || ''
          }))
        : []
    )
    setCurrentStep(Math.max(1, Math.min(3, Number(draft.current_step) || 1)))
    setIsDraftDrawerOpen(false)
    setBanner({ type: 'info', text: `Draft ${draft.code} berhasil dimuat.` })
  }

  const handleStartFresh = () => {
    setProjectId(null)
    setParentProjectId(null)
    setCycleNumber(1)
    setCurrentStep(1)
    setCategory('NPS & SSI')
    setProblem('')
    setContext('')
    setIsProblemClear(false)
    setClarificationChat([])
    setCurrentAnswers({})
    setWhyNodes([])
    setWhyUIState({})
    setRcaResult('')
    setParameters([])
    setActionPlans([])
    setSuggestedParams([])
    setSuggestedPlans([])
    setHasFetchedSuggestions(false)
    setBanner(null)
  }

  const handleDeleteDraftConfirm = async () => {
    if (!draftToDelete) return
    try {
      await apiCall(`/portal/pdca/projects/${draftToDelete.id}`, { method: 'DELETE' })
      if (projectId === draftToDelete.id) {
        setProjectId(null)
      }
      await refreshDrafts()
      setBanner({ type: 'info', text: `Draft ${draftToDelete.code} dihapus.` })
    } catch (err) {
      setBanner({ type: 'error', text: err.message })
    } finally {
      setDraftToDelete(null)
    }
  }

  const steps = [
    { id: 1, title: 'Define', icon: <HiOutlineFlag size={18} aria-hidden="true" /> },
    { id: 2, title: 'Analyze', icon: <HiOutlineCpuChip size={18} aria-hidden="true" /> },
    { id: 3, title: 'Plan', icon: <HiOutlineListBullet size={18} aria-hidden="true" /> }
  ]

  const fillWidthPct = ((currentStep - 1) / (steps.length - 1)) * 100

  return (
    <div className="pdca-page">
      {/* Header */}
      <header className="pdca-header">
        <div className="pdca-header-left">
          <div className="pdca-header-icon">
            <HiOutlineCpuChip size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 className="pdca-title">
              PDCA Generator {cycleNumber > 1 ? `· Siklus #${cycleNumber}` : ''}
            </h2>
            <p className="pdca-subtitle">
              Buat rencana PDCA terarah berbantuan AI berdasarkan kondisi operasional real dealer Sun
              Margahayu.
            </p>
          </div>
        </div>

        <div className="pdca-header-actions">
          <button
            type="button"
            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
            onClick={() => setIsDraftDrawerOpen((prev) => !prev)}
          >
            <HiOutlineDocumentDuplicate size={15} aria-hidden="true" />
            <span>Draft ({drafts.length})</span>
          </button>

          <button
            type="button"
            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
            onClick={handleSaveDraft}
            disabled={isSaving || !problem.trim()}
          >
            <HiOutlineBookmarkSquare size={15} aria-hidden="true" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Draft'}</span>
          </button>

          <button
            type="button"
            className="pdca-btn pdca-btn-secondary pdca-btn-sm"
            onClick={handleStartFresh}
          >
            <HiOutlineArrowPath size={15} aria-hidden="true" />
            <span>Mulai Baru</span>
          </button>

          <Link to="/portal/tools/pdca-tracker" className="pdca-btn pdca-btn-dark pdca-btn-sm">
            <span>Buka PDCA Tracker</span>
            <HiOutlineChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Non-blocking feedback banner */}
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

      {/* Saved Drafts Drawer */}
      {isDraftDrawerOpen && (
        <section className="pdca-drafts-panel" aria-label="Daftar Draft PDCA">
          <div className="pdca-drafts-head">
            <h3>Draft Tersimpan di Database ({drafts.length})</h3>
            <button
              type="button"
              className="pdca-btn pdca-btn-secondary pdca-btn-sm"
              onClick={() => setIsDraftDrawerOpen(false)}
            >
              Tutup
            </button>
          </div>
          {drafts.length === 0 ? (
            <p className="pdca-draft-meta" style={{ margin: 0 }}>
              Belum ada draft tersimpan di database. Klik "Simpan Draft" kapan saja saat menyusun PDCA.
            </p>
          ) : (
            <div className="pdca-drafts-list">
              {drafts.map((d) => (
                <div key={d.id} className="pdca-draft-card">
                  <div className="pdca-draft-card-top">
                    <span className="pdca-draft-code">{d.code}</span>
                    <span className="pdca-badge is-slate">Step {d.current_step || 1}</span>
                  </div>
                  <p className="pdca-draft-title">{d.problem}</p>
                  <span className="pdca-draft-meta">
                    {d.category || 'Umum'} · {new Date(d.updated_at).toLocaleDateString('id-ID')}
                  </span>
                  <div className="pdca-draft-actions">
                    <button
                      type="button"
                      className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleLoadDraft(d)}
                    >
                      Lanjutkan Draft
                    </button>
                    <button
                      type="button"
                      className="pdca-btn pdca-btn-danger-ghost"
                      onClick={() => setDraftToDelete(d)}
                      aria-label={`Hapus draft ${d.code}`}
                    >
                      <HiOutlineTrash size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Stepper */}
      <div className="pdca-stepper-card" aria-label="Tahapan PDCA Generator">
        <div className="pdca-stepper-track">
          <div className="pdca-stepper-line-bg" />
          <div
            className="pdca-stepper-line-fill"
            style={{ width: `calc(${fillWidthPct}% - ${fillWidthPct > 0 ? 72 : 0}px)` }}
          />
          {steps.map((step) => {
            const isDone = currentStep > step.id
            const isActive = currentStep === step.id
            return (
              <div
                key={step.id}
                className={`pdca-step-node ${isDone ? 'is-done' : isActive ? 'is-active' : ''}`}
              >
                <div className="pdca-step-circle">
                  {isDone ? <HiOutlineCheckCircle size={20} aria-hidden="true" /> : step.icon}
                </div>
                <span className="pdca-step-label">{step.title}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <div className="pdca-card">
        {/* ================= STEP 1: DEFINE ================= */}
        {currentStep === 1 && (
          <div>
            <div className="pdca-step-head">
              <h2>1. Identifikasi Kendala (Define)</h2>
              {isProblemClear && (
                <span className="pdca-badge is-green">
                  <HiOutlineCheckCircle size={15} aria-hidden="true" />
                  <span>Masalah Jelas (Clear)</span>
                </span>
              )}
            </div>

            {clarificationChat.length === 0 ? (
              <div className="pdca-form-stack">
                {/* By-Request Problem Suggestions Box */}
                <div className="pdca-suggest-box">
                  <div className="pdca-suggest-head">
                    <div className="pdca-suggest-title-wrap">
                      <h3 className="pdca-suggest-title">
                        <HiOutlineSparkles size={17} aria-hidden="true" />
                        <span>Saran Kendala Spesifik Dealer (By Request)</span>
                      </h3>
                      <p className="pdca-suggest-desc">
                        Klik tombol analisis untuk meminta AI membaca seluruh data operasional portal
                        (NPS, SSI, Booking Servis, Penjualan/Garansi, Leads, dan SDM) secara real-time.
                      </p>
                    </div>

                    {portalSummary && (
                      <div className="pdca-portal-mini-stats">
                        <span className="pdca-portal-stat-pill">
                          NPS: {portalSummary.nps?.nps_score ?? '-'}% ({portalSummary.nps?.scored || 0})
                        </span>
                        <span className="pdca-portal-stat-pill">
                          SSI: {portalSummary.ssi?.avg_ssi ?? '-'}
                        </span>
                        <span className="pdca-portal-stat-pill">
                          Booking: {portalSummary.booking?.total_bookings || 0}
                        </span>
                        <span className="pdca-portal-stat-pill">
                          Sales: {portalSummary.sales?.total_units || 0}
                        </span>
                        <span className="pdca-portal-stat-pill">
                          Leads Baru: {portalSummary.leads_chat?.new_leads || 0}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pdca-focus-row" role="group" aria-label="Filter fokus saran masalah">
                    {FOCUS_AREAS.map((area) => (
                      <button
                        key={area.id}
                        type="button"
                        className={`pdca-focus-btn ${focusArea === area.id ? 'is-active' : ''}`}
                        onClick={() => setFocusArea(area.id)}
                      >
                        {area.label}
                      </button>
                    ))}
                  </div>

                  <div className="pdca-suggest-controls">
                    <input
                      type="text"
                      className="pdca-input"
                      placeholder="Instruksi fokus opsional (misal: fokus keluhan konsumen Xpander atau SSI rendah)..."
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                    />
                    <button
                      type="button"
                      className="pdca-btn pdca-btn-dark"
                      onClick={handleRequestProblemSuggestions}
                      disabled={isSuggestingProblems}
                    >
                      {isSuggestingProblems ? (
                        <>
                          <HiOutlineArrowPath size={16} className="pdca-spin" aria-hidden="true" />
                          <span>Menganalisis Data Portal...</span>
                        </>
                      ) : (
                        <>
                          <HiOutlineSparkles size={16} aria-hidden="true" />
                          <span>Analisis Data Portal & Sarankan Kendala</span>
                        </>
                      )}
                    </button>
                  </div>

                  {problemSuggestions.length > 0 && (
                    <div className="pdca-suggestions-grid">
                      {problemSuggestions.map((sug, idx) => (
                        <div key={`${sug.title}-${idx}`} className="pdca-suggestion-card">
                          <div className="pdca-suggestion-top">
                            <span className="pdca-badge is-blue">{sug.category}</span>
                            <span
                              className={`pdca-badge ${
                                sug.severity === 'high'
                                  ? 'is-red'
                                  : sug.severity === 'medium'
                                    ? 'is-amber'
                                    : 'is-slate'
                              }`}
                            >
                              Prioritas {sug.severity === 'high' ? 'Tinggi' : sug.severity === 'medium' ? 'Sedang' : 'Rendah'}
                            </span>
                          </div>
                          <h4>{sug.title}</h4>
                          <p className="pdca-suggestion-problem">{sug.problem}</p>
                          {sug.data_evidence && (
                            <p className="pdca-suggestion-evidence">{sug.data_evidence}</p>
                          )}
                          <button
                            type="button"
                            className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                            onClick={() => handleUseSuggestion(sug)}
                          >
                            Gunakan Saran Ini
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pdca-field-group">
                  <label htmlFor="pdca-category" className="pdca-label">
                    Area / Kategori Masalah
                  </label>
                  <select
                    id="pdca-category"
                    className="pdca-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pdca-field-group">
                  <label htmlFor="pdca-problem" className="pdca-label">
                    Kendala Utama <span className="pdca-label-req">*</span>
                  </label>
                  <textarea
                    id="pdca-problem"
                    className="pdca-textarea"
                    value={problem}
                    onChange={(e) => {
                      setProblem(e.target.value)
                      setIsProblemClear(false)
                    }}
                    placeholder="Misal: Skor faktor SSI 'Proses Penyerahan' pada bulan lalu turun di bawah target standar 930..."
                  />
                </div>

                <div className="pdca-field-group">
                  <label htmlFor="pdca-context" className="pdca-label">
                    Konteks / Background Tambahan
                  </label>
                  <textarea
                    id="pdca-context"
                    className="pdca-textarea"
                    value={context}
                    onChange={(e) => setContext(e.target.value)}
                    placeholder="Misal: Divisi Sales / Service Advisor Sun Margahayu, periode survei, temuan angka portal, dll..."
                  />
                </div>

                <div className="pdca-inline-add-row">
                  <button
                    type="button"
                    onClick={() => runIdentify([])}
                    disabled={isLoading || !problem.trim()}
                    className="pdca-btn pdca-btn-primary"
                    style={{ flex: 1 }}
                  >
                    {isLoading ? (
                      <>
                        <HiOutlineArrowPath size={17} className="pdca-spin" aria-hidden="true" />
                        <span>Mengidentifikasi...</span>
                      </>
                    ) : (
                      <>
                        <HiOutlineChatBubbleLeftRight size={17} aria-hidden="true" />
                        <span>Mulai Identifikasi & Klarifikasi AI</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="pdca-info-summary">
                  <div>
                    <span className="pdca-info-summary-label">Kendala Utama ({category})</span>
                    <p>{problem}</p>
                  </div>
                  {context && (
                    <div>
                      <span className="pdca-info-summary-label">Konteks Tambahan</span>
                      <p style={{ fontWeight: 400 }}>{context}</p>
                    </div>
                  )}
                </div>

                <div className="pdca-chat-shell">
                  <div className="pdca-chat-stream">
                    {clarificationChat.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`pdca-chat-row ${msg.sender === 'user' ? 'is-user' : 'is-ai'}`}
                      >
                        <div className="pdca-chat-bubble">
                          <p style={{ margin: 0 }}>{msg.content}</p>

                          {msg.form &&
                            !isProblemClear &&
                            idx === clarificationChat.length - 1 && (
                              <div className="pdca-clarify-form">
                                {msg.form.map((q) => (
                                  <div key={q.id} className="pdca-field-group">
                                    <label className="pdca-label">{q.label}</label>
                                    {q.type === 'text' || q.type === 'number' ? (
                                      <input
                                        type="text"
                                        className="pdca-input"
                                        value={currentAnswers[q.label] || ''}
                                        onChange={(e) =>
                                          setCurrentAnswers({
                                            ...currentAnswers,
                                            [q.label]: e.target.value
                                          })
                                        }
                                      />
                                    ) : q.type === 'textarea' ? (
                                      <textarea
                                        className="pdca-textarea"
                                        value={currentAnswers[q.label] || ''}
                                        onChange={(e) =>
                                          setCurrentAnswers({
                                            ...currentAnswers,
                                            [q.label]: e.target.value
                                          })
                                        }
                                      />
                                    ) : q.type === 'multiselect' ? (
                                      <div className="pdca-form-stack" style={{ gap: '8px' }}>
                                        <div className="pdca-chip-wrap">
                                          {(q.options || []).map((opt) => {
                                            const isSelected = (currentAnswers[q.label] || []).includes(opt)
                                            return (
                                              <button
                                                key={opt}
                                                type="button"
                                                onClick={() => {
                                                  const prev = currentAnswers[q.label] || []
                                                  const next = isSelected
                                                    ? prev.filter((x) => x !== opt)
                                                    : [...prev, opt]
                                                  setCurrentAnswers({ ...currentAnswers, [q.label]: next })
                                                }}
                                                className={`pdca-chip-btn ${isSelected ? 'is-selected' : ''}`}
                                              >
                                                {opt}
                                              </button>
                                            )
                                          })}
                                        </div>
                                        <input
                                          type="text"
                                          className="pdca-input"
                                          placeholder="Lainnya... (isi manual jika ada)"
                                          value={currentAnswers[`${q.label}_lainnya`] || ''}
                                          onChange={(e) =>
                                            setCurrentAnswers({
                                              ...currentAnswers,
                                              [`${q.label}_lainnya`]: e.target.value
                                            })
                                          }
                                        />
                                      </div>
                                    ) : null}
                                  </div>
                                ))}

                                <button
                                  type="button"
                                  onClick={submitClarificationForm}
                                  disabled={isLoading}
                                  className="pdca-btn pdca-btn-primary"
                                >
                                  {isLoading ? (
                                    <HiOutlineArrowPath size={16} className="pdca-spin" aria-hidden="true" />
                                  ) : (
                                    <HiOutlinePaperAirplane size={16} aria-hidden="true" />
                                  )}
                                  <span>Kirim Jawaban Klarifikasi</span>
                                </button>
                              </div>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between' }}>
                    <button
                      type="button"
                      className="pdca-btn pdca-btn-secondary pdca-btn-sm"
                      onClick={() => {
                        setClarificationChat([])
                        setIsProblemClear(false)
                      }}
                    >
                      Ubah / Edit Kendala Awal
                    </button>
                    {!isProblemClear && (
                      <button
                        type="button"
                        className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                        onClick={() => setIsProblemClear(true)}
                      >
                        Tandai Sudah Jelas & Siap Analyze
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= STEP 2: ANALYZE (5 WHYS) ================= */}
        {currentStep === 2 && (
          <div className="pdca-form-stack">
            <div className="pdca-step-head">
              <h2>2. Root Cause Analysis (Interactive 5 Whys)</h2>
              {rcaResult && (
                <span className="pdca-badge is-green">
                  <HiOutlineCheckCircle size={15} aria-hidden="true" />
                  <span>RCA Selesai</span>
                </span>
              )}
            </div>

            <div className="pdca-info-summary" style={{ marginBottom: 0 }}>
              <span className="pdca-info-summary-label">Kendala Utama</span>
              <p>{problem}</p>
            </div>

            <div className="pdca-why-list">
              {whyNodes.map((node) => {
                const ui = whyUIState[node.id] || {
                  suggestions: [],
                  selected: [],
                  manual: [],
                  input: '',
                  loading: false
                }
                const isCompleted = node.status === 'completed'

                if (!isCompleted && rcaResult) return null

                return (
                  <div
                    key={node.id}
                    className={`pdca-why-item ${node.level > 1 ? 'is-indented' : ''}`}
                  >
                    <div
                      className={`pdca-why-badge ${isCompleted ? 'is-completed' : 'is-pending'}`}
                    >
                      W{node.level}
                    </div>
                    <div className={`pdca-why-card ${!isCompleted ? 'is-active' : ''}`}>
                      <p className="pdca-why-question">{node.question}</p>

                      {isCompleted ? (
                        <div className="pdca-chip-wrap">
                          {node.answers.map((ans, idx) => (
                            <span key={idx} className="pdca-badge is-blue">
                              {ans}
                            </span>
                          ))}
                        </div>
                      ) : ui.loading ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: '#1d4ed8' }}>
                          <HiOutlineArrowPath size={16} className="pdca-spin" aria-hidden="true" />
                          <span>Merumuskan hipotesis penyebab khusus dealer...</span>
                        </div>
                      ) : (
                        <Fragment>
                          {ui.suggestions.length > 0 && (
                            <div className="pdca-form-stack" style={{ gap: '8px' }}>
                              <p className="pdca-plan-sublabel" style={{ display: 'flex', alignItems: 'center', gap: '4px', margin: 0 }}>
                                <HiOutlineLightBulb size={13} aria-hidden="true" />
                                <span>Saran Penyebab AI (Pilih 1 atau lebih):</span>
                              </p>
                              <div className="pdca-chip-wrap">
                                {ui.suggestions.map((sug, idx) => {
                                  const isSelected = ui.selected.includes(sug)
                                  return (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => {
                                        const nextSelected = isSelected
                                          ? ui.selected.filter((s) => s !== sug)
                                          : [...ui.selected, sug]
                                        setWhyUIState({
                                          ...whyUIState,
                                          [node.id]: { ...ui, selected: nextSelected }
                                        })
                                      }}
                                      className={`pdca-chip-btn ${isSelected ? 'is-selected' : ''}`}
                                    >
                                      {sug}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )}

                          {ui.manual.length > 0 && (
                            <div className="pdca-chip-wrap">
                              {ui.manual.map((m, idx) => (
                                <span key={idx} className="pdca-why-chip-manual">
                                  <span>{m}</span>
                                  <button
                                    type="button"
                                    className="pdca-btn-danger-ghost"
                                    onClick={() =>
                                      setWhyUIState({
                                        ...whyUIState,
                                        [node.id]: {
                                          ...ui,
                                          manual: ui.manual.filter((_, i2) => i2 !== idx)
                                        }
                                      })
                                    }
                                    aria-label="Hapus penyebab manual"
                                  >
                                    <HiOutlineTrash size={14} aria-hidden="true" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="pdca-why-manual-row">
                            <input
                              type="text"
                              className="pdca-input"
                              placeholder="Atau ketik penyebab manual lalu klik Tambah..."
                              value={ui.input}
                              onChange={(e) =>
                                setWhyUIState({
                                  ...whyUIState,
                                  [node.id]: { ...ui, input: e.target.value }
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && ui.input.trim()) {
                                  e.preventDefault()
                                  setWhyUIState({
                                    ...whyUIState,
                                    [node.id]: {
                                      ...ui,
                                      manual: [...ui.manual, ui.input.trim()],
                                      input: ''
                                    }
                                  })
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="pdca-btn pdca-btn-secondary"
                              disabled={!ui.input.trim()}
                              onClick={() => {
                                if (ui.input.trim()) {
                                  setWhyUIState({
                                    ...whyUIState,
                                    [node.id]: {
                                      ...ui,
                                      manual: [...ui.manual, ui.input.trim()],
                                      input: ''
                                    }
                                  })
                                }
                              }}
                            >
                              <HiOutlinePlus size={16} aria-hidden="true" />
                              <span>Tambah</span>
                            </button>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                            <button
                              type="button"
                              onClick={() => submitWhyNode(node.id)}
                              disabled={ui.selected.length === 0 && ui.manual.length === 0}
                              className="pdca-btn pdca-btn-primary pdca-btn-sm"
                            >
                              <span>Kirim Jawaban W{node.level}</span>
                              <HiOutlinePaperAirplane size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </Fragment>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {whyNodes.some((n) => n.status === 'completed' && n.level >= 3) && !rcaResult && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => generateRootCauseSummary(whyNodes)}
                  disabled={isLoading}
                  className="pdca-btn pdca-btn-soft-blue"
                >
                  {isLoading ? (
                    <>
                      <HiOutlineArrowPath size={16} className="pdca-spin" aria-hidden="true" />
                      <span>Merumuskan Kesimpulan Root Cause...</span>
                    </>
                  ) : (
                    <span>Akhiri 5 Whys & Generate Kesimpulan RCA</span>
                  )}
                </button>
              </div>
            )}

            {rcaResult && (
              <div className="pdca-form-stack">
                <div>
                  <h3 className="pdca-rca-title">
                    <HiOutlineListBullet size={18} aria-hidden="true" />
                    <span>Pohon Analisis 5 Whys</span>
                  </h3>
                  <div className="pdca-tree-box">{renderWhyTree(whyNodes)}</div>
                </div>

                <div className="pdca-rca-box">
                  <h3 className="pdca-rca-title" style={{ color: '#065f46' }}>
                    <HiOutlineCheckCircle size={19} aria-hidden="true" />
                    <span>Kesimpulan Root Cause</span>
                  </h3>
                  <PdcaMarkdown content={rcaResult} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= STEP 3: PLAN ================= */}
        {currentStep === 3 && (
          <div className="pdca-form-stack">
            <div className="pdca-step-head">
              <h2>3. Plan (Parameter KPI & Rencana Aksi SMART)</h2>
              <button
                type="button"
                className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                onClick={fetchPlanSuggestions}
                disabled={isLoading}
              >
                <HiOutlineArrowPath
                  size={15}
                  className={isLoading ? 'pdca-spin' : ''}
                  aria-hidden="true"
                />
                <span>{isLoading ? 'Menyusun Saran...' : 'Generate Ulang Saran AI'}</span>
              </button>
            </div>

            <div className="pdca-plan-grid">
              {/* Parameters Column */}
              <div className="pdca-plan-col">
                <h3 className="pdca-plan-col-head">
                  <HiOutlineFlag size={18} aria-hidden="true" />
                  <span>Parameter Kunci (KPI)</span>
                </h3>

                {suggestedParams.length > 0 && (
                  <div>
                    <p className="pdca-plan-sublabel">Saran Parameter AI</p>
                    {suggestedParams.map((p, idx) => (
                      <div key={`${p.name}-${idx}`} className="pdca-item-row">
                        <div>
                          <p className="pdca-item-row-title">{p.name}</p>
                          <p className="pdca-item-row-sub">Target: {p.target}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => approveParam(p)}
                          className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                        >
                          Approve
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <p className="pdca-plan-sublabel">Parameter Terpilih ({parameters.length})</p>
                  {parameters.length === 0 ? (
                    <p className="pdca-draft-meta" style={{ margin: 0 }}>
                      Belum ada parameter KPI dipilih.
                    </p>
                  ) : (
                    parameters.map((p) => (
                      <div key={p.id} className="pdca-item-row">
                        <div>
                          <p className="pdca-item-row-title">{p.name}</p>
                          <p className="pdca-item-row-sub" style={{ color: '#1d4ed8', fontWeight: 700 }}>
                            Target: {p.target}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setParameters(parameters.filter((x) => x.id !== p.id))}
                          className="pdca-btn pdca-btn-danger-ghost"
                          aria-label={`Hapus parameter ${p.name}`}
                        >
                          <HiOutlineTrash size={16} aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="pdca-inline-add-row">
                  <input
                    type="text"
                    placeholder="Nama Parameter"
                    className="pdca-input"
                    style={{ flex: 2, minWidth: '140px' }}
                    value={newParam.name}
                    onChange={(e) => setNewParam({ ...newParam, name: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Target (misal >= 86%)"
                    className="pdca-input"
                    style={{ flex: 1, minWidth: '110px' }}
                    value={newParam.target}
                    onChange={(e) => setNewParam({ ...newParam, target: e.target.value })}
                  />
                  <button
                    type="button"
                    className="pdca-btn pdca-btn-dark"
                    disabled={!newParam.name.trim()}
                    onClick={() => {
                      if (!newParam.name.trim()) return
                      setParameters([
                        ...parameters,
                        { id: `${Date.now()}-${Math.random()}`, ...newParam }
                      ])
                      setNewParam({ name: '', target: '' })
                    }}
                    aria-label="Tambah parameter KPI"
                  >
                    <HiOutlinePlus size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Action Plans Column */}
              <div className="pdca-plan-col">
                <h3 className="pdca-plan-col-head">
                  <HiOutlineListBullet size={18} aria-hidden="true" />
                  <span>Rencana Aksi (SMART)</span>
                </h3>

                {suggestedPlans.length > 0 && (
                  <div>
                    <p className="pdca-plan-sublabel">Saran Aksi AI</p>
                    {suggestedPlans.map((plan, idx) => (
                      <div key={`${plan.goal}-${idx}`} className="pdca-item-row">
                        <div style={{ flex: 1 }}>
                          <p className="pdca-item-row-title">{plan.goal}</p>
                          <p className="pdca-item-row-sub">
                            PIC: {plan.pic} · Est. {plan.deadlineDays || 7} Hari
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => approvePlan(plan)}
                          className="pdca-btn pdca-btn-soft-blue pdca-btn-sm"
                        >
                          Approve
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <p className="pdca-plan-sublabel">Aksi Terpilih ({actionPlans.length})</p>
                  {actionPlans.length === 0 ? (
                    <p className="pdca-draft-meta" style={{ margin: 0 }}>
                      Tambahkan minimal 1 rencana aksi untuk disimpan ke PDCA Tracker.
                    </p>
                  ) : (
                    actionPlans.map((plan) => (
                      <div key={plan.id} className="pdca-item-row">
                        <div>
                          <p className="pdca-item-row-title">{plan.goal}</p>
                          <p className="pdca-item-row-sub">
                            PIC: {plan.pic || '-'} · Deadline: {plan.deadline || '-'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActionPlans(actionPlans.filter((x) => x.id !== plan.id))}
                          className="pdca-btn pdca-btn-danger-ghost"
                          aria-label={`Hapus rencana aksi ${plan.goal}`}
                        >
                          <HiOutlineTrash size={16} aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="pdca-form-stack" style={{ gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Tindakan SMART spesifik..."
                    className="pdca-input"
                    value={newPlan.goal}
                    onChange={(e) => setNewPlan({ ...newPlan, goal: e.target.value })}
                  />
                  <div className="pdca-inline-add-row">
                    <input
                      type="text"
                      placeholder="PIC (Jabatan/Nama)"
                      className="pdca-input"
                      style={{ flex: 1, minWidth: '120px' }}
                      value={newPlan.pic}
                      onChange={(e) => setNewPlan({ ...newPlan, pic: e.target.value })}
                    />
                    <input
                      type="date"
                      className="pdca-input"
                      style={{ flex: 1, minWidth: '130px' }}
                      value={newPlan.deadline}
                      onChange={(e) => setNewPlan({ ...newPlan, deadline: e.target.value })}
                    />
                    <button
                      type="button"
                      className="pdca-btn pdca-btn-dark"
                      disabled={!newPlan.goal.trim()}
                      onClick={() => {
                        if (!newPlan.goal.trim()) return
                        setActionPlans([
                          ...actionPlans,
                          {
                            id: `${Date.now()}-${Math.random()}`,
                            status: 'pending',
                            evaluation: '',
                            ...newPlan
                          }
                        ])
                        setNewPlan({ goal: '', pic: '', deadline: '' })
                      }}
                      aria-label="Tambah rencana aksi"
                    >
                      <HiOutlinePlus size={17} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="pdca-footer-nav">
        <button
          type="button"
          onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
          disabled={currentStep === 1}
          className="pdca-btn pdca-btn-secondary"
          style={currentStep === 1 ? { visibility: 'hidden' } : undefined}
        >
          <HiOutlineChevronLeft size={16} aria-hidden="true" />
          <span>Kembali</span>
        </button>

        {currentStep < steps.length ? (
          <button
            type="button"
            onClick={() => {
              if (currentStep === 1) handleEnterStep2()
              else if (currentStep === 2) handleEnterStep3()
            }}
            disabled={(currentStep === 1 && !isProblemClear) || (currentStep === 2 && !rcaResult)}
            className="pdca-btn pdca-btn-primary"
          >
            <span>Lanjut</span>
            <HiOutlineChevronRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="pdca-btn pdca-btn-success"
            disabled={isSaving || isLoading || actionPlans.length === 0}
            onClick={handleSaveActivePlan}
          >
            {isSaving ? (
              <>
                <HiOutlineArrowPath size={16} className="pdca-spin" aria-hidden="true" />
                <span>Menyimpan ke Database...</span>
              </>
            ) : (
              <>
                <HiOutlineBookmarkSquare size={17} aria-hidden="true" />
                <span>Simpan Plan & Buka Tracker</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Delete Draft ConfirmDialog */}
      <ConfirmDialog
        isOpen={Boolean(draftToDelete)}
        onClose={() => setDraftToDelete(null)}
        onConfirm={handleDeleteDraftConfirm}
        title="Hapus Draft PDCA?"
        message="Draft ini akan dihapus permanen dari database."
        confirmText="Ya, Hapus Draft"
        cancelText="Batal"
        variant="danger"
        itemIdentifier={draftToDelete ? `${draftToDelete.code} — ${draftToDelete.problem}` : null}
      />
    </div>
  )
}
