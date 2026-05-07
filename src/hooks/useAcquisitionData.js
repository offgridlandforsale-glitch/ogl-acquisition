// ============================================================
// useAcquisitionData.js
// All Supabase queries for the Acquisition Manager dashboard.
// Place at: src/hooks/useAcquisitionData.js
// ============================================================
import { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabaseClient";

// ── PARCELS ────────────────────────────────────────────────
export function useParcels() {
  const [parcels, setParcels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("parcels")
      .select(`
        id, apn, title, stage, size_acres, county, state,
        acquisition_price, aura_score, aura_access, aura_usability,
        aura_recreation, aura_amenities, aura_notes,
        google_drive_folder, notes, created_at, updated_at,
        seller:seller_id ( id, full_name, phone, email )
      `)
      .not("stage", "in", '("acquired","denied","dead","listed","under_contract","sold","defaulted")')
      .order("created_at", { ascending: false });

    if (error) setError(error.message);
    else setParcels(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  // Real-time subscription — board updates instantly when Make changes a stage
  useEffect(() => {
    const channel = supabase
      .channel("parcels-acq")
      .on("postgres_changes", { event: "*", schema: "public", table: "parcels" }, fetch)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [fetch]);

  return { parcels, loading, error, refetch: fetch };
}

// ── TASKS for a specific parcel ────────────────────────────
export function useParcelTasks(parcelId) {
  const [tasks, setTasks] = useState([]);

  const fetch = useCallback(async () => {
    if (!parcelId) return;
    const { data } = await supabase
      .from("tasks")
      .select("id, task_name, done, priority, due_date, instructions, stage_created_at, done_at")
      .eq("parcel_id", parcelId)
      .order("created_at", { ascending: true });
    setTasks(data || []);
  }, [parcelId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { tasks, refetch: fetch };
}

// ── MUTATIONS ──────────────────────────────────────────────

// Move a parcel to a new stage (Make will auto-create tasks via webhook)
export async function updateParcelStage(parcelId, newStage) {
  const { error } = await supabase
    .from("parcels")
    .update({ stage: newStage, updated_at: new Date().toISOString() })
    .eq("id", parcelId);
  if (error) throw new Error(error.message);
}

// Toggle a task done/not-done
export async function toggleTask(taskId, done) {
  const { error } = await supabase
    .from("tasks")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", taskId);
  if (error) throw new Error(error.message);
}

// Save AURA assessment
export async function saveAura(parcelId, flags, notes) {
  const allClear = Object.values(flags).every(Boolean);
  const { error } = await supabase
    .from("parcels")
    .update({
      aura_score: allClear ? "good" : "marginal",
      aura_access: flags.landlocked ? "Access confirmed — not landlocked" : "ACCESS ISSUE",
      aura_usability: flags.grade_ok ? "Grade <15% — usable" : "GRADE ISSUE",
      aura_recreation: flags.no_washes ? "No washes/sinkholes" : "WASH/SINKHOLE ISSUE",
      aura_amenities: flags.no_hazmat ? "No hazmat" : "HAZMAT ISSUE",
      aura_notes: notes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parcelId);
  if (error) throw new Error(error.message);
}

// Create new parcel from intake form
export async function createParcel(formData) {
  // 1. Upsert contact (seller)
  let sellerId = null;
  if (formData.seller || formData.phone) {
    const { data: contact, error: cErr } = await supabase
      .from("contacts")
      .insert({
        full_name: formData.seller || "Unknown",
        role: "seller",
        phone: formData.phone || null,
        email: formData.email || null,
      })
      .select("id")
      .single();
    if (!cErr) sellerId = contact.id;
  }

  // 2. Create parcel
  const { data, error } = await supabase
    .from("parcels")
    .insert({
      apn: formData.apn,
      title: formData.title || `${formData.size_acres} Acres – ${formData.county}, ${formData.state}`,
      county: formData.county,
      state: formData.state,
      size_acres: parseFloat(formData.size_acres) || null,
      acquisition_price: parseFloat(formData.acquisition_price) || null,
      notes: formData.notes || null,
      stage: "offer_accepted",
      seller_id: sellerId,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  // 3. Create initial tasks from templates
  const { data: templates } = await supabase
    .from("task_templates")
    .select("*")
    .eq("stage_trigger", "offer_accepted")
    .eq("active", true)
    .order("sort_order");

  if (templates?.length) {
    const tasks = templates.map(t => ({
      parcel_id: data.id,
      template_id: t.id,
      task_name: t.task_name,
      stage_created_at: "offer_accepted",
      priority: t.priority,
      due_date: new Date(Date.now() + t.due_in_days * 86400000).toISOString().slice(0, 10),
      instructions: t.instructions,
    }));
    await supabase.from("tasks").insert(tasks);
  }

  return data.id;
}

// Add a note to a parcel
export async function addParcelNote(parcelId, text) {
  // Notes are stored as timestamped appends in the notes field
  const ts = new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const { data: current } = await supabase
    .from("parcels")
    .select("notes")
    .eq("id", parcelId)
    .single();

  const existing = current?.notes || "";
  const updated = `[${ts}] ${text}\n${existing}`.trim();

  const { error } = await supabase
    .from("parcels")
    .update({ notes: updated })
    .eq("id", parcelId);
  if (error) throw new Error(error.message);
}
