import { useState, useCallback } from "react";
import {
  useParcels,
  useParcelTasks,
  updateParcelStage,
  toggleTask as toggleTaskDB,
  saveAura as saveAuraDB,
  createParcel,
  addParcelNote,
} from "./hooks/useAcquisitionData";

const STAGES = [
  { key: "offer_accepted", label: "Offer Accepted", color: "#E8C547" },
  { key: "due_diligence", label: "Due Diligence", color: "#5B9BD5" },
  { key: "negotiating", label: "Negotiating", color: "#E07B39" },
  { key: "approved", label: "Approved", color: "#7DC67E" },
  { key: "funding", label: "Funding / Close", color: "#B07FD4" },
  { key: "acquired", label: "Acquired ✓", color: "#3DCB8A" },
  { key: "denied", label: "Denied / Dead", color: "#555" },
];

const REAL_TASKS = {
  offer_accepted: [
    { task_name: "Submit Google Form for new accepted offer", priority: "urgent", due_in_days: 0, instructions: "Form: https://docs.google.com/forms/d/e/1FAIpQLSeOHi-NM-rk1J9u1WJExAvuDhOM6kfGP0zIjnLyhRZA5Mhstw/viewform" },
    { task_name: "Quick check county treasurer taxes", priority: "urgent", due_in_days: 0, instructions: "Takes 1 min. Ensure taxes < property offer value. Call treasurer — confirm not sold in auction recently. BAIL if Treasurer's Deed risk." },
    { task_name: "AURA check on ID.Land", priority: "high", due_in_days: 1, instructions: "Check terrain, homes in area, LLCs. 5 red flags: (1) Not landlocked (2) No washes/sinkholes (3) No hazardous waste (4) <15% grade (5) No structures/illegal developments." },
    { task_name: "Initial call — land therapy", priority: "urgent", due_in_days: 1, instructions: "ALWAYS call, never just email. Listen to their land story, ask questions, explain process (DD → notarize → photo → pay → mail deed). ALWAYS negotiate. Follow up until firm NO." },
    { task_name: "Send BeginDD email template", priority: "high", due_in_days: 1, instructions: "Gmail template: 'BeginDD' — written recap of phone call. Send even if they gave no number." },
    { task_name: "Create Google Drive folder for property", priority: "normal", due_in_days: 1, instructions: "Parent folder: https://drive.google.com/drive/folders/1bW3_I--1EWDVgoirEGvzMtYAnRkMfJkR" },
    { task_name: "Submit DD & Title request to DD team", priority: "high", due_in_days: 1, instructions: "Submit via website request — should take a few minutes. Tag DD manager." },
  ],
  due_diligence: [
    { task_name: "Add DD & Title reports to Google Drive folder", priority: "high", due_in_days: 2, instructions: "Organize all reports in the property-specific Drive folder once received from DD team." },
    { task_name: "Review DD — title chain, road access, terrain (Go/No Go)", priority: "urgent", due_in_days: 3, instructions: "Look closely for red flags. BAIL if needed. Ask Dan if questions. Check deed flow chart for title chain." },
    { task_name: "Pull county records + back taxes", priority: "high", due_in_days: 2, instructions: "County treasurer website. Confirm taxes owed vs offer value. Check for auction history." },
    { task_name: "Assess paralegal needed?", priority: "normal", due_in_days: 3, instructions: "Flag if complex title issues. Tag Dan if paralegal required." },
  ],
  negotiating: [
    { task_name: "Negotiation call with seller", priority: "urgent", due_in_days: 1, instructions: "Review DD findings with seller. Drop price if needed based on negatives found. Explain next steps for deed signing. Explain nominal consideration clause." },
    { task_name: "Send negotiation recap email + request payable info", priority: "high", due_in_days: 1, instructions: "Email summarizes second phone call. Ask for payable name, amount, and address for final payment (less taxes/dues)." },
    { task_name: "Generate county-specific warranty deed draft", priority: "high", due_in_days: 2, instructions: "Gmail template: 'Send Deed'. Generate correct county deed template and draft ready-to-send email." },
  ],
  approved: [
    { task_name: "Send Purchase & Sale Agreement via DocuSign", priority: "urgent", due_in_days: 1, instructions: "Use correct county-specific template. Confirm nominal consideration clause included. Review before sending." },
  ],
  funding: [
    { task_name: "Seller returns signed notarized deed — nudge if needed", priority: "urgent", due_in_days: 3, instructions: "Follow up with texts and calls as needed. Seek paralegal if complex. Deed must be notarized." },
    { task_name: "Record deed in Simplifile", priority: "urgent", due_in_days: 1, instructions: "Submit AND confirm recorder-stamped. Simplifile sends confirmation email. If not recorder-stamped, fix immediately." },
    { task_name: "Download recorded deed to property Google Drive folder", priority: "high", due_in_days: 1, instructions: "Keep all property docs tidy. Folder should have: DD report, title report, deed, purchase agreement." },
    { task_name: "Tag Dan to mail check to seller", priority: "urgent", due_in_days: 1, instructions: "Text or email Dan with: payable name, amount, mailing address. Final payment less any taxes/dues." },
    { task_name: "Remind Dan to pay outstanding taxes or POA fees", priority: "high", due_in_days: 2, instructions: "Important final step — pay ASAP after acquisition." },
  ],
  acquired: [
    { task_name: "Update property as acquired — tag Marketing", priority: "urgent", due_in_days: 0, instructions: "Tag @Marketing in system to notify new property available. They handle website and all marketing channels." },
    { task_name: "Request neighbor letters from Sales Assistant", priority: "high", due_in_days: 1, instructions: "Sales assistant will trigger Lob neighbor letter send for surrounding parcels." },
    { task_name: "Ensure assessor updated ownership records (check 14 days later)", priority: "normal", due_in_days: 14, instructions: "County assessor should show new ownership within ~14 days of recording. Verify and fix if not updated." },
    { task_name: "Ask seller to submit Google Review", priority: "low", due_in_days: 3, instructions: "Google Business review: https://g.page/r/Cc_PRUk4n0KcEBM/review — send after successful close." },
  ],
};

