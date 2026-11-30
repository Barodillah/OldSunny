import { useState, useMemo, useEffect, useRef } from 'react'
import {
  HiOutlineXMark,
  HiOutlineArrowDownTray,
  HiOutlineArrowUpTray,
  HiOutlineExclamationTriangle,
  HiOutlineCheckCircle,
  HiOutlineTrash
} from 'react-icons/hi2'
import { RiFileExcel2Line } from 'react-icons/ri'
import {
  TEMPLATE_CONFIG,
  downloadTemplateExcel,
  readExcelSheetFromBuffer,
  parseExcelSheet,
  stripUploadRowMeta
} from '../../utils/npsSsiHelper.js'

const ACCEPTED_EXTENSIONS_RE = /\.(xlsx|xls|csv)$/i

export default function NpsSsiUploadModal({
  isOpen,
  mode,
  onClose,
  onSubmitRows
}) {
  const [fileName, setFileName] = useState('')
  const [sheetData, setSheetData] = useState(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isReadingFile, setIsReadingFile] = useState(false)
  const [fileError, setFileError] = useState('')
  const [forceTemplateOrder, setForceTemplateOrder] = useState(false)
  const [skipFirstRowWhenForced, setSkipFirstRowWhenForced] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitResult, setSubmitResult] = useState(null)

  const fileInputRef = useRef(null)
  const uploadTriggerRef = useRef(null)
  const cfg = TEMPLATE_CONFIG[mode] || TEMPLATE_CONFIG.nps

  useEffect(() => {
    if (!isOpen) return undefined
    const focusTimer = setTimeout(() => {
      uploadTriggerRef.current?.focus()
    }, 40)
    return () => clearTimeout(focusTimer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isSubmitting, onClose])

  const parsed = useMemo(() => {
    return parseExcelSheet(sheetData, mode, {
      forceTemplateOrder,
      skipFirstRowWhenForced
    })
  }, [sheetData, mode, forceTemplateOrder, skipFirstRowWhenForced])

  if (!isOpen) return null

  const modeLabel = mode === 'ssi' ? 'SSI' : 'NPS'
  const canSubmit =
    !isSubmitting &&
    !isReadingFile &&
    !submitResult &&
    parsed.status === 'parsed' &&
    parsed.validRows.length >= 1 &&
    (parsed.uniqueValidCount || 0) >= 1

  const resetFileState = () => {
    setFileName('')
    setSheetData(null)
    setFileError('')
    setForceTemplateOrder(false)
    setSkipFirstRowWhenForced(false)
    setSubmitError('')
    setSubmitResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const processExcelFile = async (file) => {
    if (!file) return

    setForceTemplateOrder(false)
    setSkipFirstRowWhenForced(false)
    setSubmitError('')
    setSubmitResult(null)
    setFileError('')

    if (!ACCEPTED_EXTENSIONS_RE.test(file.name || '')) {
      setFileName(file.name || '')
      setSheetData(null)
      setFileError('Format berkas tidak didukung. Pilih berkas Excel (.xlsx, .xls) atau .csv.')
      return
    }

    setFileName(file.name)
    setIsReadingFile(true)
    try {
      const buffer = await file.arrayBuffer()
      const extracted = readExcelSheetFromBuffer(buffer)
      setSheetData(extracted)
    } catch {
      setSheetData(null)
      setFileError('Gagal membaca berkas Excel. Pastikan berkas .xlsx, .xls, atau .csv valid dan tidak rusak.')
    } finally {
      setIsReadingFile(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      processExcelFile(file)
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    if (!isDragOver) setIsDragOver(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDragOver(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragOver(false)
    if (isSubmitting || isReadingFile) return
    const file = e.dataTransfer?.files?.[0]
    if (file) {
      processExcelFile(file)
    }
  }

  const handleUseForcedOrder = () => {
    setForceTemplateOrder(true)
    setSkipFirstRowWhenForced(!parsed.firstRowLooksLikeData)
  }

  const handleSave = async () => {
    if (!canSubmit) return
    setIsSubmitting(true)
    setSubmitError('')
    setSubmitResult(null)
    try {
      const payloadRows = stripUploadRowMeta(parsed.validRows)
      const res = await onSubmitRows(payloadRows)
      setSubmitResult({
        inserted: Number(res.inserted || 0),
        skipped_duplicate: Number(res.skipped_duplicate || 0),
        skipped_invalid: Number(res.skipped_invalid || 0),
        client_invalid: parsed.invalidCount,
        errors: Array.isArray(res.errors) ? res.errors : []
      })
    } catch (err) {
      setSubmitError(err?.message || 'Gagal menyimpan data ke server. Periksa koneksi lalu coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="nssi-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nssi-upload-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose()
      }}
    >
      <div className="nssi-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="nssi-modal-head">
          <div>
            <h2 id="nssi-upload-modal-title" className="nssi-modal-title">
              Upload Data {modeLabel} (Excel)
            </h2>
            <p className="nssi-modal-sub">
              Unggah berkas Excel (.xlsx, .xls, atau .csv) berisi data survei {modeLabel}.
            </p>
          </div>
          <button
            type="button"
            className="nssi-icon-btn"
            onClick={() => {
              if (!isSubmitting) onClose()
            }}
            aria-label="Tutup modal upload"
          >
            <HiOutlineXMark size={20} />
          </button>
        </div>

        <div className="nssi-modal-body">
          <div className="nssi-template-strip">
            <div className="nssi-template-info">
              <span className="nssi-template-label">Kolom template ({cfg.headers.length} kolom):</span>
              <code className="nssi-template-cols">{cfg.headers.join(' | ')}</code>
            </div>
            <button
              type="button"
              className="nssi-btn nssi-btn-secondary"
              onClick={() => downloadTemplateExcel(mode)}
            >
              <HiOutlineArrowDownTray size={16} aria-hidden="true" />
              <span>Unduh Template</span>
            </button>
          </div>

          <div className="nssi-field">
            <input
              ref={fileInputRef}
              id="nssi-excel-file-input"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="nssi-sr-only"
              disabled={isSubmitting || isReadingFile}
            />

            {!fileName ? (
              <button
                ref={uploadTriggerRef}
                type="button"
                className={`nssi-dropzone ${isDragOver ? 'is-dragover' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                disabled={isSubmitting || isReadingFile}
              >
                <span className="nssi-dropzone-icon" aria-hidden="true">
                  <RiFileExcel2Line size={24} />
                </span>
                <span className="nssi-dropzone-title">
                  Pilih berkas Excel atau tarik ke area ini
                </span>
                <span className="nssi-dropzone-sub">
                  Mendukung .xlsx, .xls, dan .csv. Kolom dipetakan otomatis berdasar nama header.
                </span>
              </button>
            ) : (
              <div
                className={`nssi-file-selected ${isDragOver ? 'is-dragover' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="nssi-file-selected-info">
                  <span className="nssi-file-selected-icon" aria-hidden="true">
                    <RiFileExcel2Line size={22} />
                  </span>
                  <div className="nssi-file-selected-meta">
                    <span className="nssi-file-selected-name">{fileName}</span>
                    <span className="nssi-file-selected-sub">
                      {isReadingFile
                        ? 'Membaca berkas Excel...'
                        : sheetData?.sheetName
                          ? `Sheet pertama: ${sheetData.sheetName}`
                          : 'Berkas terpilih'}
                    </span>
                  </div>
                </div>
                <div className="nssi-file-selected-actions">
                  <button
                    ref={uploadTriggerRef}
                    type="button"
                    className="nssi-btn nssi-btn-secondary nssi-btn-compact"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting || isReadingFile}
                  >
                    <HiOutlineArrowUpTray size={15} aria-hidden="true" />
                    <span>Ganti Berkas</span>
                  </button>
                  <button
                    type="button"
                    className="nssi-btn nssi-btn-secondary nssi-btn-compact"
                    onClick={resetFileState}
                    disabled={isSubmitting || isReadingFile}
                    aria-label="Hapus berkas terpilih"
                  >
                    <HiOutlineTrash size={15} aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {isReadingFile && (
            <div className="nssi-reading-state" role="status">
              <div className="nssi-spinner" aria-hidden="true" />
              <span>Memproses isi berkas Excel...</span>
            </div>
          )}

          {fileError && (
            <div className="nssi-alert is-error" role="alert">
              <HiOutlineExclamationTriangle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Berkas tidak dapat diproses</p>
                <p className="nssi-alert-text">{fileError}</p>
              </div>
            </div>
          )}

          {!isReadingFile && !fileError && fileName && parsed.status === 'empty' && (
            <div className="nssi-alert is-warning" role="alert">
              <HiOutlineExclamationTriangle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Berkas Excel kosong</p>
                <p className="nssi-alert-text">
                  Sheet pertama tidak memiliki baris data. Periksa berkas Anda atau gunakan template yang disediakan.
                </p>
              </div>
            </div>
          )}

          {parsed.status === 'header_mismatch' && (
            <div className="nssi-alert is-warning" role="alert">
              <HiOutlineExclamationTriangle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Header tidak cocok dengan template</p>
                <p className="nssi-alert-text">{parsed.warningMessage}</p>
                {parsed.canForceOrder && (
                  <div className="nssi-alert-actions">
                    <button
                      type="button"
                      className="nssi-btn nssi-btn-outline-warn"
                      onClick={handleUseForcedOrder}
                    >
                      Tetap gunakan urutan template
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {parsed.status === 'parsed' && parsed.unknownHeaders.length > 0 && (
            <div className="nssi-alert is-warning" role="status">
              <HiOutlineExclamationTriangle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Kolom tidak dikenal diabaikan</p>
                <p className="nssi-alert-text">
                  Kolom berikut tidak termasuk dalam template {modeLabel} dan dilewati:{' '}
                  <strong>{parsed.unknownHeaders.join(', ')}</strong>.
                </p>
              </div>
            </div>
          )}

          {forceTemplateOrder && !parsed.headerMatches && parsed.status === 'parsed' && (
            <div className="nssi-force-bar">
              <span className="nssi-force-note">
                Menggunakan urutan kolom template secara langsung ({cfg.headers.join(' | ')}).
              </span>
              <label className="nssi-checkbox-label">
                <input
                  type="checkbox"
                  checked={skipFirstRowWhenForced}
                  onChange={(e) => setSkipFirstRowWhenForced(e.target.checked)}
                />
                <span>Lewati baris pertama (header)</span>
              </label>
            </div>
          )}

          {parsed.status === 'parsed' && (
            <div className="nssi-preview-panel">
              <div className="nssi-preview-stats">
                <div className="nssi-preview-stat">
                  <span className="nssi-preview-stat-label">Baris terbaca</span>
                  <strong className="nssi-preview-stat-val">{parsed.totalRead}</strong>
                </div>
                <div className="nssi-preview-stat is-valid">
                  <span className="nssi-preview-stat-label">Siap simpan</span>
                  <strong className="nssi-preview-stat-val">{parsed.uniqueValidCount}</strong>
                </div>
                <div className="nssi-preview-stat is-dup">
                  <span className="nssi-preview-stat-label">Duplikat di berkas</span>
                  <strong className="nssi-preview-stat-val">{parsed.duplicateCount}</strong>
                </div>
                <div className="nssi-preview-stat is-invalid">
                  <span className="nssi-preview-stat-label">Invalid</span>
                  <strong className="nssi-preview-stat-val">{parsed.invalidCount}</strong>
                </div>
              </div>

              <p className="nssi-preview-hint">
                Deteksi duplikat di klien memeriksa kecocokan{' '}
                {mode === 'ssi' ? 'Rangka + Survey Date + Faktor' : 'Rangka + Survey Date'} dalam berkas ini.
                Server tetap menjadi penentu akhir terhadap data yang sudah tersimpan di database.
              </p>

              {parsed.totalRead === 0 && (
                <p className="nssi-preview-hint">
                  Header template cocok, tetapi belum ada baris data di bawahnya.
                </p>
              )}

              {parsed.invalidRows.length > 0 && (
                <div className="nssi-invalid-box">
                  <p className="nssi-invalid-title">
                    Daftar baris invalid (maksimal 10 ditampilkan dari {parsed.invalidCount} baris):
                  </p>
                  <ul className="nssi-invalid-list">
                    {parsed.invalidRows.map((errItem) => (
                      <li key={`${errItem.row}-${errItem.rangka}`}>
                        <span className="nssi-invalid-row-num">Baris {errItem.row}</span>
                        <span className="nssi-invalid-row-ref">({errItem.rangka})</span>
                        <span>: {errItem.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {parsed.validRows.length > 0 && (
                <div className="nssi-mini-table-wrap">
                  <p className="nssi-mini-table-caption">
                    Contoh baris valid ({Math.min(5, parsed.validRows.length)} dari {parsed.validRows.length} baris):
                  </p>
                  <div className="nssi-table-scroll">
                    <table className="nssi-mini-table">
                      <thead>
                        <tr>
                          <th>Survey Date</th>
                          <th>Nama</th>
                          <th>Rangka</th>
                          <th>Kendaraan</th>
                          {mode === 'ssi' && <th>Faktor</th>}
                          <th>Score</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.validRows.slice(0, 5).map((r) => (
                          <tr key={`${r._rowNumber}-${r.rangka}`}>
                            <td className="is-mono">{r.survey_date}</td>
                            <td>{r.nama}</td>
                            <td className="is-mono">{r.rangka}</td>
                            <td>{r.kendaraan || '-'}</td>
                            {mode === 'ssi' && <td>{r.faktor || '-'}</td>}
                            <td className="is-mono">{r.score !== null ? r.score : '-'}</td>
                            <td>
                              {r._isDuplicateInFile ? (
                                <span className="nssi-badge is-neutral">Duplikat berkas</span>
                              ) : (
                                <span className="nssi-badge is-green">Valid</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div className="nssi-alert is-error" role="alert">
              <HiOutlineExclamationTriangle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Gagal mengunggah data</p>
                <p className="nssi-alert-text">{submitError}</p>
              </div>
            </div>
          )}

          {submitResult && (
            <div className="nssi-alert is-success" role="status">
              <HiOutlineCheckCircle size={18} className="nssi-alert-icon" aria-hidden="true" />
              <div className="nssi-alert-body">
                <p className="nssi-alert-title">Upload {modeLabel} selesai diproses</p>
                <p className="nssi-alert-text">
                  Tersimpan: <strong>{submitResult.inserted}</strong> baris. Duplikat dilewati:{' '}
                  <strong>{submitResult.skipped_duplicate}</strong>. Invalid dilewati:{' '}
                  <strong>{submitResult.skipped_invalid + submitResult.client_invalid}</strong>.
                </p>
                {submitResult.errors.length > 0 && (
                  <ul className="nssi-invalid-list" style={{ marginTop: '6px' }}>
                    {submitResult.errors.map((e, idx) => (
                      <li key={idx}>
                        Baris {e.row}: {e.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="nssi-modal-foot">
          <button
            type="button"
            className="nssi-btn nssi-btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {submitResult ? 'Selesai' : 'Batal'}
          </button>

          <button
            type="button"
            className="nssi-btn nssi-btn-primary"
            disabled={!canSubmit}
            onClick={handleSave}
          >
            <HiOutlineArrowUpTray size={16} aria-hidden="true" />
            <span>{isSubmitting ? 'Menyimpan...' : `Simpan Data ${modeLabel}`}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
