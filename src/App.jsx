import { useState, useRef } from 'react'
import './App.css'
import Monitor from './Monitor'

const API_BASE = import.meta.env.VITE_API_URL || ''

function App() {
  const [mode, setMode] = useState('upload')  // 'upload' | 'monitor'
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [progress, setProgress] = useState('')
  const [activeTab, setActiveTab] = useState('overview')
  const [dragging, setDragging] = useState(false)
  const [selectedCertType, setSelectedCertType] = useState('')
  const [selectedFunding, setSelectedFunding] = useState('')
  const fileRef = useRef()

  // Top-level mode switcher
  const ModeToggle = () => (
    <div style={{ display: 'flex', gap: 4, background: 'var(--surface2)', borderRadius: 6, padding: 3 }}>
      <button
        onClick={() => setMode('upload')}
        style={{
          padding: '5px 14px', border: 'none', borderRadius: 4, cursor: 'pointer',
          background: mode === 'upload' ? 'var(--accent)' : 'transparent',
          color: mode === 'upload' ? '#fff' : 'var(--text-muted)',
          fontFamily: 'inherit', fontSize: 12, fontWeight: 600,
        }}
      >
        Upload PDF
      </button>
      <button
        onClick={() => setMode('monitor')}
        style={{
          padding: '5px 14px', border: 'none', borderRadius: 4, cursor: 'pointer',
          background: mode === 'monitor' ? 'var(--accent)' : 'transparent',
          color: mode === 'monitor' ? '#fff' : 'var(--text-muted)',
          fontFamily: 'inherit', fontSize: 12, fontWeight: 600,
        }}
      >
        Monitor Cases
      </button>
    </div>
  )

  if (mode === 'monitor') {
    return (
      <div>
        <header className="app-header">
          <h1>IDP Pipeline Dashboard</h1>
          <ModeToggle />
        </header>
        <Monitor apiBase={API_BASE} />
      </div>
    )
  }

  const loadLocalJson = async () => {
    setError(null)
    try {
      const res = await fetch('/extraction_result.json')
      if (!res.ok) throw new Error('File not found in public/')
      const data = await res.json()
      if (!data?.classification) throw new Error('JSON missing classification field')
      setResult(data)
      setActiveTab('overview')
    } catch (e) {
      setError('Failed to load local JSON: ' + e.message)
    }
  }

  const uploadPdf = async (file) => {
    setLoading(true)
    setError(null)
    setProgress('Uploading PDF...')
    setResult(null)

    const form = new FormData()
    form.append('file', file)
    if (selectedCertType) form.append('certification_type', selectedCertType)
    if (selectedFunding) form.append('funding_program', selectedFunding)

    try {
      setProgress(`Processing ${file.name} (OCR + extraction)... This may take several minutes.`)
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 3600000)
      const res = await fetch(`${API_BASE}/pdf/extract`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      if (!res.ok) {
        const text = await res.text()
        throw new Error(`Server ${res.status}: ${text.slice(0, 300)}`)
      }
      const data = await res.json()
      const ext = data?.extraction || data
      if (!ext?.classification) {
        throw new Error('Response missing classification. Check backend logs.')
      }
      setResult(ext)
      setActiveTab('overview')
    } catch (e) {
      const msg = e.name === 'AbortError'
        ? 'Request timed out. The PDF may be too large or the backend is slow.'
        : e.message
      setError(msg)
      setResult(null)
    } finally {
      setLoading(false)
      setProgress('')
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) uploadPdf(file)
  }

  const reset = () => {
    setResult(null)
    setError(null)
    setLoading(false)
    setProgress('')
    setActiveTab('overview')
    setSelectedCertType('')
    setSelectedFunding('')
  }

  // ---- UPLOAD / LOADING SCREEN ----
  if (!result) {
    return (
      <div>
        <header className="app-header">
          <h1>IDP Pipeline Dashboard</h1>
          <ModeToggle />
        </header>

        {loading && (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3, marginBottom: 16 }} />
            <div style={{ color: 'var(--accent)', fontSize: 14 }}>{progress}</div>
          </div>
        )}

        {!loading && (
          <>
            {/* Certification type & funding program selectors */}
            <div className="upload-options">
              <div className="upload-option">
                <label>Certification Type <span style={{ color: 'var(--red)' }}>*</span></label>
                <select value={selectedCertType} onChange={(e) => setSelectedCertType(e.target.value)}>
                  <option value="">-- Select --</option>
                  <option value="MI">MI — Move-In / Initial</option>
                  <option value="AR">AR — Annual Recertification</option>
                  <option value="AR-SC">AR-SC — Annual Recert (Self-Cert)</option>
                  <option value="IR">IR — Interim Recertification</option>
                </select>
              </div>
              <div className="upload-option">
                <label>Funding Program</label>
                <select value={selectedFunding} onChange={(e) => setSelectedFunding(e.target.value)}>
                  <option value="">-- Optional --</option>
                  <option value="HUD">HUD (Section 8, 202, 236)</option>
                  <option value="LIHTC">LIHTC (Tax Credit)</option>
                  <option value="USDA">USDA (Rural Development)</option>
                  <option value="RAD">RAD</option>
                  <option value="Public Housing">Public Housing</option>
                </select>
              </div>
            </div>

            <div
              className={`upload-area ${dragging ? 'dragging' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileRef.current?.click()}
            >
              <input ref={fileRef} type="file" accept=".pdf" onChange={(e) => {
                if (e.target.files[0]) uploadPdf(e.target.files[0])
              }} />
              <button className="upload-btn">Upload PDF</button>
              <p>Drop a certification PDF here or click to browse</p>
              {!selectedCertType && (
                <p style={{ color: 'var(--yellow)', fontSize: 11, marginTop: 4 }}>
                  Select a certification type above for best results
                </p>
              )}
            </div>
            <button
              className="upload-btn"
              onClick={loadLocalJson}
              style={{ background: 'var(--surface2)', marginTop: 8 }}
            >
              Load extraction_result.json (local test)
            </button>
          </>
        )}

        {error && (
          <div style={{ marginTop: 16, padding: 12, background: 'var(--red-dim)', border: '1px solid var(--red)', borderRadius: 6, color: 'var(--red)', fontSize: 12 }}>
            {error}
          </div>
        )}
      </div>
    )
  }

  // ---- RESULTS SCREEN ----
  const data = result
  const pages = data.classification?.pages || []
  const groups = data.document_groups || []
  const hh = data.household_demographics?.houseHold || []
  const ci = data.certification_info || {}
  const prevCert = data.previous_certification || null
  const vi = data.income?.sourceIncome?.verificationIncome || []
  const ps = data.income?.sourceIncome?.payStub || []
  const assets = data.assets?.assetInformation || []
  const calcs = data.income_calculations || []
  const findings = data.findings || []
  const disc = data.questionnaire_disclosures || {}
  const scores = data.field_scores || null
  const certType = (ci.certificationType || '').toUpperCase()

  const cats = {}
  pages.forEach(p => { cats[p.category] = (cats[p.category] || 0) + 1 })

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'classification', label: 'Classification', count: pages.length },
    { id: 'household', label: 'Household', count: hh.length },
    { id: 'income', label: 'Income', count: vi.length + ps.length },
    { id: 'assets', label: 'Assets', count: assets.length },
    { id: 'calcs', label: 'Calculations', count: calcs.length },
    { id: 'findings', label: 'Findings', count: findings.length },
    { id: 'scores', label: 'Scores', count: scores?.total_fields || 0 },
    { id: 'json', label: 'Raw JSON' },
  ]

  return (
    <div>
      <header className="app-header">
        <h1>IDP Pipeline Dashboard</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {certType && <CertTypeBadge type={certType} />}
          <button className="upload-btn" onClick={reset}>New Upload</button>
          <ModeToggle />
        </div>
      </header>

      <div className="tabs">
        {tabs.map(t => (
          <button
            key={t.id}
            className={`tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
            {t.count != null && <span className="badge">{t.count}</span>}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && <OverviewTab ci={ci} cats={cats} pages={pages} hh={hh} findings={findings} disc={disc} scores={scores} certType={certType} prevCert={prevCert} />}
      {activeTab === 'classification' && <ClassificationTab pages={pages} groups={groups} />}
      {activeTab === 'household' && <HouseholdTab hh={hh} certType={certType} />}
      {activeTab === 'income' && <IncomeTab vi={vi} ps={ps} certType={certType} />}
      {activeTab === 'assets' && <AssetsTab assets={assets} certType={certType} />}
      {activeTab === 'calcs' && <CalcsTab calcs={calcs} />}
      {activeTab === 'findings' && <FindingsTab findings={findings} certType={certType} />}
      {activeTab === 'scores' && <ScoresTab scores={scores} />}
      {activeTab === 'json' && <JsonTab data={data} />}
    </div>
  )
}

/* ---- CERT TYPE BADGE ---- */

const CERT_TYPE_INFO = {
  'MI': { label: 'Move-In / Initial', color: '#4f46e5', desc: 'Full verification required. Identity docs, all income/assets from scratch.' },
  'IC': { label: 'Initial Certification', color: '#4f46e5', desc: 'Same as Move-In. Full verification required.' },
  'AR': { label: 'Annual Recertification', color: '#0891b2', desc: 'Full verification. Previous cert exists for comparison.' },
  'AR-SC': { label: 'Annual Recert (Self-Cert)', color: '#d97706', desc: 'TIC is source of truth. No third-party verification required.' },
  'IR': { label: 'Interim Recertification', color: '#7c3aed', desc: 'Triggered by a change. Focus on what changed.' },
}

function CertTypeBadge({ type }) {
  const info = CERT_TYPE_INFO[type] || { label: type, color: '#6b7280', desc: '' }
  return (
    <div style={{
      background: info.color + '18', color: info.color, border: `1px solid ${info.color}44`,
      padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600,
    }} title={info.desc}>
      {info.label}
    </div>
  )
}

/* ---- TAB COMPONENTS ---- */

function OverviewTab({ ci, cats, pages, hh, findings, disc, scores, certType, prevCert }) {
  const flagColor = (f) => f === 'green' ? 'var(--green)' : f === 'yellow' ? 'var(--yellow)' : 'var(--red)'
  const info = CERT_TYPE_INFO[certType]

  return (
    <>
      {/* Cert type banner */}
      {info && (
        <div className="cert-type-banner" style={{ borderLeftColor: info.color }}>
          <strong>{info.label}</strong> &mdash; {info.desc}
        </div>
      )}

      <div className="stats">
        <Stat value={pages.length} label="Total Pages" />
        <Stat value={cats.include || 0} label="Include" />
        <Stat value={cats.compliance || 0} label="Compliance" />
        <Stat value={cats.ignore || 0} label="Ignored" />
        <Stat value={findings.length} label="Findings" />
        <div className="stat">
          <div className="stat-value" style={{ color: ci.complianceStatus === 'Complete' ? 'var(--green)' : 'var(--red)' }}>
            {ci.complianceStatus || 'N/A'}
          </div>
          <div className="stat-label">Compliance</div>
        </div>
        {scores && (
          <div className="stat">
            <div className="stat-value" style={{ color: flagColor(scores.overall_flag) }}>
              {(scores.overall_composite * 100).toFixed(0)}%
            </div>
            <div className="stat-label">Score ({scores.green_fields}G / {scores.yellow_fields}Y / {scores.red_fields}R)</div>
          </div>
        )}
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">Certification Info (Certification_Info__c)</div>
          <div className="panel-body">
            <KeyValueTable data={ci} exclude={['formsPresent', 'missingForms']} />
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            Household Members
            <span className="tag tag-include">{hh.length}</span>
          </div>
          <div className="panel-body">
            {hh.length === 0 && <Empty text="No household members extracted" />}
            {hh.map((m, i) => (
              <div key={i} style={{ marginBottom: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <strong>#{m.householdMemberNumber || '?'} {m.FirstName} {m.LastName}</strong>
                {m.head === 'H' && <span className="tag tag-include" style={{ marginLeft: 6 }}>HEAD</span>}
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
                  SSN: {m.socialSecurityNumber || 'N/A'} | DOB: {m.DOB || 'N/A'} | Disabled: {m.disabled || '?'} | Student: {m.student || '?'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Previous cert comparison — shown for AR, AR-SC, IR */}
      {prevCert && (certType === 'AR' || certType === 'AR-SC' || certType === 'IR') && (
        <PreviousCertPanel prevCert={prevCert} currentCi={ci} certType={certType} />
      )}

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">Questionnaire Disclosures</div>
          <div className="panel-body">
            <DisclosureList disc={disc} />
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            Top Findings
            <span className="tag tag-yellow">{findings.length}</span>
          </div>
          <div className="panel-body">
            {findings.length === 0 && <Empty text="No findings" />}
            {findings.slice(0, 5).map((f, i) => (
              <Finding key={i} text={f} />
            ))}
            {findings.length > 5 && (
              <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>
                ...and {findings.length - 5} more (see Findings tab)
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function PreviousCertPanel({ prevCert, currentCi, certType }) {
  const delta = (curr, prev) => {
    const c = parseFloat((curr || '0').replace(',', ''))
    const p = parseFloat((prev || '0').replace(',', ''))
    if (!c || !p || c === p) return null
    const diff = c - p
    return { diff, pct: ((diff / p) * 100).toFixed(1), direction: diff > 0 ? 'increase' : 'decrease' }
  }

  const incomeDelta = delta(currentCi.householdIncome, prevCert.householdIncome)
  const rentDelta = delta(currentCi.tenantRent, prevCert.tenantRent)

  return (
    <div className="panel" style={{ borderLeft: '3px solid var(--accent)' }}>
      <div className="panel-header">
        Previous Certification Comparison
        <span className="tag" style={{ background: '#7c3aed22', color: '#7c3aed' }}>
          {certType === 'IR' ? 'IR Delta' : 'Year-over-Year'}
        </span>
      </div>
      <div className="panel-body">
        <table className="data-table">
          <thead>
            <tr><th>Field</th><th>Previous</th><th>Current</th><th>Change</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>Effective Date</td>
              <td>{prevCert.effectiveDate || '-'}</td>
              <td>{currentCi.effectiveDate || '-'}</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Household Income</td>
              <td>{prevCert.householdIncome ? `$${Number(prevCert.householdIncome).toLocaleString()}` : '-'}</td>
              <td>{currentCi.householdIncome ? `$${Number(currentCi.householdIncome).toLocaleString()}` : '-'}</td>
              <td>{incomeDelta ? (
                <span style={{ color: incomeDelta.diff > 0 ? 'var(--red)' : 'var(--green)', fontWeight: 600 }}>
                  {incomeDelta.diff > 0 ? '+' : ''}{`$${Number(incomeDelta.diff.toFixed(2)).toLocaleString()}`} ({incomeDelta.pct}%)
                </span>
              ) : '-'}</td>
            </tr>
            <tr>
              <td>Tenant Rent</td>
              <td>{prevCert.tenantRent ? `$${prevCert.tenantRent}` : '-'}</td>
              <td>{currentCi.tenantRent ? `$${currentCi.tenantRent}` : '-'}</td>
              <td>{rentDelta ? (
                <span style={{ color: rentDelta.diff > 0 ? 'var(--red)' : 'var(--green)', fontWeight: 600 }}>
                  {rentDelta.diff > 0 ? '+' : ''}${rentDelta.diff.toFixed(2)} ({rentDelta.pct}%)
                </span>
              ) : '-'}</td>
            </tr>
            <tr>
              <td>Gross Rent</td>
              <td>{prevCert.grossRent ? `$${prevCert.grossRent}` : '-'}</td>
              <td>{currentCi.grossRent ? `$${currentCi.grossRent}` : '-'}</td>
              <td>-</td>
            </tr>
          </tbody>
        </table>

        {prevCert.income_by_source && prevCert.income_by_source.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
              PREVIOUS CERT INCOME BY SOURCE
            </div>
            {prevCert.income_by_source.map((s, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{s.sourceName || s.incomeType || s.memberName || 'Unknown'}</span>
                <span style={{ fontWeight: 600 }}>{s.annualAmount ? `$${Number(s.annualAmount).toLocaleString()}` : '-'}</span>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
          Source pages: {prevCert.source_pages?.join(', ') || 'N/A'}
        </div>
      </div>
    </div>
  )
}

function ClassificationTab({ pages, groups }) {
  return (
    <div className="grid-2">
      <div className="panel">
        <div className="panel-header">Page Classification <span className="badge">{pages.length}</span></div>
        <div className="panel-body">
          <table className="data-table">
            <thead><tr><th>Page</th><th>Type</th><th>Category</th><th>Conf</th><th>Person</th></tr></thead>
            <tbody>
              {pages.map(p => (
                <tr key={p.page}>
                  <td>{p.page}</td>
                  <td>{p.document_type}</td>
                  <td><CategoryTag value={p.category} /></td>
                  <td>{(p.confidence * 100).toFixed(0)}%</td>
                  <td style={{ color: 'var(--text-muted)' }}>{p.person_name || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel">
        <div className="panel-header">Document Groups <span className="badge">{groups.length}</span></div>
        <div className="panel-body">
          <table className="data-table">
            <thead><tr><th>Pages</th><th>Type</th><th>Category</th><th>Person</th><th>Notes</th></tr></thead>
            <tbody>
              {groups.map((g, i) => (
                <tr key={i}>
                  <td>{g.page_range}</td>
                  <td>{g.document_type}</td>
                  <td><CategoryTag value={g.category} /></td>
                  <td>{g.person_name || '-'}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 11 }}>{g.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function HouseholdTab({ hh, certType }) {
  return (
    <div className="panel">
      <div className="panel-header">
        Household Members (Household_Member_Cert__c)
        {certType === 'MI' && <span className="tag" style={{ background: '#4f46e522', color: '#4f46e5' }}>MI: Verify DOB/SSN against birth cert & SS card</span>}
      </div>
      <div className="panel-body">
        {hh.length === 0 ? <Empty text="No household members" /> : (
          <table className="data-table">
            <thead>
              <tr><th>#</th><th>First Name</th><th>Middle</th><th>Last Name</th><th>SSN</th><th>DOB</th><th>Head</th><th>Disabled</th><th>Student</th></tr>
            </thead>
            <tbody>
              {hh.map((m, i) => (
                <tr key={i}>
                  <td>{m.householdMemberNumber || '-'}</td>
                  <td>{m.FirstName || '-'}</td>
                  <td>{m.MiddleName || '-'}</td>
                  <td>{m.LastName || '-'}</td>
                  <td>{m.socialSecurityNumber || '-'}</td>
                  <td>{m.DOB || '-'}</td>
                  <td>{m.head || '-'}</td>
                  <td>{m.disabled || '-'}</td>
                  <td>{m.student || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function IncomeTab({ vi, ps, certType }) {
  return (
    <>
      {certType === 'AR-SC' && (
        <div className="cert-type-banner" style={{ borderLeftColor: '#d97706' }}>
          <strong>AR-SC:</strong> TIC is source of truth. Self-declared amounts from TIC are primary. Third-party verification not required.
        </div>
      )}

      <div className="panel">
        <div className="panel-header">Verification of Income (Verification_of_Employment__c) <span className="badge">{vi.length}</span></div>
        <div className="panel-body" style={{ overflowX: 'auto' }}>
          {vi.length === 0 ? <Empty text="No verification income records" /> : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Source</th><th>Member</th><th>Type</th><th>VOI Type</th>
                  <th>Rate</th><th>Freq</th><th>Hours</th>
                  <th>OT Rate</th><th>OT Freq</th>
                  <th>YTD</th><th>YTD Start</th><th>YTD End</th>
                  <th>Status</th><th>Hire Date</th><th>Term Date</th>
                  <th>Date Recv</th>
                  <th>Self Decl</th><th>Self Source</th>
                </tr>
              </thead>
              <tbody>
                {vi.map((v, i) => (
                  <tr key={i}>
                    <td>{v.sourceName || '-'}</td>
                    <td>{v.memberName || '-'}</td>
                    <td>{v.incomeType || '-'}</td>
                    <td>{v.type_of_VOI || '-'}</td>
                    <td>{v.rateOfPay ? `$${v.rateOfPay}` : '-'}</td>
                    <td>{v.frequencyOfPay || '-'}</td>
                    <td>{v.hoursPerPayPeriod || '-'}</td>
                    <td>{v.overtimeRate ? `$${v.overtimeRate}` : '-'}</td>
                    <td>{v.overtimeFrequency || '-'}</td>
                    <td>{v.ytdAmount ? `$${v.ytdAmount}` : '-'}</td>
                    <td>{v.ytdStartDate || '-'}</td>
                    <td>{v.ytdEndDate || '-'}</td>
                    <td>{v.employmentStatus || '-'}</td>
                    <td>{v.hireDate || '-'}</td>
                    <td>{v.terminationDate || '-'}</td>
                    <td>{v.dateReceived || '-'}</td>
                    <td>{v.selfDeclaredAmount ? `$${v.selfDeclaredAmount}` : '-'}</td>
                    <td>{v.selfDeclaredSource || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">Pay Stubs (Paystub__c) <span className="badge">{ps.length}</span></div>
        <div className="panel-body">
          {ps.length === 0 ? <Empty text="No pay stubs" /> : (
            <table className="data-table">
              <thead><tr><th>Source</th><th>Member</th><th>SSN</th><th>Gross Pay</th><th>Pay Date</th><th>Interval</th></tr></thead>
              <tbody>
                {ps.map((p, i) => (
                  <tr key={i}>
                    <td>{p.sourceName || '-'}</td>
                    <td>{p.memberName || '-'}</td>
                    <td>{p.socialSecurityNumber || '-'}</td>
                    <td>{p.grossPay ? `$${p.grossPay}` : '-'}</td>
                    <td>{p.payDate || '-'}</td>
                    <td>{p.payInterval || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  )
}

function AssetsTab({ assets, certType }) {
  const bankStatements = []
  assets.forEach(a => {
    if (a.bankStatment && a.bankStatment.length > 0) {
      a.bankStatment.forEach(bs => bankStatements.push({ ...bs, _owner: a.assetOwner, _source: a.sourceName }))
    }
  })

  return (
    <>
      {certType === 'AR-SC' && (
        <div className="cert-type-banner" style={{ borderLeftColor: '#d97706' }}>
          <strong>AR-SC:</strong> TIC asset values are self-declared amounts. Bank verification not required.
        </div>
      )}

      <div className="panel">
        <div className="panel-header">Asset Worksheets <span className="badge">{assets.length}</span></div>
        <div className="panel-body" style={{ overflowX: 'auto' }}>
          {assets.length === 0 ? <Empty text="No assets extracted" /> : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Doc Type</th><th>Acct Type</th><th>Owner</th><th>Source</th><th>Acct #</th>
                  <th>Balance</th><th>Avg 6-Mo</th>
                  <th>Income</th><th>Interest</th><th>Ownership %</th>
                  <th>Self-Declared</th><th>Self Source</th>
                  <th>Date Recv</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((a, i) => (
                  <tr key={i}>
                    <td style={{ fontSize: 11 }}>{a.documentType || '-'}</td>
                    <td>{a.accountType || '-'}</td>
                    <td>{a.assetOwner || '-'}</td>
                    <td>{a.sourceName || '-'}</td>
                    <td>{a.accountNumber || '-'}</td>
                    <td>{a.currentBalance ? `$${a.currentBalance}` : '-'}</td>
                    <td>{a.averageSixMonthBalance ? `$${a.averageSixMonthBalance}` : '-'}</td>
                    <td>{a.incomeAmount ? `$${a.incomeAmount}` : '-'}</td>
                    <td>{a.interestType || '-'}</td>
                    <td>{a.percentageOfOwnership || '-'}</td>
                    <td>{a.selfDeclaredAmount ? `$${a.selfDeclaredAmount}` : '-'}</td>
                    <td>{a.selfDeclaredSource || '-'}</td>
                    <td>{a.dateReceived || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {bankStatements.length > 0 && (
        <div className="panel">
          <div className="panel-header">Bank Statements (Bank_Statement__c) <span className="badge">{bankStatements.length}</span></div>
          <div className="panel-body" style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Owner</th><th>Source</th><th>Acct #</th><th>Stmt Date</th><th>Balance</th>
                  <th>Income</th><th>Income Fixed</th><th>Income From Asset</th>
                  <th>Interest Rate</th><th>Ownership %</th>
                  <th>RE Market Value</th><th>Mortgage Bal</th><th>Closing Costs</th>
                </tr>
              </thead>
              <tbody>
                {bankStatements.map((bs, i) => (
                  <tr key={i}>
                    <td>{bs._owner || '-'}</td>
                    <td>{bs._source || '-'}</td>
                    <td>{bs.accountNumber || '-'}</td>
                    <td>{bs.statementDate || '-'}</td>
                    <td>{bs.balance ? `$${bs.balance}` : '-'}</td>
                    <td>{bs.income ? `$${bs.income}` : '-'}</td>
                    <td>{bs.incomeFixedValue ? `$${bs.incomeFixedValue}` : '-'}</td>
                    <td>{bs.incomeFromAsset ? `$${bs.incomeFromAsset}` : '-'}</td>
                    <td>{bs.interestRate || '-'}</td>
                    <td>{bs.percentageOfOwnership || '-'}</td>
                    <td>{bs.realEstateCurrentMarketValue ? `$${bs.realEstateCurrentMarketValue}` : '-'}</td>
                    <td>{bs.currentMortgageBalance ? `$${bs.currentMortgageBalance}` : '-'}</td>
                    <td>{bs.totalClosingCosts ? `$${bs.totalClosingCosts}` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}

function CalcsTab({ calcs }) {
  // Group by member+source for cleaner display
  const grouped = {}
  calcs.forEach(c => {
    const key = `${c.memberName || 'Unknown'} | ${c.sourceName || 'Unknown'}`
    if (!grouped[key]) grouped[key] = []
    grouped[key].push(c)
  })

  return (
    <div className="panel">
      <div className="panel-header">Income Calculations (4 methods per source) <span className="badge">{calcs.length}</span></div>
      <div className="panel-body">
        {calcs.length === 0 ? <Empty text="No income calculations" /> : (
          Object.entries(grouped).map(([key, items]) => (
            <div key={key} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--accent)' }}>{key}</div>
              <table className="data-table">
                <thead><tr><th>Method</th><th>Annual Income</th><th>Details</th></tr></thead>
                <tbody>
                  {items.map((c, i) => (
                    <tr key={i}>
                      <td><span className="tag tag-include">{c.method}</span></td>
                      <td style={{ fontWeight: 600 }}>{c.annualIncome ? `$${Number(c.annualIncome).toLocaleString()}` : '-'}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 11 }}>{c.details || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function FindingsTab({ findings, certType }) {
  // Categorize findings
  const critical = findings.filter(f => /missing|not found|not signed|resubmission|delete/i.test(f))
  const warnings = findings.filter(f => /\[YELLOW\]|discrepancy|verify|mismatch/i.test(f))
  const errors = findings.filter(f => /\[RED\]|bug \d|erroneous/i.test(f))
  const info = findings.filter(f => !critical.includes(f) && !warnings.includes(f) && !errors.includes(f))

  return (
    <>
      {certType && (
        <div className="cert-type-banner" style={{ borderLeftColor: (CERT_TYPE_INFO[certType]?.color || '#6b7280') }}>
          <strong>{certType}:</strong> Findings are scoped to {CERT_TYPE_INFO[certType]?.label || certType} requirements.
          {certType === 'AR-SC' && ' Third-party verification findings may not apply.'}
          {certType === 'IR' && ' Focus on findings related to the change that triggered the interim.'}
        </div>
      )}

      {critical.length > 0 && (
        <div className="panel">
          <div className="panel-header" style={{ background: 'var(--red-dim)' }}>
            Critical (Missing/Unsigned) <span className="badge">{critical.length}</span>
          </div>
          <div className="panel-body">
            {critical.map((f, i) => <Finding key={i} index={i + 1} text={f} />)}
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            Errors (Red Flags / Bugs) <span className="badge">{errors.length}</span>
          </div>
          <div className="panel-body">
            {errors.map((f, i) => <Finding key={i} text={f} />)}
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            Warnings (Verify) <span className="badge">{warnings.length}</span>
          </div>
          <div className="panel-body">
            {warnings.map((f, i) => <Finding key={i} text={f} />)}
          </div>
        </div>
      )}

      {info.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            Informational <span className="badge">{info.length}</span>
          </div>
          <div className="panel-body">
            {info.map((f, i) => <Finding key={i} text={f} />)}
          </div>
        </div>
      )}

      {findings.length === 0 && <Empty text="No findings" />}
    </>
  )
}

function ScoresTab({ scores }) {
  if (!scores) return <Empty text="No field scores available (run pipeline to generate)" />

  const records = scores.records || []
  const flagColor = (f) => f === 'green' ? 'var(--green)' : f === 'yellow' ? 'var(--yellow)' : 'var(--red)'

  return (
    <>
      <div className="stats">
        <Stat value={`${(scores.overall_composite * 100).toFixed(0)}%`} label="Overall Score" />
        <div className="stat">
          <div className="stat-value" style={{ color: flagColor(scores.overall_flag) }}>
            {scores.overall_flag?.toUpperCase()}
          </div>
          <div className="stat-label">Overall Flag</div>
        </div>
        <Stat value={scores.green_fields || 0} label="Green" />
        <Stat value={scores.yellow_fields || 0} label="Yellow" />
        <Stat value={scores.red_fields || 0} label="Red" />
        <Stat value={scores.total_fields || 0} label="Total" />
      </div>

      {scores.total_fields > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ width: `${(scores.green_fields / scores.total_fields) * 100}%`, background: 'var(--green)' }} />
            <div style={{ width: `${(scores.yellow_fields / scores.total_fields) * 100}%`, background: 'var(--yellow)' }} />
            <div style={{ width: `${(scores.red_fields / scores.total_fields) * 100}%`, background: 'var(--red)' }} />
          </div>
        </div>
      )}

      {records.map((card, ci) => (
        <div key={ci} className="panel" style={{ marginBottom: 12 }}>
          <div className="panel-header">
            <span>
              <span className="tag" style={{ background: flagColor(card.flag) + '22', color: flagColor(card.flag), marginRight: 8 }}>
                {card.flag?.toUpperCase()}
              </span>
              <strong>{card.record_label || card.record_type}</strong>
              <span style={{ color: 'var(--text-muted)', marginLeft: 8, fontSize: 11 }}>
                ({card.record_type}) {(card.composite * 100).toFixed(0)}%
              </span>
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {card.fields?.filter(f => f.flag !== 'green').length || 0} flagged
            </span>
          </div>
          <div className="panel-body" style={{ padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr><th>Field</th><th>Value</th><th>Score</th><th>Flag</th><th>Stages</th><th>Message</th></tr>
              </thead>
              <tbody>
                {(card.fields || []).map((f, fi) => (
                  <tr key={fi} style={f.flag !== 'green' ? { background: f.flag === 'red' ? 'var(--red-dim)' : 'var(--yellow-dim)' } : {}}>
                    <td style={{ fontWeight: 500 }}>{f.field_name}</td>
                    <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.value || <span style={{ color: 'var(--text-muted)' }}>null</span>}
                    </td>
                    <td style={{ fontWeight: 600 }}>{(f.composite * 100).toFixed(0)}%</td>
                    <td>
                      <span className="tag" style={{ background: flagColor(f.flag) + '22', color: flagColor(f.flag) }}>
                        {f.flag}
                      </span>
                    </td>
                    <td style={{ fontSize: 11 }}>
                      {(f.stages || []).map((s, si) => (
                        <span key={si} style={{ marginRight: 6 }}>
                          <span style={{ color: 'var(--text-muted)' }}>{s.stage}:</span>{' '}
                          <span style={{ color: s.score >= 0.8 ? 'var(--green)' : s.score >= 0.5 ? 'var(--yellow)' : 'var(--red)' }}>
                            {(s.score * 100).toFixed(0)}%
                          </span>
                        </span>
                      ))}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 11, maxWidth: 250 }}>
                      {f.flag_message || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </>
  )
}

function JsonTab({ data }) {
  return (
    <div className="panel">
      <div className="panel-header">Raw Extraction Result</div>
      <div className="panel-body">
        <pre className="json-view">{JSON.stringify(data, null, 2)}</pre>
      </div>
    </div>
  )
}

/* ---- SHARED COMPONENTS ---- */

function Stat({ value, label }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

function CategoryTag({ value }) {
  return <span className={`tag tag-${value}`}>{value}</span>
}

function Finding({ text, index }) {
  // Honor explicit severity tags first — substring heuristics only fire
  // for untagged findings so that "[YELLOW] ... Not found ..." stays yellow.
  const hasYellowTag = /\[YELLOW\]/.test(text)
  const hasRedTag = /\[RED\]/.test(text)
  let severity
  if (hasRedTag) severity = 'red'
  else if (hasYellowTag) severity = 'yellow'
  else if (/missing|not found|not signed|resubmission|delete|bug \d/i.test(text)) severity = 'red'
  else severity = 'info'

  // Base .finding class is yellow by default; .finding-missing overrides to red.
  const cls = severity === 'red' ? 'finding finding-missing' : 'finding'
  return (
    <div className={cls}>
      {index != null && <strong style={{ marginRight: 6 }}>#{index}</strong>}
      {text}
    </div>
  )
}

function Empty({ text }) {
  return <div style={{ color: 'var(--text-muted)', padding: '12px 0', textAlign: 'center' }}>{text}</div>
}

function KeyValueTable({ data, exclude = [] }) {
  const entries = Object.entries(data || {}).filter(
    ([k, v]) => v != null && !exclude.includes(k) && !Array.isArray(v) && String(v).length < 80
  )
  if (entries.length === 0) return <Empty text="No data" />
  return (
    <table className="data-table">
      <tbody>
        {entries.map(([k, v]) => (
          <tr key={k}>
            <td style={{ color: 'var(--text-muted)', width: '45%' }}>{k}</td>
            <td>{String(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DisclosureList({ disc }) {
  const entries = Object.entries(disc || {}).filter(
    ([, v]) => v != null && !(Array.isArray(v) && v.length === 0)
  )
  if (entries.length === 0) return <Empty text="No disclosures extracted" />
  return entries.map(([k, v]) => (
    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
      <span style={{ color: 'var(--text-muted)' }}>{k}</span>
      <span style={{ color: v === true ? 'var(--green)' : v === false ? 'var(--red)' : 'var(--text)' }}>
        {Array.isArray(v) ? v.join(', ') : String(v)}
      </span>
    </div>
  ))
}

export default App
