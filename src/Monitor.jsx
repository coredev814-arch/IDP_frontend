import { useCallback, useEffect, useMemo, useState } from 'react'

const IN_FLIGHT_STATES = new Set([
  'pending', 'extracting', 'extracted', 'comparing',
])
const TERMINAL_STATES = new Set([
  'done', 'extraction_failed', 'comparison_failed', 'mulesoft_timeout',
])

const STATE_COLORS = {
  pending: { bg: 'var(--surface2)', fg: 'var(--text-muted)' },
  extracting: { bg: 'var(--yellow-dim)', fg: 'var(--yellow)' },
  extracted: { bg: 'var(--yellow-dim)', fg: 'var(--yellow)' },
  comparing: { bg: 'var(--yellow-dim)', fg: 'var(--yellow)' },
  done: { bg: 'var(--green-dim)', fg: 'var(--green)' },
  extraction_failed: { bg: 'var(--red-dim)', fg: 'var(--red)' },
  comparison_failed: { bg: 'var(--red-dim)', fg: 'var(--red)' },
  mulesoft_timeout: { bg: 'var(--red-dim)', fg: 'var(--red)' },
}

function fmtRelative(epochSecs) {
  if (!epochSecs) return '-'
  const d = new Date(epochSecs * 1000)
  const secs = Math.round((Date.now() - d.getTime()) / 1000)
  if (secs < 60) return `${secs}s ago`
  if (secs < 3600) return `${Math.round(secs / 60)}m ago`
  if (secs < 86400) return `${Math.round(secs / 3600)}h ago`
  return d.toLocaleString()
}

function confidenceFlag(c) {
  if (c == null) return { label: '—', color: 'var(--text-muted)' }
  if (c >= 0.8) return { label: `${Math.round(c * 100)}%`, color: 'var(--green)' }
  if (c >= 0.5) return { label: `${Math.round(c * 100)}%`, color: 'var(--yellow)' }
  return { label: `${Math.round(c * 100)}%`, color: 'var(--red)' }
}

function StateBadge({ state }) {
  const c = STATE_COLORS[state] || { bg: 'var(--surface2)', fg: 'var(--text-muted)' }
  return (
    <span
      className="tag"
      style={{ background: c.bg, color: c.fg }}
      title={state}
    >
      {state || 'unknown'}
    </span>
  )
}

function ConfidenceBadge({ value }) {
  const flag = confidenceFlag(value)
  return (
    <span
      className="tag"
      style={{ background: flag.color + '22', color: flag.color, fontWeight: 600 }}
    >
      {flag.label}
    </span>
  )
}

/* ============================================================
 * Monitor — top-level component
 * ============================================================ */
export default function Monitor({ apiBase }) {
  const [selectedCaseId, setSelectedCaseId] = useState(null)

  if (selectedCaseId) {
    return (
      <CaseDetail
        apiBase={apiBase}
        caseId={selectedCaseId}
        onBack={() => setSelectedCaseId(null)}
      />
    )
  }

  return <CasesList apiBase={apiBase} onSelectCase={setSelectedCaseId} />
}

/* ============================================================
 * List view — table of cases with auto-refresh
 * ============================================================ */