const AURA_REDFLAGS = [
  { key: "landlocked", label: "Legal & road access confirmed (not landlocked)" },
  { key: "no_washes", label: "No washes, river bed, or sinkholes" },
  { key: "no_hazmat", label: "No hazardous waste zone" },
  { key: "grade_ok", label: "Grade <15% (not too steep)" },
  { key: "no_structures", label: "No structures or illegal developments" },
];

const PRIORITY_COLOR = { urgent: "#FF4D4D", high: "#E8C547", normal: "#5B9BD5", low: "#555" };
const PRIORITY_ORDER = { urgent: 0, high: 1, normal: 2, low: 3 };

const mkId = () => Math.random().toString(36).slice(2);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d) => { const dt = new Date(); dt.setDate(dt.getDate() + d); return dt.toISOString().slice(0, 10); };

const makeTasks = (stage) => (REAL_TASKS[stage] || []).map(t => ({
  id: mkId(), ...t, done: false, due_date: addDays(t.due_in_days)
}));

// Mock data removed — parcels load from Supabase

export default function AcquisitionDashboard() {
  const [parcels, setParcels] = useState([]);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState("kanban");
  const [auraModal, setAuraModal] = useState(null);
  const [auraForm, setAuraForm] = useState({ flags: {}, notes: "" });
  const [expandedTask, setExpandedTask] = useState(null);
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [intakeForm, setIntakeForm] = useState({ apn: "", title: "", county: "", state: "", size_acres: "", seller: "", phone: "", email: "", acquisition_price: "", notes: "" });
  const [intakeDone, setIntakeDone] = useState(false);
  const [taskFilter, setTaskFilter] = useState("all");

  // Merge live tasks into selected parcel
  const selectedParcel = selected
    ? { ...(parcels.find(p => p.id === selected) || {}), tasks: selectedTasks }
    : null;

  const updateParcel = (id, changes) => setParcels(ps => ps.map(p => p.id === id ? { ...p, ...changes } : p));

  const toggleTask = useCallback(async (parcelId, taskId) => {
    const task = selectedTasks.find(t => t.id === taskId);
    if (!task) return;
    try {
      await toggleTaskDB(taskId, !task.done);
      refetchTasks();
    } catch (e) { setSaveError(e.message); }
  }, [selectedTasks, refetchTasks]);

  const moveStage = useCallback(async (parcelId, newStage) => {
    setSaving(true);
    setSaveError(null);
    try {
      await updateParcelStage(parcelId, newStage);
      // Make automation will auto-create tasks — refetch after short delay
      setTimeout(() => { refetch(); refetchTasks(); }, 800);
      if (selected === parcelId) setExpandedTask(null);
    } catch (e) { setSaveError(e.message); }
    setSaving(false);
  }, [selected, refetch, refetchTasks]);

  const saveAura = () => {
    const allClear = AURA_REDFLAGS.every(f => auraForm.flags[f.key]);
    const score = allClear ? "good" : "marginal";
    updateParcel(auraModal, { aura_flags: auraForm.flags, aura_notes: auraForm.notes, aura_score: score });
    setAuraModal(null);
  };

  const submitIntake = useCallback(async () => {
    if (!intakeForm.apn || !intakeForm.county) return;
    setSaving(true);
    setSaveError(null);
    try {
      await createParcel(intakeForm);
      await refetch();
      setIntakeDone(true);
      setTimeout(() => {
        setIntakeDone(false);
        setIntakeForm({ apn: "", title: "", county: "", state: "", size_acres: "", seller: "", phone: "", email: "", acquisition_price: "", notes: "" });
        setView("kanban");
      }, 2200);
    } catch (e) { setSaveError(e.message); }
    setSaving(false);
  }, [intakeForm, refetch]);

  const allOpenTasks = parcels.flatMap(p => p.tasks.filter(t => !t.done).map(t => ({ ...t, parcel: p })))
    .sort((a, b) => new Date(a.due_date) - new Date(b.due_date) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  const overdue = allOpenTasks.filter(t => new Date(t.due_date) < new Date(today())).length;
  const activeDeals = parcels.filter(p => !["acquired", "denied"].includes(p.stage)).length;
  const pendingAura = parcels.filter(p => !p.aura_score && !["acquired", "denied"].includes(p.stage)).length;

  const filteredTasks = taskFilter === "all" ? allOpenTasks
    : taskFilter === "overdue" ? allOpenTasks.filter(t => new Date(t.due_date) < new Date(today()))
    : allOpenTasks.filter(t => t.priority === taskFilter);

  const openParcel = auraModal ? parcels.find(p => p.id === auraModal) : null;

  return (
    <div style={{ minHeight: "100vh", background: "#0C0D0D", color: "#DDD9D0", fontFamily: "'DM Mono', 'Courier New', monospace" }}>
      {loading && (
        <div style={{ position: "fixed", bottom: 16, right: 16, background: "#1A1C1C", color: "#DDD9D0", fontSize: 11, padding: "8px 14px", borderRadius: 4, zIndex: 200, letterSpacing: ".06em" }}>
          Loading…
        </div>
      )}
      {saving && (
        <div style={{ position: "fixed", bottom: 16, right: 16, background: "#1A7A52", color: "#FFF", fontSize: 11, padding: "8px 14px", borderRadius: 4, zIndex: 200, letterSpacing: ".06em" }}>
          Saving…
        </div>
      )}
      {saveError && (
        <div style={{ position: "fixed", bottom: 16, right: 16, background: "#D93025", color: "#FFF", fontSize: 11, padding: "8px 14px", borderRadius: 4, zIndex: 200, cursor: "pointer", letterSpacing: ".06em" }}
          onClick={() => setSaveError(null)}>
          Error: {saveError} ✕
        </div>
      )}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:ital,wght@0,300;0,400;0,500;1,300&family=Bebas+Neue&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 3px; height: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #2A2C2C; border-radius: 2px; }
        .nav-btn { background: none; border: none; color: #555; font-family: 'DM Mono', monospace; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; padding: 0 18px; height: 48px; cursor: pointer; border-bottom: 2px solid transparent; transition: all 0.15s; white-space: nowrap; }
        .nav-btn.active { color: #E8C547; border-bottom-color: #E8C547; }
        .nav-btn:hover:not(.active) { color: #DDD9D0; }
        .parcel-card { background: #141515; border: 1px solid #1E2020; border-radius: 3px; padding: 11px 13px; margin-bottom: 7px; cursor: pointer; transition: border-color 0.12s, background 0.12s; }
        .parcel-card:hover { border-color: #333; background: #171919; }
        .parcel-card.selected { border-color: #E8C547; background: #171910; }
        .parcel-card.drag-over { border-color: #3DCB8A; background: #121A16; }
        .task-row { display: flex; align-items: flex-start; gap: 10px; padding: 9px 16px; border-bottom: 1px solid #191B1B; transition: background 0.1s; cursor: pointer; }
        .task-row:last-child { border-bottom: none; }
        .task-row:hover { background: #161818; }
        .task-row.done-row { opacity: 0.35; }
        .cb { width: 13px; height: 13px; border-radius: 2px; border: 1.5px solid #333; flex-shrink: 0; margin-top: 2px; display: flex; align-items: center; justify-content: center; font-size: 8px; transition: all 0.12s; }
        .cb.checked { background: #3DCB8A; border-color: #3DCB8A; color: #0C0D0D; font-weight: bold; }
        .aura-check { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #1E2020; cursor: pointer; }
        .aura-check:last-child { border-bottom: none; }
        .aura-check-box { width: 16px; height: 16px; border-radius: 3px; border: 1.5px solid #333; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 10px; transition: all 0.12s; }
        .aura-check-box.checked { background: #3DCB8A; border-color: #3DCB8A; color: #0C0D0D; }
        .input-f { background: #111212; border: 1px solid #232525; border-radius: 3px; color: #DDD9D0; font-family: 'DM Mono', monospace; font-size: 12px; padding: 8px 10px; width: 100%; outline: none; transition: border-color 0.15s; }
        .input-f:focus { border-color: #E8C547; }
        .input-f::placeholder { color: #383A3A; }
        .btn-primary { background: #E8C547; border: none; border-radius: 3px; color: #0C0D0D; font-family: 'DM Mono', monospace; font-size: 10px; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase; padding: 9px 20px; cursor: pointer; transition: background 0.12s; white-space: nowrap; }
        .btn-primary:hover { background: #F0CE58; }
        .btn-ghost { background: none; border: 1px solid #252727; border-radius: 3px; color: #666; font-family: 'DM Mono', monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; padding: 9px 16px; cursor: pointer; transition: all 0.12s; }
        .btn-ghost:hover { border-color: #444; color: #999; }
        .badge { font-size: 9px; padding: 2px 7px; border-radius: 2px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 500; }
        .stage-sel { background: #111212; border: 1px solid #222; color: #DDD9D0; font-family: 'DM Mono', monospace; font-size: 11px; padding: 6px 8px; border-radius: 3px; width: 100%; cursor: pointer; }
        .stage-sel:focus { outline: none; border-color: #E8C547; }
        .filter-btn { background: none; border: 1px solid #1E2020; border-radius: 3px; color: #555; font-family: 'DM Mono', monospace; font-size: 9px; letter-spacing: 0.1em; text-transform: uppercase; padding: 5px 10px; cursor: pointer; transition: all 0.12s; }
        .filter-btn.on { background: #1E2020; color: #DDD9D0; border-color: #333; }
        .filter-btn:hover { color: #DDD9D0; }
        .detail-panel { background: #0F1010; border-left: 1px solid #191B1B; width: 310px; min-width: 310px; overflow-y: auto; display: flex; flex-direction: column; }
        .dp-section { padding: 14px 18px; border-bottom: 1px solid #191B1B; }
        .sec-label { font-size: 9px; color: #444; letter-spacing: 0.14em; text-transform: uppercase; margin-bottom: 10px; }
        .kv-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 11px; margin-bottom: 5px; }
        .modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,0.88); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 20px; }
        .modal { background: #111212; border: 1px solid #252727; border-radius: 5px; padding: 26px; width: 100%; max-width: 460px; max-height: 90vh; overflow-y: auto; }
        .prio-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; margin-top: 4px; }
        .instr-box { background: #0C0D0D; border-left: 2px solid #252727; padding: 8px 10px; margin-top: 6px; font-size: 10px; color: #555; line-height: 1.6; border-radius: 0 3px 3px 0; font-style: italic; }
        .stat-box { background: #111212; border: 1px solid #1A1C1C; border-radius: 3px; padding: 14px 18px; flex: 1; }
        .success-msg { background: #0E1A13; border: 1px solid #3DCB8A; border-radius: 3px; color: #3DCB8A; font-size: 11px; letter-spacing: 0.08em; padding: 14px 20px; text-align: center; }
      `}</style>

      {/* HEADER */}
      <div style={{ borderBottom: "1px solid #191B1B", display: "flex", alignItems: "stretch", justifyContent: "space-between", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 20, letterSpacing: "0.14em", color: "#E8C547" }}>OGL</span>
          <span style={{ fontSize: 9, color: "#444", letterSpacing: "0.2em", textTransform: "uppercase" }}>Acquisition</span>
        </div>
        <div style={{ display: "flex" }}>
          {[["kanban", "Pipeline"], ["tasks", `Tasks${overdue > 0 ? ` · ${overdue} overdue` : ""}`], ["intake", "New Intake"]].map(([v, lbl]) => (
            <button key={v} className={`nav-btn ${view === v ? "active" : ""}`} onClick={() => setView(v)}>{lbl}</button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 10, color: "#444" }}>
          <span>ACTIVE&nbsp;<span style={{ color: "#DDD9D0" }}>{activeDeals}</span></span>
          <span style={{ color: pendingAura > 0 ? "#E8C547" : "#444" }}>AURA PENDING&nbsp;<span style={{ color: pendingAura > 0 ? "#E8C547" : "#DDD9D0" }}>{pendingAura}</span></span>
          <span style={{ color: overdue > 0 ? "#FF4D4D" : "#444" }}>OVERDUE&nbsp;<span style={{ color: overdue > 0 ? "#FF4D4D" : "#DDD9D0" }}>{overdue}</span></span>
        </div>
      </div>

      {/* ── KANBAN ── */}
      {view === "kanban" && (
        <div style={{ display: "flex", height: "calc(100vh - 49px)" }}>
          <div style={{ flex: 1, overflowX: "auto", overflowY: "hidden", padding: "18px 18px 18px" }}>
            <div style={{ display: "flex", gap: 10, height: "100%", minWidth: "max-content" }}>
              {STAGES.filter(s => s.key !== "denied").map(stage => {
                const cards = parcels.filter(p => p.stage === stage.key);
                return (
                  <div key={stage.key} style={{ width: 200, flexShrink: 0, display: "flex", flexDirection: "column" }}
                    onDragOver={e => { e.preventDefault(); setDragOver(stage.key); }}
                    onDrop={e => { e.preventDefault(); if (dragging) moveStage(dragging, stage.key); setDragOver(null); setDragging(null); }}
                    onDragLeave={() => setDragOver(null)}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
                      <div style={{ width: 7, height: 7, borderRadius: "50%", background: stage.color }} />
                      <span style={{ fontSize: 9, letterSpacing: "0.13em", textTransform: "uppercase", color: "#666" }}>{stage.label}</span>
                      <span style={{ marginLeft: "auto", fontSize: 9, color: "#333", background: "#161818", padding: "1px 6px", borderRadius: 8 }}>{cards.length}</span>
                    </div>
                    <div style={{ flex: 1, overflowY: "auto" }}>
                      {cards.length === 0 && (
                        <div style={{ border: `1px dashed ${dragOver === stage.key ? "#3DCB8A44" : "#1E2020"}`, borderRadius: 3, padding: "18px 10px", textAlign: "center", color: "#2A2C2C", fontSize: 9, letterSpacing: "0.1em" }}>
                          {dragOver === stage.key ? "DROP HERE" : "EMPTY"}
                        </div>
                      )}
                      {cards.map(parcel => {
                        const open = parcel.tasks.filter(t => !t.done).length;
                        const urgent = parcel.tasks.filter(t => !t.done && t.priority === "urgent").length;
                        const flagCount = Object.values(parcel.aura_flags || {}).filter(Boolean).length;
                        return (
                          <div key={parcel.id}
                            className={`parcel-card ${selected === parcel.id ? "selected" : ""} ${dragOver === stage.key && dragging !== parcel.id ? "drag-over" : ""}`}
                            draggable onDragStart={() => setDragging(parcel.id)} onDragEnd={() => { setDragging(null); setDragOver(null); }}
                            onClick={() => { setSelected(selected === parcel.id ? null : parcel.id); setExpandedTask(null); }}>
                            <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.06em", marginBottom: 3 }}>APN {parcel.apn}</div>
                            <div style={{ fontSize: 12, color: "#DDD9D0", marginBottom: 8, lineHeight: 1.35 }}>{parcel.title}</div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>
                              {parcel.aura_score ? (
                                <span className="badge" style={{ background: parcel.aura_score === "good" ? "#0E1A13" : "#1C1608", color: parcel.aura_score === "good" ? "#3DCB8A" : "#E07B39" }}>
                                  AURA {parcel.aura_score}
                                </span>
                              ) : (
                                <span className="badge" style={{ background: "#1A1500", color: "#665500", cursor: "pointer" }}
                                  onClick={e => { e.stopPropagation(); setAuraModal(parcel.id); setAuraForm({ flags: { ...parcel.aura_flags }, notes: parcel.aura_notes || "" }); }}>
                                  AURA NEEDED
                                </span>
                              )}
                              {urgent > 0 && <span className="badge" style={{ background: "#1F0A0A", color: "#FF4D4D" }}>{urgent} URGENT</span>}
                              {open > 0 && <span style={{ marginLeft: "auto", fontSize: 9, color: "#444" }}>{open} open</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* DETAIL PANEL */}
          {selectedParcel && (
            <div className="detail-panel">
              <div className="dp-section" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.08em" }}>APN {selectedParcel.apn}</div>
                  <div style={{ fontSize: 13, color: "#DDD9D0", marginTop: 4, lineHeight: 1.35 }}>{selectedParcel.title}</div>
                  {selectedParcel.seller && <div style={{ fontSize: 10, color: "#666", marginTop: 4 }}>{selectedParcel.seller}</div>}
                </div>
                <button onClick={() => setSelected(null)} style={{ background: "none", border: "none", color: "#333", cursor: "pointer", fontSize: 14 }}>✕</button>
              </div>

              <div className="dp-section">
                <div className="sec-label">Property</div>
                {[["Acres", selectedParcel.size_acres], ["County", `${selectedParcel.county}, ${selectedParcel.state}`], ["Offer", selectedParcel.acquisition_price ? `$${Number(selectedParcel.acquisition_price).toLocaleString()}` : "—"], ["Phone", selectedParcel.phone || "—"], ["Email", selectedParcel.email || "—"]].map(([k, v]) => (
                  <div key={k} className="kv-row"><span style={{ color: "#555" }}>{k}</span><span style={{ color: "#DDD9D0", maxWidth: 160, textAlign: "right", wordBreak: "break-all" }}>{v}</span></div>
                ))}
                <div style={{ marginTop: 12 }}>
                  <div className="sec-label" style={{ marginBottom: 6 }}>Move Stage</div>
                  <select className="stage-sel" value={selectedParcel.stage} onChange={e => moveStage(selectedParcel.id, e.target.value)}>
                    {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="dp-section">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div className="sec-label" style={{ marginBottom: 0 }}>AURA — ID.Land</div>
                  <button className="btn-ghost" style={{ fontSize: 9, padding: "4px 10px" }}
                    onClick={() => { setAuraModal(selectedParcel.id); setAuraForm({ flags: { ...selectedParcel.aura_flags }, notes: selectedParcel.aura_notes || "" }); }}>
                    {selectedParcel.aura_score ? "Edit" : "Assess"}
                  </button>
                </div>
                {selectedParcel.aura_score ? (
                  <div>
                    <span className="badge" style={{ background: selectedParcel.aura_score === "good" ? "#0E1A13" : "#1C1608", color: selectedParcel.aura_score === "good" ? "#3DCB8A" : "#E07B39", marginBottom: 8, display: "inline-block" }}>
                      {selectedParcel.aura_score.toUpperCase()} — {Object.values(selectedParcel.aura_flags).filter(Boolean).length}/5 clear
                    </span>
                    {selectedParcel.aura_notes && <div style={{ fontSize: 10, color: "#555", lineHeight: 1.55, fontStyle: "italic" }}>{selectedParcel.aura_notes}</div>}
                  </div>
                ) : <span style={{ fontSize: 10, color: "#383A3A" }}>Not yet assessed — open ID.Land to review</span>}
              </div>

              <div style={{ flex: 1 }}>
                <div className="dp-section" style={{ borderBottom: "none", paddingBottom: 8 }}>
                  <div className="sec-label">Tasks — {selectedParcel.tasks.filter(t => !t.done).length} open / {selectedParcel.tasks.length} total</div>
                </div>
                {selectedParcel.tasks.map(task => (
                  <div key={task.id}>
                    <div className={`task-row ${task.done ? "done-row" : ""}`} onClick={() => { toggleTask(selectedParcel.id, task.id); setExpandedTask(null); }}>
                      <div className={`cb ${task.done ? "checked" : ""}`}>{task.done ? "✓" : ""}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11, color: task.done ? "#555" : "#CCC9C0", lineHeight: 1.35, textDecoration: task.done ? "line-through" : "none" }}>{task.task_name}</div>
                        <div style={{ display: "flex", gap: 8, marginTop: 3, alignItems: "center" }}>
                          <span style={{ fontSize: 9, color: new Date(task.due_date) < new Date(today()) && !task.done ? "#FF4D4D" : "#444" }}>{task.due_date}</span>
                          {task.instructions && !task.done && (
                            <span style={{ fontSize: 9, color: "#333", cursor: "pointer", letterSpacing: "0.06em", textDecoration: "underline" }}
                              onClick={e => { e.stopPropagation(); setExpandedTask(expandedTask === task.id ? null : task.id); }}>
                              {expandedTask === task.id ? "hide" : "how-to"}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="prio-dot" style={{ background: PRIORITY_COLOR[task.priority] }} />
                    </div>
                    {expandedTask === task.id && (
                      <div className="instr-box" style={{ margin: "0 16px 4px" }}>{task.instructions}</div>
                    )}
                  </div>
                ))}
                {selectedParcel.notes && (
                  <div className="dp-section" style={{ borderTop: "1px solid #191B1B", marginTop: 4 }}>
                    <div className="sec-label">Notes</div>
                    <div style={{ fontSize: 10, color: "#555", lineHeight: 1.6, fontStyle: "italic" }}>{selectedParcel.notes}</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TASKS ── */}
      {view === "tasks" && (
        <div style={{ maxWidth: 740, margin: "0 auto", padding: "24px 24px" }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
            {[["Total Open", allOpenTasks.length, "#DDD9D0"], ["Overdue", overdue, overdue > 0 ? "#FF4D4D" : "#DDD9D0"], ["Urgent", allOpenTasks.filter(t => t.priority === "urgent").length, "#E8C547"]].map(([lbl, val, color]) => (
              <div key={lbl} className="stat-box">
                <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 8 }}>{lbl}</div>
                <div style={{ fontSize: 32, fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.06em", color }}>{val}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
            {[["all", "All"], ["overdue", "Overdue"], ["urgent", "Urgent"], ["high", "High"]].map(([f, lbl]) => (
              <button key={f} className={`filter-btn ${taskFilter === f ? "on" : ""}`} onClick={() => setTaskFilter(f)}>{lbl}</button>
            ))}
          </div>

          {filteredTasks.length === 0 ? (
            <div style={{ textAlign: "center", color: "#3DCB8A", fontSize: 12, padding: "40px 0", letterSpacing: "0.06em" }}>ALL CLEAR</div>
          ) : (
            <div style={{ background: "#0F1010", border: "1px solid #191B1B", borderRadius: 4, overflow: "hidden" }}>
              {filteredTasks.map((task, i) => {
                const isOverdue = new Date(task.due_date) < new Date(today());
                const s = STAGES.find(s => s.key === task.parcel.stage);
                return (
                  <div key={task.id}>
                    <div className="task-row" style={{ borderBottom: i < filteredTasks.length - 1 ? "1px solid #191B1B" : "none" }}
                      onClick={() => toggleTask(task.parcel.id, task.id)}>
                      <div className="cb" />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, color: "#CCC9C0" }}>{task.task_name}</div>
                        <div style={{ fontSize: 9, color: "#444", marginTop: 3 }}>
                          {task.parcel.apn} · {task.parcel.county}, {task.parcel.state}
                          <span style={{ color: isOverdue ? "#FF4D4D" : "#444", marginLeft: 8 }}>{isOverdue ? "OVERDUE · " : ""}{task.due_date}</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {s && <span className="badge" style={{ background: s.color + "18", color: s.color }}>{s.label}</span>}
                        <div className="prio-dot" style={{ background: PRIORITY_COLOR[task.priority] }} />
                      </div>
                    </div>
                    {task.instructions && (
                      <div className="instr-box" style={{ margin: "0 16px 6px 39px" }}>{task.instructions}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── INTAKE ── */}
      {view === "intake" && (
        <div style={{ maxWidth: 520, margin: "0 auto", padding: "32px 24px" }}>
          <div style={{ marginBottom: 26 }}>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: "0.12em", color: "#E8C547" }}>New Accepted Offer</div>
            <div style={{ fontSize: 10, color: "#444", letterSpacing: "0.08em", marginTop: 4 }}>Trigger: seller contacted via call · text · email · virtual mailbox</div>
            <div style={{ fontSize: 10, color: "#2A4030", marginTop: 6, fontStyle: "italic" }}>Process target: 10–14 days from reply to close</div>
          </div>
          {intakeDone ? (
            <div className="success-msg">PARCEL ADDED — {REAL_TASKS.offer_accepted.length} TASKS CREATED · ENTERING PIPELINE</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              {[
                ["APN *", "apn", "e.g. 71508340"],
                ["Listing title", "title", "e.g. 5 Acres – Costilla, CO"],
                ["Seller name", "seller", "Full name"],
                ["Seller phone", "phone", "+1303-555-0000"],
                ["Seller email", "email", "seller@email.com"],
                ["County *", "county", "e.g. Costilla"],
                ["State", "state", "e.g. CO"],
                ["Acres", "size_acres", "e.g. 5"],
                ["Offer price ($)", "acquisition_price", "e.g. 2500"],
              ].map(([lbl, key, ph]) => (
                <div key={key}>
                  <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 5 }}>{lbl}</div>
                  <input className="input-f" placeholder={ph} value={intakeForm[key]} onChange={e => setIntakeForm(f => ({ ...f, [key]: e.target.value }))} />
                </div>
              ))}
              <div>
                <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 5 }}>Initial call notes</div>
                <textarea className="input-f" rows={3} style={{ resize: "vertical" }} placeholder="Land therapy notes, seller motivation, back taxes mentioned..." value={intakeForm.notes} onChange={e => setIntakeForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
              <button className="btn-primary" onClick={submitIntake} style={{ alignSelf: "flex-start", marginTop: 4 }}>Add to Pipeline →</button>
            </div>
          )}
        </div>
      )}

      {/* ── AURA MODAL ── */}
      {auraModal && openParcel && (
        <div className="modal-bg" onClick={() => setAuraModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, letterSpacing: "0.12em", color: "#E8C547", marginBottom: 2 }}>AURA Assessment</div>
            <div style={{ fontSize: 10, color: "#555", marginBottom: 20 }}>APN {openParcel.apn} — {openParcel.title}</div>
            <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>Red flag checklist — check all that are CLEAR</div>
            <div style={{ background: "#0C0D0D", border: "1px solid #1E2020", borderRadius: 3, padding: "4px 12px", marginBottom: 18 }}>
              {AURA_REDFLAGS.map(f => (
                <div key={f.key} className="aura-check" onClick={() => setAuraForm(prev => ({ ...prev, flags: { ...prev.flags, [f.key]: !prev.flags[f.key] } }))}>
                  <div className={`aura-check-box ${auraForm.flags[f.key] ? "checked" : ""}`}>{auraForm.flags[f.key] ? "✓" : ""}</div>
                  <span style={{ fontSize: 11, color: auraForm.flags[f.key] ? "#DDD9D0" : "#555" }}>{f.label}</span>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 6 }}>Notes (terrain, access specifics, red flags)</div>
              <textarea className="input-f" rows={3} style={{ resize: "none" }} placeholder="e.g. Seasonal wash on south edge, not in main buildable area. County road access confirmed."
                value={auraForm.notes} onChange={e => setAuraForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn-primary" onClick={saveAura}>Save Assessment</button>
              <button className="btn-ghost" onClick={() => setAuraModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