function CasesList({ apiBase, onSelectCase }) {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [stateFilter, setStateFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [offset, setOffset] = useState(0)
  const limit = 50

  const fetchCases = useCallback(async () => {
    setError(null)
    try {
      const params = new URLSearchParams({ limit, offset })
      if (stateFilter) params.set('state', stateFilter)
      const res = await fetch(`${apiBase}/audit/cases?${params.toString()}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setItems(data.items || [])
      setTotal(data.total || 0)
    } catch (e) {
      setError('Failed to load cases: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [apiBase, stateFilter, offset])

  useEffect(() => {
    setLoading(true)
    fetchCases()
  }, [fetchCases])

  // Auto-refresh every 30s if any case is in-flight
  const hasInFlight = useMemo(
    () => items.some(it => IN_FLIGHT_STATES.has(it.state)),
    [items],
  )
  useEffect(() => {
    if (!hasInFlight) return
    const id = setInterval(fetchCases, 30000)
    return () => clearInterval(id)
  }, [hasInFlight, fetchCases])

  const stateOptions = [
    '', 'pending', 'extracting', 'extracted', 'comparing', 'done',
    'extraction_failed', 'comparison_failed', 'mulesoft_timeout',
  ]

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="upload-option" style={{ minWidth: 200 }}>
          <label>State Filter</label>
          <select
            value={stateFilter}
            onChange={(e) => { setOffset(0); setStateFilter(e.target.value) }}
          >
            {stateOptions.map(s => (
              <option key={s} value={s}>{s || '— All —'}</option>
            ))}
          </select>
        </div>
        <button
          className="upload-btn"
          onClick={() => { setLoading(true); fetchCases() }}
          disabled={loading}
        >
          {loading ? <><span className="spinner" />Refreshing</> : 'Refresh'}
        </button>
        <div style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 12 }}>
          {total} case{total === 1 ? '' : 's'}
          {hasInFlight && <span style={{ marginLeft: 8, color: 'var(--yellow)' }}>• auto-refreshing</span>}
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 12, padding: 12, background: 'var(--red-dim)', border: '1px solid var(--red)', borderRadius: 6, color: 'var(--red)', fontSize: 12 }}>
          {error}
        </div>
      )}

      <div className="panel">
        <div className="panel-header">Cases <span className="badge">{items.length}</span></div>
        <div className="panel-body" style={{ padding: 0, maxHeight: 'none' }}>
          {items.length === 0 && !loading ? (
            <div style={{ color: 'var(--text-muted)', padding: 24, textAlign: 'center' }}>
              No cases found.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Case #</th>
                  <th>Cert</th>
                  <th>Funding</th>
                  <th>State</th>
                  <th>Confidence</th>
                  <th>Created</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {items.map(it => (
                  <tr
                    key={it.case_id}
                    onClick={() => onSelectCase(it.case_id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td style={{ fontWeight: 600 }}>{it.case_number || it.case_id}</td>
                    <td>{it.cert_type || '-'}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 11 }}>{it.funding_program || '-'}</td>
                    <td><StateBadge state={it.state} /></td>
                    <td><ConfidenceBadge value={it.confidence} /></td>
                    <td style={{ color: 'var(--text-muted)' }}>{fmtRelative(it.created_at)}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{fmtRelative(it.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Pagination */}
      {total > limit && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center', marginTop: 12 }}>
          <button
            className="upload-btn"
            onClick={() => setOffset(Math.max(0, offset - limit))}
            disabled={offset === 0}
            style={{ background: 'var(--surface2)' }}
          >
            Previous
          </button>
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
            {offset + 1}–{Math.min(offset + limit, total)} of {total}
          </span>
          <button
            className="upload-btn"
            onClick={() => setOffset(offset + limit)}
            disabled={offset + limit >= total}
            style={{ background: 'var(--surface2)' }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}

/* ============================================================
 * Detail view — three-panel comparison
 * ============================================================ */
function CaseDetail({ apiBase, caseId, onBack }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchCase = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`${apiBase}/audit/cases/${encodeURIComponent(caseId)}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const d = await res.json()
      setData(d)
    } catch (e) {
      setError('Failed to load case: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [apiBase, caseId])

  useEffect(() => {
    setLoading(true)
    fetchCase()
  }, [fetchCase])

  // Auto-refresh every 10s while in-flight
  useEffect(() => {
    if (!data || !IN_FLIGHT_STATES.has(data.state)) return
    const id = setInterval(fetchCase, 10000)
    return () => clearInterval(id)
  }, [data, fetchCase])

  if (loading && !data) {
    return (
      <div style={{ textAlign: 'center', padding: 60 }}>
        <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
      </div>
    )
  }

  if (error && !data) {
    return (
      <div>
        <button className="upload-btn" onClick={onBack} style={{ background: 'var(--surface2)', marginBottom: 16 }}>
          ← Back to list
        </button>
        <div style={{ padding: 12, background: 'var(--red-dim)', border: '1px solid var(--red)', borderRadius: 6, color: 'var(--red)', fontSize: 12 }}>
          {error}
        </div>
      </div>
    )
  }

  const ms = data.mulesoft_data
  const extraction = data.extraction_result
  const findings = data.findings_text

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
        <button className="upload-btn" onClick={onBack} style={{ background: 'var(--surface2)' }}>
          ← Back
        </button>
        <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--accent)' }}>
          {data.case_number || data.case_id}
        </div>
        {data.cert_type && <span className="tag tag-include">{data.cert_type}</span>}
        {data.funding_program && (
          <span className="tag" style={{ background: 'var(--surface2)', color: 'var(--text-muted)' }}>
            {data.funding_program}
          </span>
        )}
        {data.state && <StateBadge state={data.state} />}
        {data.confidence != null && <ConfidenceBadge value={data.confidence} />}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          {IN_FLIGHT_STATES.has(data.state) && (
            <span style={{ color: 'var(--yellow)', fontSize: 11 }}>• auto-refreshing</span>
          )}
          <button className="upload-btn" onClick={fetchCase} disabled={loading} style={{ background: 'var(--surface2)' }}>
            Refresh
          </button>
        </div>
      </div>

      {data.error && (
        <div className="cert-type-banner" style={{ borderLeftColor: 'var(--red)' }}>
          <strong>Error:</strong> {data.error}
        </div>
      )}

      {/* Side-by-side MuleSoft vs IDP */}
      <div className="grid-2">
        <MuleSoftPanel mulesoft={ms} error={data.mulesoft_error} />
        <IdpExtractionPanel extraction={extraction} state={data.state} />
      </div>

      {/* Findings full-width below */}
      <FindingsPanel text={findings} />
    </div>
  )
}

/* ============================================================
 * MuleSoft panel — renders Cert Review + Members + Income + Assets
 * ============================================================ */
function MuleSoftPanel({ mulesoft, error }) {
  if (error) {
    return (
      <div className="panel">
        <div className="panel-header">MuleSoft Data</div>
        <div className="panel-body">
          <div style={{ padding: 12, background: 'var(--red-dim)', border: '1px solid var(--red)', borderRadius: 6, color: 'var(--red)', fontSize: 12 }}>
            Salesforce fetch failed: {error}
          </div>
        </div>
      </div>
    )
  }

  if (!mulesoft || !mulesoft.review) {
    return (
      <div className="panel">
        <div className="panel-header">MuleSoft Data</div>
        <div className="panel-body">
          <div style={{ color: 'var(--text-muted)', padding: 12, textAlign: 'center' }}>
            No MuleSoft data yet for this case.
          </div>
        </div>
      </div>
    )
  }

  const r = mulesoft.review
  const members = mulesoft.members || []
  const income = mulesoft.income || []
  const assets = mulesoft.assets || []

  return (
    <div className="panel">
      <div className="panel-header">
        MuleSoft Data
        <span className="tag" style={{ background: 'var(--surface2)', color: 'var(--text-muted)' }}>
          from Salesforce
        </span>
      </div>
      <div className="panel-body" style={{ maxHeight: 'none' }}>
        <Section title="Certification Review">
          <KV label="Effective Date" value={r.Effective_Date__c} />
          <KV label="Cert Type" value={r.Certification_Type__c} />
          <KV label="Status" value={r.Status__c} />
          <KV label="Unit Number" value={r.Unit_Number__c} />
          <KV label="Unit Size" value={r.Unit_Size__c} />
          <KV label="Total Income" value={money(r.Total_Gross_Household_Income__c || r.Total_Income__c)} />
          <KV label="Total Assets" value={money(r.Total_Household_Assets__c)} />
          <KV label="Gross Rent" value={money(r.TIC_Gross_Rent__c || r.Gross_Rent__c)} />
          <KV label="Tenant Rent" value={money(r.TIC_Tenant_Rent__c)} />
          <KV label="Utility Allowance" value={money(r.TIC_Utility_Allowance__c)} />
          <KV label="Rent Limit" value={money(r.Rent_Limit__c)} />
          <KV label="Income Limit" value={money(r.Income_Limit__c)} />
          <KV label="Set Aside" value={r.TIC_Unit_Set_Aside__c || r.Set_Aside__c} />
          <KV label="Members" value={r.Number_Members__c} />
        </Section>

        <Section title={`Members (${members.length})`}>
          {members.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Name</th><th>DOB</th><th>SSN</th><th>Head</th><th>Disabled</th><th>Student</th></tr></thead>
              <tbody>
                {members.map(m => (
                  <tr key={m.Id}>
                    <td>{m.Full_Name__c || `${m.First_Name__c || ''} ${m.Last_Name__c || ''}`.trim()}</td>
                    <td>{m.DOB__c || '-'}</td>
                    <td>{maskSsn(m.SSN__c)}</td>
                    <td>{m.Head__c ? '✓' : '-'}</td>
                    <td>{m.Disabled__c || '-'}</td>
                    <td>{m.Student__c || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title={`Income (${income.length})`}>
          {income.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Source</th><th>Member</th><th>Type</th><th>Amount</th><th>YTD</th></tr></thead>
              <tbody>
                {income.map(i => (
                  <tr key={i.Id}>
                    <td>{i.Source_Name__c || '-'}</td>
                    <td>{i.House_Member_Name__c || '-'}</td>
                    <td>{i.Income_Type__c || '-'}</td>
                    <td>{money(i.Self_Declared_Annual_Amount__c || i.Gross_Member_Income__c)}</td>
                    <td>{money(i.Total_YTD_Income__c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title={`Assets (${assets.length})`}>
          {assets.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Source</th><th>Owner</th><th>Type</th><th>Balance</th><th>Income</th></tr></thead>
              <tbody>
                {assets.map(a => (
                  <tr key={a.Id}>
                    <td>{a.Source_Name__c || '-'}</td>
                    <td>{a.House_Member_Name__c || '-'}</td>
                    <td>{a.Account_Type__c || '-'}</td>
                    <td>{money(a.Asset_Cash_Value__c || a.Cash_Value__c || a.Recent_Bank_Statement_Balance__c)}</td>
                    <td>{money(a.Asset_Income__c || a.Income_from_Asset__c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>
    </div>
  )
}

/* ============================================================
 * IDP extraction panel — same layout as MuleSoft for easy comparison
 * ============================================================ */
function IdpExtractionPanel({ extraction, state }) {
  if (!extraction) {
    return (
      <div className="panel">
        <div className="panel-header">IDP Extraction</div>
        <div className="panel-body">
          <div style={{ color: 'var(--text-muted)', padding: 12, textAlign: 'center' }}>
            {state === 'done'
              ? 'Extraction data not retained (case finalized — see findings panel below).'
              : 'IDP has not extracted this case yet.'}
          </div>
        </div>
      </div>
    )
  }

  const ci = extraction.certification_info || {}
  const hh = extraction.household_demographics?.houseHold || []
  const ps = extraction.income?.sourceIncome?.payStub || []
  const vi = extraction.income?.sourceIncome?.verificationIncome || []
  const assets = extraction.assets?.assetInformation || []
  // Computed annual figures the comparator uses — joined into the income
  // table by member+source so each row's ANNUAL lines up with MuleSoft's amount.
  const calcIndex = buildCalcIndex(extraction.income_calculations)
  // Fallback join by source alone — recovers rows whose memberName is blank
  // while the calc row carries it (a common cause of "unmatched" VOI rows).
  const calcSourceIndex = buildCalcSourceIndex(extraction.income_calculations)
  // Collapse the per-pay-period paystub records into one row per income source.
  const psGroups = groupPaystubs(ps)

  return (
    <div className="panel">
      <div className="panel-header">
        IDP Extraction
        <span className="tag" style={{ background: 'var(--surface2)', color: 'var(--text-muted)' }}>
          {extraction.classification?.pages?.length || 0} pages
        </span>
      </div>
      <div className="panel-body" style={{ maxHeight: 'none' }}>
        <Section title="Certification Info">
          <KV label="Effective Date" value={ci.effectiveDate} />
          <KV label="Cert Type" value={ci.certificationType} />
          <KV label="Unit Number" value={ci.unitNumber} />
          <KV label="Bedrooms" value={ci.numberOfBedrooms} />
          <KV label="Household Income" value={money(ci.householdIncome)} />
          <KV label="Gross Rent" value={money(ci.grossRent)} />
          <KV label="Tenant Rent" value={money(ci.tenantRent)} />
          <KV label="Utility Allowance" value={money(ci.utilityAllowance)} />
          <KV label="Rent Limit" value={money(ci.rentLimit)} />
          <KV label="Household Size" value={ci.householdSize} />
          <KV label="Signature Date" value={ci.signatureDate} />
          <KV label="Signed?" value={ci.isSigned} />
          <KV label="Compliance" value={ci.complianceStatus} />
        </Section>

        <Section title={`Members (${hh.length})`}>
          {hh.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Name</th><th>DOB</th><th>SSN</th><th>Head</th><th>Disabled</th><th>Student</th></tr></thead>
              <tbody>
                {hh.map((m, i) => (
                  <tr key={i}>
                    <td>{`${m.FirstName || ''} ${m.LastName || ''}`.trim() || '-'}</td>
                    <td>{m.DOB || '-'}</td>
                    <td>{maskSsn(m.socialSecurityNumber)}</td>
                    <td>{m.head === 'H' ? '✓' : '-'}</td>
                    <td>{m.disabled || '-'}</td>
                    <td>{m.student || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title={`Income (${vi.length + psGroups.length})`}>
          {vi.length + psGroups.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Source</th><th>Member</th><th>Type</th><th>Freq</th><th>Amount</th><th>Annual</th><th>YTD</th></tr></thead>
              <tbody>
                {vi.map((v, i) => (
                  <tr key={`v-${i}`}>
                    <td>{v.sourceName || '-'}</td>
                    <td>{v.memberName || '-'}</td>
                    <td>{v.incomeType || 'VOI'}</td>
                    <td>{v.frequencyOfPay || '-'}</td>
                    <td>{money(v.rateOfPay)}</td>
                    <AnnualCell
                      calcs={matchCalcs(calcIndex, calcSourceIndex, v.memberName, v.sourceName)}
                      amount={v.rateOfPay}
                      frequency={v.frequencyOfPay}
                      hours={v.hoursPerPayPeriod}
                      ytd={v.ytdAmount}
                      ytdStart={v.ytdStartDate}
                      ytdEnd={v.ytdEndDate}
                    />
                    <td>{money(v.ytdAmount)}</td>
                  </tr>
                ))}
                {psGroups.map((g, i) => {
                  const count = g._stubs.length
                  const amtTitle = count > 1
                    ? g._stubs.map(s => `${s.payDate || '?'}: ${money(s.grossPay)}`).join('\n')
                    : ''
                  return (
                    <tr key={`p-${i}`}>
                      <td>{g.sourceName || '-'}</td>
                      <td>{g.memberName || '-'}</td>
                      <td>
                        Paystub
                        {count > 1 && (
                          <span style={{ color: 'var(--text-muted)', fontSize: 10, marginLeft: 4 }}>×{count}</span>
                        )}
                      </td>
                      <td>{g.payInterval || '-'}</td>
                      <td title={amtTitle} style={count > 1 ? { cursor: 'help' } : undefined}>{money(g.grossPay)}</td>
                      <AnnualCell
                        calcs={matchCalcs(calcIndex, calcSourceIndex, g.memberName, g.sourceName)}
                        amount={g.grossPay}
                        frequency={g.payInterval}
                      />
                      <td>-</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Section>

        <Section title={`Assets (${assets.length})`}>
          {assets.length === 0 ? <Empty /> : (
            <table className="data-table">
              <thead><tr><th>Source</th><th>Owner</th><th>Type</th><th>Balance</th><th>Income</th></tr></thead>
              <tbody>
                {assets.map((a, i) => (
                  <tr key={i}>
                    <td>{a.sourceName || '-'}</td>
                    <td>{a.assetOwner || '-'}</td>
                    <td>{a.accountType || a.documentType || '-'}</td>
                    <td>{money(a.currentBalance)}</td>
                    <td>{money(a.incomeAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>
    </div>
  )
}

/* ============================================================
 * Findings panel — color-coded by severity tag
 * ============================================================ */
function FindingsPanel({ text }) {
  if (!text) {
    return (
      <div className="panel">
        <div className="panel-header">Comparison Findings</div>
        <div className="panel-body">
          <div style={{ color: 'var(--text-muted)', padding: 12, textAlign: 'center' }}>
            No findings yet — comparison has not run.
          </div>
        </div>
      </div>
    )
  }

  const lines = text.split('\n')
  return (
    <div className="panel">
      <div className="panel-header">Comparison Findings</div>
      <div className="panel-body" style={{ maxHeight: 'none' }}>
        <div style={{ fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace', fontSize: 11, lineHeight: 1.6 }}>
          {lines.map((line, i) => <FindingLine key={i} line={line} />)}
        </div>
      </div>
    </div>
  )
}

function FindingLine({ line }) {
  // Section headers: === ... ===
  if (/^===.*===$/.test(line.trim())) {
    return <div style={{ color: 'var(--accent)', fontWeight: 700, marginTop: 8, marginBottom: 4 }}>{line}</div>
  }
  // Severity bucket headers: [CRITICAL], [REVIEW], [NOTES]
  if (/^\[CRITICAL\]$/.test(line.trim())) {
    return <div style={{ color: 'var(--red)', fontWeight: 600, marginTop: 6 }}>{line}</div>
  }
  if (/^\[REVIEW\]$/.test(line.trim())) {
    return <div style={{ color: 'var(--yellow)', fontWeight: 600, marginTop: 6 }}>{line}</div>
  }
  if (/^\[NOTES\]$/.test(line.trim())) {
    return <div style={{ color: 'var(--text-muted)', fontWeight: 600, marginTop: 6 }}>{line}</div>
  }
  // Inline severity tags within a line
  if (/\[RED\]/.test(line)) {
    return <div style={{ color: 'var(--red)' }}>{line}</div>
  }
  if (/\[YELLOW\]/.test(line)) {
    return <div style={{ color: 'var(--yellow)' }}>{line}</div>
  }
  if (line.startsWith('--- ') || line.startsWith('---')) {
    return <div style={{ color: 'var(--text-muted)' }}>{line}</div>
  }
  return <div>{line || ' '}</div>
}

/* ============================================================
 * Helpers
 * ============================================================ */
function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function KV({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span>{value || '-'}</span>
    </div>
  )
}

function Empty() {
  return <div style={{ color: 'var(--text-muted)', padding: 8, fontSize: 12 }}>None</div>
}

/* Join key for matching income_calculations rows to income table rows.
 * Normalizes member+source so "Jane Doe " and "jane doe" collide. */
function calcKey(member, source) {
  return `${(member || '').trim().toLowerCase()}|${(source || '').trim().toLowerCase()}`
}

/* Index income_calculations by member+source. Each source can carry several
 * calculation methods, so values are arrays. */
function buildCalcIndex(calcs) {
  const idx = new Map()
  for (const c of calcs || []) {
    const key = calcKey(c.memberName, c.sourceName)
    if (!idx.has(key)) idx.set(key, [])
    idx.get(key).push(c)
  }
  return idx
}

/* Secondary index by source name alone. Within a single case a source maps to
 * one member, so this safely recovers a match when the (member, source) key
 * misses — e.g. a VOI row with a blank memberName. */
function buildCalcSourceIndex(calcs) {
  const idx = new Map()
  for (const c of calcs || []) {
    const key = (c.sourceName || '').trim().toLowerCase()
    if (!key) continue
    if (!idx.has(key)) idx.set(key, [])
    idx.get(key).push(c)
  }
  return idx
}

/* Join an income row to its calculation rows: prefer the exact (member, source)
 * match, fall back to source-only. Returns null when nothing matches. */
function matchCalcs(byKey, bySource, member, source) {
  const hit = byKey.get(calcKey(member, source))
  if (hit && hit.length) return hit
  return bySource.get((source || '').trim().toLowerCase()) || null
}

/* Collapse paystubs into one row per source+member+interval. The backend emits
 * a separate stub record for each pay period; the comparison table only needs a
 * single summary row per income source. Keeps every stub under `_stubs` so the
 * amount cell can show a per-period breakdown on hover. */
function groupPaystubs(ps) {
  const groups = new Map()
  for (const p of ps || []) {
    const key = `${calcKey(p.memberName, p.sourceName)}|${(p.payInterval || '').trim().toLowerCase()}`
    if (!groups.has(key)) groups.set(key, { ...p, _stubs: [] })
    groups.get(key)._stubs.push(p)
  }
  return [...groups.values()]
}

/* How many pay periods per year each frequency represents. Hourly/daily are
 * intentionally absent — they can't be annualized from a rate alone (they need
 * hours-per-period), so those fall back to the backend calc or "-". */
const FREQ_MULTIPLIER = {
  weekly: 52,
  'bi-weekly': 26,
  biweekly: 26,
  'every two weeks': 26,
  'semi-monthly': 24,
  semimonthly: 24,
  'twice a month': 24,
  monthly: 12,
  quarterly: 4,
  'semi-annually': 2,
  semiannually: 2,
  annually: 1,
  annual: 1,
  yearly: 1,
}

function num(v) {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[,$]/g, ''))
  return isNaN(n) ? null : n
}

function daysBetween(start, end) {
  if (!start || !end) return null
  const a = Date.parse(start)
  const b = Date.parse(end)
  if (isNaN(a) || isNaN(b) || b <= a) return null
  return Math.round((b - a) / 86400000)
}

/* Pick the method to headline. The comparator treats paystub-based as primary
 * when present, then VOI/award-letter, then YTD; an explicit primary flag from
 * the backend wins outright. */
const METHOD_PRIORITY = ['paystub-based', 'voi-based', 'award-letter', 'ytd-based']
function pickPrimaryCalc(calcs) {
  const flagged = calcs.find(c => c.is_primary || c.primary)
  if (flagged) return flagged
  for (const m of METHOD_PRIORITY) {
    const hit = calcs.find(c => (c.method || '').toLowerCase() === m)
    if (hit) return hit
  }
  return calcs[0]
}

/* Local annual estimate — used ONLY when the backend has no computed figure.
 * Rules from reviewer feedback:
 *   - When hoursPerPayPeriod is present, rateOfPay is HOURLY:
 *     rate × hours × periods/year (never rate × periods alone).
 *   - Prefer a YTD projection (ytd / days-elapsed × 365) when dates exist.
 *   - An annual below the already-earned YTD is impossible: suppress it and
 *     fall back to the YTD projection (or show nothing) rather than mislead. */
function estimateAnnual({ amount, frequency, hours, ytd, ytdStart, ytdEnd }) {
  const rate = num(amount)
  const freq = String(frequency || '').trim().toLowerCase()
  const mult = FREQ_MULTIPLIER[freq]
  const hrs = num(hours)
  const ytdNum = num(ytd)

  let rateEst = null
  let rateExplain = ''
  if (rate != null && mult != null) {
    if (hrs != null && hrs > 0) {
      rateEst = rate * hrs * mult
      rateExplain = `${money(rate)}/hr × ${hrs} hrs × ${mult} (${freq}) = ${money(rateEst)}`
    } else {
      rateEst = rate * mult
      rateExplain = `${money(rate)} × ${mult} (${freq}) = ${money(rateEst)}`
    }
  }

  const days = daysBetween(ytdStart, ytdEnd)
  let ytdProj = null
  let ytdExplain = ''
  if (ytdNum != null && days) {
    ytdProj = (ytdNum / days) * 365
    ytdExplain = `${money(ytd)} YTD / ${days} days × 365 = ${money(ytdProj)}`
  }

  // Sanity: an annual estimate can't be below money already earned this year.
  if (rateEst != null && ytdNum != null && rateEst < ytdNum) {
    if (ytdProj != null) return { annual: ytdProj, label: 'ytd-proj', explain: ytdExplain }
    return null // suppress the impossible estimate
  }

  if (rateEst != null) {
    return { annual: rateEst, label: hrs != null && hrs > 0 ? 'est (hrly)' : 'est', explain: rateExplain }
  }
  if (ytdProj != null) return { annual: ytdProj, label: 'ytd-proj', explain: ytdExplain }
  return null
}

/* ANNUAL cell — prefers the backend's computed figures (what the comparator
 * uses): shows the primary method once, with every method's math on hover.
 * Falls back to a schema-aware local estimate only when nothing is joined. */
function AnnualCell({ calcs, amount, frequency, hours, ytd, ytdStart, ytdEnd }) {
  if (calcs && calcs.length > 0) {
    const primary = pickPrimaryCalc(calcs)
    const tip = calcs
      .map(c => `${c.method || 'method'}: ${money(c.annualIncome)}${c.details ? ` — ${c.details}` : ''}`)
      .join('\n')
    return (
      <td title={tip} style={{ whiteSpace: 'nowrap', cursor: 'help' }}>
        {primary.method && (
          <span style={{ color: 'var(--text-muted)', fontSize: 10, marginRight: 4 }}>{primary.method}</span>
        )}
        <span style={{ fontWeight: 600 }}>{money(primary.annualIncome)}</span>
        {calcs.length > 1 && (
          <span style={{ color: 'var(--text-muted)', fontSize: 10, marginLeft: 4 }}>+{calcs.length - 1}</span>
        )}
      </td>
    )
  }

  const est = estimateAnnual({ amount, frequency, hours, ytd, ytdStart, ytdEnd })
  if (est) {
    return (
      <td title={est.explain} style={{ whiteSpace: 'nowrap', cursor: 'help' }}>
        <span style={{ color: 'var(--text-muted)', fontSize: 10, marginRight: 4 }}>{est.label}</span>
        <span style={{ fontWeight: 600 }}>{money(est.annual)}</span>
      </td>
    )
  }

  return <td style={{ color: 'var(--text-muted)' }}>-</td>
}

function money(v) {
  if (v == null || v === '') return '-'
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[,$]/g, ''))
  if (isNaN(n)) return String(v)
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function maskSsn(v) {
  if (!v) return '-'
  const s = String(v).replace(/[^\d]/g, '')
  if (s.length < 4) return '***'
  return `***-**-${s.slice(-4)}`
}
