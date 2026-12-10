// Demo EMR API for the SABCS 2026 Optimist demo. ALL DATA SYNTHETIC.
// Reads the static synthetic EMR on GitHub Pages, returns compact answers, and overlays each
// visitor's simulated actions (kept per demo session in an append-only log). No auth: nothing real here.
// Store: Postgres table demo_emr_events through PostgREST with the function's own service-role key
// (auto-injected in Supabase edge functions); without it (local test) the ntfy.sh keyless log is used.

import MCP_TOOLS from "./tools.json" with { type: "json" };

const DATA = Deno.env.get("DEMO_EMR_DATA") ?? "https://rohanpande001.github.io/sabcs-demo-emr/data/";
const AS_OF = "2026-12-10";
const SESSION_RE = /^emr-[a-z0-9]{10}$/;
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MEMORY_ONLY = Deno.env.get("DEMO_EMR_STORE") === "memory"; // local tests only: one process, lost on restart
const NTFY_PREFIX = "https://ntfy.sh/sabcs-demo-emr-v1-";
const KEEP = "Keep passing this session id to every Demo EMR tool in this conversation so your changes show up.";

type J = any;
class Fail extends Error {}

// ---------- static data with a warm cache ----------
const cache = new Map<string, { t: number; v: J }>();
async function fetchData(name: string): Promise<J> {
  const c = cache.get(name);
  if (c && Date.now() - c.t < 10 * 60_000) return structuredClone(c.v);
  const r = await fetch(DATA + name);
  if (!r.ok) throw new Error(`data ${name}: HTTP ${r.status}`);
  const v = await r.json();
  cache.set(name, { t: Date.now(), v });
  return structuredClone(v);
}

// ---------- session log ----------
function newSession() {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  const b = crypto.getRandomValues(new Uint8Array(10));
  return "emr-" + Array.from(b, (x) => a[x % 36]).join("");
}
function sessionOf(a: J, create = false): [string | null, boolean] {
  const s = String(a.session ?? "").trim().toLowerCase();
  if (s) {
    if (!SESSION_RE.test(s)) throw new Fail("session must look like emr-xxxxxxxxxx (from an earlier action or reset_demo)");
    return [s, false];
  }
  return create ? [newSession(), true] : [null, false];
}
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("");
const sid = (n = 6) => hex(n).slice(0, n).toUpperCase();

// Write-through cache: this instance's own writes are visible at once even if the store lags.
const recent = new Map<string, J[]>();
let lastT = 0;
async function append(session: string, event: J) {
  const t = Math.max(Date.now(), lastT + 1);
  lastT = t;
  event = { ...event, ts: new Date(t).toISOString().slice(0, 19) + "Z", t, eid: hex(4) };
  const mem = recent.get(session) ?? [];
  mem.push(event);
  recent.set(session, mem.slice(-500));
  if (recent.size > 2000) recent.delete(recent.keys().next().value!);
  if (MEMORY_ONLY) return event;
  if (SB_URL && SB_KEY) {
    const r = await fetch(`${SB_URL}/rest/v1/demo_emr_events`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ session, event }),
    });
    if (!r.ok) throw new Error(`store: HTTP ${r.status}`);
  } else {
    const body = JSON.stringify(event);
    const CH = 3000;
    const parts = body.length > CH ? Array.from({ length: Math.ceil(body.length / CH) }, (_, i) => body.slice(i * CH, (i + 1) * CH)) : [body];
    for (let i = 0; i < parts.length; i++) {
      const msg = parts.length === 1 ? body : JSON.stringify({ _c: event.eid, i, n: parts.length, d: parts[i] });
      const r = await fetch(NTFY_PREFIX + session, { method: "POST", body: msg, headers: { Cache: "yes", Firebase: "no" } });
      if (!r.ok) throw new Error(`store: HTTP ${r.status}`);
    }
  }
  return event;
}

async function events(session: string | null): Promise<J[]> {
  if (!session) return [];
  let evs: J[] = [];
  if (MEMORY_ONLY) { /* only the write-through cache below */ } else if (SB_URL && SB_KEY) {
    const r = await fetch(`${SB_URL}/rest/v1/demo_emr_events?session=eq.${session}&select=event&order=id.asc`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    });
    if (!r.ok) throw new Error(`store: HTTP ${r.status}`);
    evs = (await r.json()).map((x: J) => x.event);
  } else {
    const txt = await (await fetch(NTFY_PREFIX + session + "/json?poll=1&since=all")).text();
    const chunks: Record<string, Record<number, string>> = {};
    for (const line of txt.split("\n")) {
      let m: J, e: J;
      try { m = JSON.parse(line); } catch { continue; }
      if (m.event !== "message") continue;
      try { e = JSON.parse(m.message ?? ""); } catch { continue; }
      if (e && e._c) {
        const c = (chunks[e._c] ??= {});
        c[e.i] = e.d;
        if (Object.keys(c).length === e.n) {
          try { evs.push(JSON.parse(Array.from({ length: e.n }, (_, k) => c[k]).join(""))); } catch { /* skip */ }
        }
      } else if (e && e.op) evs.push(e);
    }
  }
  const seen = new Set(evs.map((e) => e.eid));
  for (const e of recent.get(session) ?? []) if (!seen.has(e.eid)) evs.push(e);
  evs.sort((x, y) => (x.t ?? 0) - (y.t ?? 0));
  let last = -1;
  evs.forEach((e, i) => { if (e.op === "reset") last = i; });
  return evs.slice(last + 1);
}

// ---------- overlay ----------
function overdueDays(due?: string) {
  if (!due) return 0;
  const d = Date.parse(due.slice(0, 10)), r = Date.parse(AS_OF);
  return isNaN(d) ? 0 : Math.max(0, Math.round((r - d) / 86400000));
}

function overlayTasks(tasks: J[], inbox: J[], evs: J[]) {
  const bt = new Map(tasks.map((t) => [t.id, t]));
  const bm = new Map(inbox.map((m) => [m.id, m]));
  for (const e of evs) {
    if (e.op === "complete_task" && bt.has(e.task_id)) {
      Object.assign(bt.get(e.task_id), { status: "done", overdue: false, daysOverdue: 0, completedAt: e.ts, completionNote: e.note, _sim: true });
    } else if (e.op === "add_task") {
      const t = { ...e.task, _sim: true };
      tasks.push(t); bt.set(t.id, t);
    } else if (e.op === "reply_inbox" && bm.has(e.item_id)) {
      const m = bm.get(e.item_id);
      m.status = "read";
      if (e.text) (m.replies ??= []).push({ at: e.ts, by: e.by, text: e.text, sent: "simulated" });
    } else if (e.op === "inbox_add") {
      const m = { ...e.item };
      inbox.push(m); bm.set(m.id, m);
    }
  }
  return [tasks, inbox];
}

function overlayRecord(rec: J, evs: J[]) {
  const mrn = rec.mrn;
  const mine = evs.filter((e) => e.mrn === mrn || String(e.task_id ?? "").startsWith(mrn) || String(e.item_id ?? "").startsWith(mrn));
  if (!mine.length) return rec;
  overlayTasks(rec.NavigatorTask ??= [], rec.InboxItem ??= [], mine);
  const pas = new Map((rec.PriorAuth ??= []).map((p: J) => [p.id, p]));
  for (const e of mine) {
    if (e.op === "add_note") (rec.Document ??= []).push(e.doc);
    else if (e.op === "pa_draft" || e.op === "pa_submit") {
      let p: J = pas.get(e.pa_id);
      if (!p && e.pa) { p = { ...e.pa }; rec.PriorAuth.push(p); pas.set(p.id, p); }
      if (!p) continue;
      Object.assign(p, e.set ?? {});
      if (e.draft) p.draftLetter = e.draft;
      p._sim = true;
      (p.simHistory ??= []).push({ at: e.ts, action: e.op.replace("pa_", ""), by: e.by });
    }
  }
  return rec;
}

// ---------- helpers ----------
function clean(x: J): J {
  if (Array.isArray(x)) return x.map(clean);
  if (x && typeof x === "object") {
    const o: J = {};
    for (const [k, v] of Object.entries(x)) {
      if (k.startsWith("_") && k !== "_sim") continue;
      if (v === null || v === undefined || v === "" || v === false && k === "sim" || (Array.isArray(v) && !v.length) || (typeof v === "object" && v && !Array.isArray(v) && !Object.keys(v).length)) continue;
      o[k === "_sim" ? "sim" : k] = clean(v);
    }
    return o;
  }
  return x;
}
const pick = (o: J, ks: string[]) => Object.fromEntries(ks.map((k) => [k, o?.[k]]));
const truthy = (v: J) => v === true || v === "true" || v === "1" || v === 1;
const int = (v: J, d: number) => { const n = parseInt(String(v ?? "")); return isNaN(n) || n <= 0 ? d : Math.min(n, 200); };
const low = (v: J) => String(v ?? "").toLowerCase().trim();

async function roster(): Promise<J[]> { return (await fetchData("index.json")).patients; }

async function resolveMrn(q: J, pts?: J[]) {
  q = String(q ?? "").trim();
  if (!q) throw new Fail("give mrn (M100001..M100020) or a patient name");
  // MRN = "M" + (100000 + N). Accept M100005, 100005, 5, and the retired DEMO-0005 / MRN-0005 forms.
  const m = q.match(/^(?:m|demo-?|mrn-?)?0*(\d{1,6})$/i);
  if (m) {
    let n = +m[1];
    if (n > 100000) n -= 100000;
    if (n >= 1 && n <= 20) return "M" + (100000 + n);
  }
  pts ??= await roster();
  const ql = q.toLowerCase();
  const hits = pts.filter((p) => p.name.toLowerCase().includes(ql) || ql === low(p.memberId) || ql === p.mrn.toLowerCase());
  if (hits.length === 1) return hits[0].mrn;
  if (!hits.length) throw new Fail(`no patient matches '${q}'`);
  throw new Fail("several patients match: " + hits.map((p) => `${p.mrn} ${p.name}`).join(", "));
}

async function record(mrn: string, session: string | null) {
  const rec = await fetchData(`patients/${mrn}.json`);
  return session ? overlayRecord(rec, await events(session)) : rec;
}

function latestLabs(labs: J[], names?: Set<string> | null, n = 1) {
  const by: Record<string, J[]> = {};
  for (const l of [...labs].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))) {
    if (names && !names.has(l.test)) continue;
    const arr = (by[l.test] ??= []);
    if (arr.length < n) arr.push(l);
  }
  return by;
}
const labStr = (l: J) => `${l.value}${l.unit ? " " + l.unit : ""}${l.flag ? ` [${l.flag}]` : ""} (${l.date})`;

const NEG = ["negative", "wild-type", "mss", "low"];
function bmMatch(bms: J[], subtype: string, q: string) {
  q = q.toLowerCase().trim();
  if (subtype.toLowerCase().includes(q)) return true;
  for (const b of bms) {
    const interp = low(b.interpretation);
    const text = `${b.name} ${b.value} ${interp}`.toLowerCase();
    if (!text.includes(q)) continue;
    if (interp.includes("pending") && !q.includes("pending")) continue;
    if (["TMB", "Oncotype DX Recurrence Score"].includes(b.name) || !NEG.some((n) => interp.startsWith(n)) || q === "negative" || q === "wild-type") return true;
    if (interp.includes("her2-low") && interp.includes(q)) return true;
  }
  return false;
}

// ---------- read endpoints ----------
const USE: Record<string, string> = { trial: "trial", prescreen: "trial", pa: "prior auth", "prior auth": "prior auth", prior_auth: "prior auth", navigator: "navigator", nurse: "navigator", teach: "teach", workflow: "teach" };

async function listPatients(a: J) {
  const [idx, tk] = await Promise.all([roster(), fetchData("tasks.json")]);
  const [session] = sessionOf(a);
  const evs = await events(session);
  const [tasks, inbox] = overlayTasks(tk.tasks, tk.inbox, evs);
  const paSim: Record<string, Record<string, string>> = {};
  for (const e of evs) if (e.op === "pa_draft" || e.op === "pa_submit") (paSim[e.mrn] ??= {})[e.drug ?? ""] = e.set.status;
  const q = low(a.query), payer = low(a.payer), dx = low(a.diagnosis), bm = low(a.biomarker);
  let uc = low(a.use_case); uc = USE[uc] ?? uc;
  const full = bm ? Object.fromEntries((await fetchData("patients.json")).patients.map((p: J) => [p.mrn, p])) : null;
  const rows: J[] = [];
  for (const p of idx) {
    if (q && !["name", "mrn", "memberId", "subtype", "diagnosis", "currentTherapy", "scenario"].some((k) => low(p[k]).includes(q))) continue;
    if (payer && !`${p.payer} ${p.memberId}`.toLowerCase().includes(payer)) continue;
    if (dx && !["diagnosis", "subtype", "stage", "scenario"].some((k) => low(p[k]).includes(dx))) continue;
    if (uc && !(p.useCases ?? []).some((u: string) => u.toLowerCase().includes(uc))) continue;
    if (bm && !bmMatch(full![p.mrn].Biomarker, p.subtype, bm)) continue;
    const mt = tasks.filter((t: J) => t.mrn === p.mrn), op = mt.filter((t: J) => t.status === "open"), od = op.filter((t: J) => t.overdue);
    if (truthy(a.overdue_only) && !od.length) continue;
    const pa: Record<string, string> = Object.fromEntries((p.priorAuths ?? []).map((x: J) => [x.drug, x.status]));
    Object.assign(pa, paSim[p.mrn] ?? {});
    rows.push({
      mrn: p.mrn, name: p.name, age: p.age, subtype: p.subtype, stage: p.stage.split(";")[0].split(" (")[0], therapy: p.currentTherapy,
      payer: p.payer, pa: Object.entries(pa).map(([d, s]) => `${d.split(" (")[0]}: ${s}`).join("; "),
      tasks: `${op.length} open/${od.length} overdue`,
      unread: inbox.filter((m: J) => m.mrn === p.mrn && m.status === "unread").length,
      use: truthy(a.detail) ? p.useCases : (p.useCases ?? []).map((u: string) => u.split(":")[0]),
      scenario: truthy(a.detail) ? p.scenario : null,
    });
  }
  return { asOf: AS_OF, synthetic: true, count: rows.length, patients: rows.slice(0, int(a.limit, 20)), session };
}

const SECTIONS = ["summary", "diagnosis", "biomarkers", "treatment", "meds", "labs", "vitals", "notes", "document", "imaging", "prior_auth", "tasks", "inbox", "encounters", "allergies", "insurance", "full"];
const docBrief = (d: J) => ({ id: d.id, date: d.date, type: d.type, title: d.title, author: d.author, sim: d.simulated });

function section(rec: J, s: string, a: J): J {
  const lim = int(a.limit, 0);
  switch (s) {
    case "summary": {
      const sm = { ...rec.summary }, P = rec.Patient;
      delete sm.priorAuths;
      Object.assign(sm, {
        menopausal: P.menopausalStatus, navigator: P.nurseNavigator,
        allergies: (rec.Allergies ?? []).map((x: J) => `${x.substance} (${x.reaction})`),
        mets: (rec.Metastasis ?? []).map((m: J) => m.site),
        priorAuth: (rec.PriorAuth ?? []).map((p: J) => `${p.id}: ${p.drug} - ${p.status}`),
        openTasks: (rec.NavigatorTask ?? []).filter((t: J) => t.status === "open").length,
        overdueTasks: (rec.NavigatorTask ?? []).filter((t: J) => t.status === "open" && t.overdue).length,
        unreadInbox: (rec.InboxItem ?? []).filter((m: J) => m.status === "unread").length,
      });
      return sm;
    }
    case "diagnosis":
      return {
        cancer: (rec.CancerOccurrence ?? []).map((c: J) => ({ ...pick(c, ["histology", "bodySite", "diagnosisDate", "subtype", "currentStage", "recurrence"]), icd10: c.code?.code })),
        stages: (rec.Stage ?? []).map((x: J) => `${x.type}: ${x.tnm} ${x.stageGroup} (${x.date})`),
        grade: (rec.Grade ?? []).map((x: J) => x.display),
        mets: (rec.Metastasis ?? []).map((m: J) => `${m.site} (${m.diagnosisDate}; ${m.confirmation})`),
        conditions: (rec.ConditionState ?? []).map((c: J) => `${c.code.display} [${c.code.code}] ${c.clinicalStatus}`),
      };
    case "biomarkers":
      return [...rec.Biomarker].sort((x: J, y: J) => x.date.localeCompare(y.date)).map((b: J) => `${b.name}: ${b.value} (${b.method ?? b.category}; ${b.date}; src ${b.sourceDocument})`);
    case "treatment":
      return (rec.TreatmentPlan ?? []).map((t: J) => pick(t, ["setting", "lineOfTherapy", "regimen", "startDate", "endDate", "status", "bestResponse", "reasonStopped"]));
    case "meds": {
      let meds = rec.MedicationState ?? [];
      if (truthy(a.active_only)) meds = meds.filter((m: J) => ["active", "intended", "on hold"].includes(m.status));
      return meds.map((m: J) => [`${m.medication} ${m.dose ?? ""} ${m.route ?? ""} ${m.schedule ?? ""}`.replace(/\s+/g, " ").trim(),
        `${m.setting ?? m.category}${m.lineOfTherapy ? " L" + m.lineOfTherapy : ""}`, `${m.status} ${m.startDate ?? ""}->${m.endDate ?? ""}`].join(" | "));
    }
    case "labs": {
      const test = low(a.test);
      const labs = rec.Laboratory ?? [];
      if (test) {
        return labs.filter((l: J) => l.test.toLowerCase().includes(test)).sort((x: J, y: J) => y.date.localeCompare(x.date)).slice(0, lim || 12).map((l: J) => `${l.test}: ${labStr(l)}`);
      }
      const by = latestLabs(labs, null, int(a.per_test, 1));
      return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.map(labStr)]));
    }
    case "vitals":
      return [...(rec.Vitals ?? [])].sort((x: J, y: J) => y.date.localeCompare(x.date)).slice(0, lim || 3)
        .map((x: J) => pick(x, ["date", "bpSystolic", "bpDiastolic", "heartRate", "temperatureC", "spo2", "weightKg", "bmi", "ecog", "painScore"]));
    case "notes": {
      let docs = [...(rec.Document ?? [])].sort((x: J, y: J) => (y.date ?? "").localeCompare(x.date ?? ""));
      const kind = low(a.note_type);
      if (kind) docs = docs.filter((d: J) => `${d.type} ${d.title}`.toLowerCase().includes(kind));
      return docs.slice(0, lim || 30).map(docBrief);
    }
    case "document": {
      const did = String(a.document_id ?? "");
      const d = did ? (rec.Document ?? []).find((d: J) => d.id === did || d.id.endsWith(did)) : null;
      if (!d) throw new Fail("give document_id from section=notes");
      const txt: string = d.text ?? "", mx = int(a.max_chars, 6000);
      return { ...docBrief(d), text: txt.slice(0, mx) + (txt.length > mx ? `... [${txt.length - mx} more chars; raise max_chars]` : "") };
    }
    case "imaging":
      return [...(rec.ImagingStudy ?? [])].sort((x: J, y: J) => (y.date ?? y.dueDate ?? "").localeCompare(x.date ?? x.dueDate ?? ""))
        .map((i: J) => pick(i, ["id", "modality", "region", "date", "status", "dueDate", "overdue", "impression", "orderDescription", "reason"]));
    case "prior_auth":
      return {
        priorAuths: (rec.PriorAuth ?? []).map((p: J) => { const { pmgType, resourceType, use, ...r } = p; return r; }),
        requested: (rec.RequestedDrug ?? []).map((r: J) => ({ ...pick(r, ["label", "dose", "route", "frequency", "plannedStart", "duration", "diagnosis", "lineOfTherapy", "prescriber", "prescriberNpi", "siteOfCare"]), hcpcs: r.code?.code })),
        insurance: (rec.Insurance ?? []).map((i: J) => pick(i, ["payer", "plan", "planType", "memberId", "groupNumber", "payerPhone", "payerFax", "payerPortal"])),
      };
    case "tasks": {
      let ts = rec.NavigatorTask ?? [];
      if (!truthy(a.include_done)) ts = ts.filter((t: J) => t.status === "open");
      return ts.map((t: J) => ({ ...pick(t, ["id", "title", "dueDate", "status", "overdue", "daysOverdue", "priority", "owner", "category", "detail", "completionNote"]), sim: t._sim }));
    }
    case "inbox":
      return [...(rec.InboxItem ?? [])].sort((x: J, y: J) => y.date.localeCompare(x.date)).map((m: J) => pick(m, ["id", "date", "type", "from", "subject", "body", "status", "priority", "assignedTo", "replies"]));
    case "encounters":
      return [...(rec.Encounter ?? [])].sort((x: J, y: J) => y.date.localeCompare(x.date)).slice(0, lim || 10).map((e: J) => `${e.date} ${e.type}: ${e.reason} (${e.provider})`);
    case "allergies":
      return (rec.Allergies ?? []).map((x: J) => `${x.substance}: ${x.reaction} (${x.severity})`);
    case "insurance":
      return (rec.Insurance ?? []).map((i: J) => { const { pmgType, resourceType, id, ...r } = i; return r; });
  }
  throw new Fail("section: " + SECTIONS.join(", "));
}

async function getPatient(a: J) {
  const mrn = await resolveMrn(a.mrn);
  const [session] = sessionOf(a);
  const rec = await record(mrn, session);
  let s = low(a.section || "summary").replace(/[ -]/g, "_");
  s = ({ medications: "meds", pa: "prior_auth", priorauth: "prior_auth", documents: "notes", staging: "diagnosis", lab: "labs" } as J)[s] ?? s;
  if (!SECTIONS.includes(s)) throw new Fail("section: " + SECTIONS.join(", "));
  const res: J = { mrn, name: rec.summary.name, synthetic: true, session };
  if (s === "full") {
    for (const k of ["summary", "diagnosis", "biomarkers", "treatment", "meds", "labs", "imaging", "prior_auth", "tasks", "inbox"]) res[k] = section(rec, k, k === "meds" ? { active_only: true } : {});
    res.notes = section(rec, "notes", { limit: 10 });
    res.hint = "Full note text: section=document with document_id.";
  } else res[s] = section(rec, s, a);
  return res;
}

async function listTasks(a: J) {
  const tk = await fetchData("tasks.json");
  const [session] = sessionOf(a);
  const [tasks] = overlayTasks(tk.tasks, tk.inbox, await events(session));
  const mrn = a.mrn ? await resolveMrn(a.mrn) : null;
  const st = low(a.status || "open"), owner = low(a.owner), cat = low(a.category);
  const rows = tasks.filter((t: J) => (!mrn || t.mrn === mrn) && (st === "all" || t.status === st) && (!truthy(a.overdue_only) || t.overdue)
    && (!owner || `${t.owner} ${t.ownerRole}`.toLowerCase().includes(owner)) && (!cat || low(t.category).includes(cat)));
  rows.sort((x: J, y: J) => (+(x.status !== "open") - +(y.status !== "open")) || (+!x.overdue - +!y.overdue) || ((y.daysOverdue ?? 0) - (x.daysOverdue ?? 0)) || (x.dueDate ?? "").localeCompare(y.dueDate ?? ""));
  return {
    asOf: AS_OF, count: rows.length, overdue: rows.filter((t: J) => t.overdue).length, session,
    tasks: rows.slice(0, int(a.limit, 25)).map((t: J) => ({
      id: t.id, mrn: t.mrn, patient: t.patient, title: t.title, due: t.dueDate, status: t.status, overdue: t.overdue ? `${t.daysOverdue}d` : null,
      pri: t.priority, owner: t.owner, cat: t.category, detail: truthy(a.detail) ? t.detail : null, done_note: t.completionNote, sim: t._sim,
    })),
  };
}

async function listInbox(a: J) {
  const tk = await fetchData("tasks.json");
  const [session] = sessionOf(a);
  const [, inbox] = overlayTasks(tk.tasks, tk.inbox, await events(session));
  const mrn = a.mrn ? await resolveMrn(a.mrn) : null;
  const st = low(a.status || "all"), typ = low(a.type), who = low(a.assigned_to);
  const body = a.include_body === undefined ? true : truthy(a.include_body);
  const rows = inbox.filter((m: J) => (!mrn || m.mrn === mrn) && (st === "all" || m.status === st) && (!typ || m.type.toLowerCase().includes(typ)) && (!who || low(m.assignedTo).includes(who)));
  rows.sort((x: J, y: J) => (+(x.status !== "unread") - +(y.status !== "unread")) || y.date.localeCompare(x.date));
  return {
    count: rows.length, unread: rows.filter((m: J) => m.status === "unread").length, session,
    items: rows.slice(0, int(a.limit, 20)).map((m: J) => ({
      id: m.id, mrn: m.mrn, patient: m.patient, date: m.date, type: m.type, from: m.from, subject: m.subject, body: body ? m.body : null,
      status: m.status, pri: m.priority !== "normal" ? m.priority : null, to: m.assignedTo, replies: m.replies,
    })),
  };
}

async function getPolicy(a: J) {
  const pp = await fetchData("payer-policies.json");
  let pid = low(a.policy_id), payer = low(a.payer);
  const drug = low(a.drug);
  if (a.mrn) {
    const mrn = await resolveMrn(a.mrn);
    const [session] = sessionOf(a);
    const rec = await record(mrn, session);
    const pas = (rec.PriorAuth ?? []).filter((p: J) => p.payerPolicy);
    if (pas.length && !pid) pid = low((pas.find((p: J) => drug && p.drug.toLowerCase().includes(drug)) ?? pas[0]).payerPolicy);
    payer ||= low(rec.summary.payer);
  }
  const hits = pp.policies.filter((p: J) => (!pid || p.id.toLowerCase() === pid) && (!payer || p.payer.toLowerCase().includes(payer)) && (!drug || p.drug.toLowerCase().includes(drug)));
  if (!hits.length) return { count: 0, policies: [], available: pp.policies.map((p: J) => `${p.id}: ${p.payer} - ${p.drug}`) };
  if (hits.length > 1 && !truthy(a.full)) return { count: hits.length, policies: hits.map((p: J) => pick(p, ["id", "payer", "drug", "title"])), hint: "pass policy_id for criteria" };
  return {
    count: hits.length, fictional: true,
    policies: hits.map((p: J) => ({
      ...pick(p, ["id", "payer", "drug", "hcpcs", "title", "criteria", "documentationRequired", "turnaround", "appeal"]),
      contact: pick(Object.values(pp.payers ?? {}).find((x: J) => x.name === p.payer) ?? {}, ["phone", "fax", "portal"]),
    })),
  };
}

const CLASSES: Record<string, string[]> = {
  "CDK4/6i": ["palbociclib", "ribociclib", "abemaciclib"],
  ADC: ["trastuzumab deruxtecan", "sacituzumab", "ado-trastuzumab", "datopotamab"],
  "anti-HER2": ["trastuzumab", "pertuzumab", "tucatinib", "neratinib", "lapatinib", "margetuximab"],
  IO: ["pembrolizumab", "atezolizumab", "nivolumab"],
  PARPi: ["olaparib", "talazoparib"],
  "PI3K/AKT/mTOR": ["alpelisib", "capivasertib", "everolimus", "inavolisib"],
  SERD: ["fulvestrant", "elacestrant", "camizestrant", "imlunestrant"],
  "AI/tamoxifen": ["letrozole", "anastrozole", "exemestane", "tamoxifen"],
  chemo: ["paclitaxel", "docetaxel", "capecitabine", "eribulin", "carboplatin", "gemcitabine", "doxorubicin", "cyclophosphamide", "nab-paclitaxel", "cisplatin", "vinorelbine"],
};
const KEYLABS: Record<string, string> = { "Absolute neutrophil count": "ANC", Hemoglobin: "Hgb", "Platelet count": "Plt", Creatinine: "Cr", AST: "AST", ALT: "ALT", "Total bilirubin": "Tbili", "Hemoglobin A1c": "A1c", "LVEF (echocardiogram)": "LVEF", "QTcF (ECG)": "QTcF", Albumin: "Alb" };
const GENES = ["PIK3CA", "ESR1", "BRCA1 germline", "BRCA2 germline", "AKT1/PTEN", "PD-L1 (22C3 CPS)", "TMB", "MSI", "CDH1", "Oncotype DX Recurrence Score"];
const gshort = (g: string) => g.replace(" germline", " g").replace(" (22C3 CPS)", " CPS").replace("Oncotype DX Recurrence Score", "Oncotype RS");

function facts(rec: J, brief = false) {
  const sm = rec.summary, P = rec.Patient, bms = rec.Biomarker;
  const latest = (n: string) => bms.filter((b: J) => b.name === n).sort((x: J, y: J) => x.date.localeCompare(y.date)).at(-1);
  const bv = (n: string) => { const b = latest(n); return b ? `${b.value} (${b.date.slice(0, 7)})` : null; };
  const her2: Record<string, string> = {};
  for (const k of ["HER2 IHC", "HER2 ISH", "HER2 final (IHC 2+/ISH-)"]) { const v = bv(k); if (v) her2[k] = v; }
  const meds = (rec.MedicationState ?? []).filter((m: J) => m.category === "antineoplastic" && m.status !== "intended");
  const prior: Record<string, string[]> = {};
  for (const [c, names] of Object.entries(CLASSES)) {
    let hit = [...new Set(meds.filter((m: J) => names.some((n) => m.medication.toLowerCase().includes(n))).map((m: J) => m.medication))] as string[];
    if (c === "anti-HER2") hit = hit.filter((x) => !x.includes("deruxtecan") && !x.includes("emtansine"));
    if (hit.length) prior[c] = hit.sort();
  }
  const metLines = (rec.TreatmentPlan ?? []).filter((t: J) => t.setting === "metastatic" && t.status !== "planned").sort((x: J, y: J) => (x.startDate ?? "").localeCompare(y.startDate ?? ""));
  const labs = latestLabs(rec.Laboratory ?? [], new Set(Object.keys(KEYLABS)));
  const lab = Object.fromEntries(Object.entries(labs).map(([k, v]) => [KEYLABS[k], labStr(v[0])]));
  let crcl: number | null = null;
  try { const cr = labs["Creatinine"][0].value; crcl = Math.round((140 - sm.age) * P.weightKg / (72 * cr) * (sm.sex === "F" ? 0.85 : 1)); } catch { /* none */ }
  const mets = rec.Metastasis ?? [];
  const genomics: Record<string, string> = {};
  for (const g of GENES) { const v = bv(g); if (v) genomics[gshort(g)] = v; }
  const setting = mets.length || sm.stage.includes("Stage IV") ? "metastatic" : "early";
  if (brief) {
    return {
      mrn: sm.mrn, name: sm.name, age: sm.age, subtype: sm.subtype, setting, ecog: sm.ecog,
      HER2: Object.entries(her2).map(([k, v]) => `${k} ${v}`).join("; "),
      genomics: Object.entries(genomics).map(([k, v]) => `${k} ${v.split(" (")[0]}`).join("; "),
      mets: mets.map((m: J) => m.site).join(","), metLines: metLines.length, prior: Object.keys(prior).join(","), current: sm.currentTherapy,
    };
  }
  return {
    mrn: sm.mrn, name: sm.name, age: sm.age, sex: sm.sex, menopause: P.menopausalStatus, ecog: sm.ecog, subtype: sm.subtype, stage: sm.stage, setting,
    ER: bv("ER"), PR: bv("PR"), HER2: her2, Ki67: bv("Ki-67"), genomics,
    mets: mets.map((m: J) => m.site === "Brain" ? `Brain (${m.confirmation})` : m.site), brainMets: mets.some((m: J) => m.site === "Brain"),
    metLines: metLines.length,
    lines: metLines.map((t: J) => `L${t.lineOfTherapy}: ${t.regimen} (${(t.startDate ?? "").slice(0, 7)}-${(t.endDate ?? "now").slice(0, 7)}; ${t.reasonStopped ?? t.status})`),
    earlyTx: (rec.TreatmentPlan ?? []).filter((t: J) => ["adjuvant", "neoadjuvant"].includes(t.setting)).map((t: J) => `${t.setting}: ${t.regimen}`),
    priorClasses: prior, current: sm.currentTherapy, labs: lab, CrCl_est: crcl ? `~${crcl} mL/min (Cockcroft-Gault)` : null,
    conditions: (rec.ConditionState ?? []).filter((c: J) => c.category !== "oncology-primary" && c.clinicalStatus === "active").map((c: J) => c.code.display),
    gaps: sm.dataQualityFlags,
  };
}

async function prescreen(a: J) {
  if (a.mrn) {
    const mrn = await resolveMrn(a.mrn);
    const [session] = sessionOf(a);
    return { asOf: AS_OF, synthetic: true, facts: facts(await record(mrn, session)), note: "Facts only; match against trial criteria yourself (search ClinicalTrials.gov live)." };
  }
  const pts = (await fetchData("patients.json")).patients;
  const bm = low(a.biomarker), sub = low(a.subtype), setting = low(a.setting);
  const rows = [];
  for (const p of pts) {
    if (bm && !bmMatch(p.Biomarker, p.summary.subtype, bm)) continue;
    const f: J = facts(p, true);
    if (sub && !f.subtype.toLowerCase().includes(sub)) continue;
    if (setting && setting !== f.setting) continue;
    rows.push(f);
  }
  return { asOf: AS_OF, synthetic: true, count: rows.length, patients: rows, hint: "pass mrn for full eligibility facts" };
}

// ---------- actions (simulated) ----------
function done(session: string, created: boolean, r: J) {
  return { ...r, session, simulated: "Demo only: saved in this demo session, nothing was sent anywhere.", sessionNote: created ? "New demo session started. " + KEEP : null };
}
async function allTasks(session: string | null) {
  const tk = await fetchData("tasks.json");
  return overlayTasks(tk.tasks, tk.inbox, await events(session));
}

async function completeTask(a: J) {
  const tid = String(a.task_id ?? "").trim();
  if (!tid) throw new Fail("task_id is required (from list_tasks)");
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const [tasks] = await allTasks(created ? null : session);
  const t = tasks.find((t: J) => t.id.toLowerCase() === tid.toLowerCase());
  if (!t) throw new Fail(`no task ${tid}; use list_tasks for ids`);
  if (t.status === "done") return done(session, created, { ok: true, task: t.id, status: "done", already: true });
  await append(session, { op: "complete_task", task_id: t.id, mrn: t.mrn, note: String(a.note ?? "").slice(0, 1000), by: a.by ?? "Optimist" });
  return done(session, created, { ok: true, task: t.id, patient: `${t.mrn} ${t.patient}`, title: t.title, status: "done", wasOverdue: t.overdue ? `${t.daysOverdue}d` : null });
}

async function addTask(a: J) {
  const pts = await roster();
  const mrn = await resolveMrn(a.mrn, pts);
  const title = String(a.title ?? "").trim();
  if (!title) throw new Fail("title is required");
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const due = String(a.due_date || AS_OF).slice(0, 10), od = overdueDays(due);
  const t = {
    id: `${mrn}-NavigatorTask-S${sid()}`, pmgType: "NavigatorTask", resourceType: "Task", title: title.slice(0, 300), category: a.category || "Navigation",
    dueDate: due, createdDate: AS_OF, status: "open", overdue: od > 0, daysOverdue: od, priority: low(a.priority || "normal"),
    owner: a.owner || "Taylor Navigator, RN, OCN", ownerRole: a.owner_role || "Nurse Navigator", detail: String(a.detail ?? "").slice(0, 1000),
    patient: pts.find((p) => p.mrn === mrn)!.name, mrn,
  };
  await append(session, { op: "add_task", mrn, task: t });
  return done(session, created, { ok: true, task: pick(t, ["id", "mrn", "patient", "title", "dueDate", "priority", "owner", "category"]) });
}

async function addNote(a: J) {
  const mrn = await resolveMrn(a.mrn);
  const text = String(a.text ?? "").trim();
  if (!text) throw new Fail("text is required");
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const kind = a.note_type || "Progress note";
  const d = {
    id: `${mrn}-Document-S${sid()}`, pmgType: "Document", resourceType: "DocumentReference", type: kind, title: String(a.title || `${kind} (added in demo)`).slice(0, 200),
    date: AS_OF, status: "preliminary", author: a.author || "Optimist (AI assistant) for Dr. Alex Demo, MD", facility: "Lone Star Breast Oncology", simulated: true,
    text: "*** SYNTHETIC DEMO NOTE - added during the demo session ***\n" + text.slice(0, 8000),
  };
  await append(session, { op: "add_note", mrn, doc: d });
  return done(session, created, { ok: true, note: { id: d.id, mrn, title: d.title, type: kind, chars: Math.min(text.length, 8000) } });
}

function findPa(rec: J, a: J) {
  const pas = rec.PriorAuth ?? [];
  const pid = low(a.pa_id), drug = low(a.drug);
  if (pid) {
    const p = pas.find((p: J) => p.id.toLowerCase() === pid || low(p.reference) === pid);
    if (!p) throw new Fail(`no prior auth ${a.pa_id}; have: ` + pas.map((p: J) => `${p.id} ${p.drug}`).join(", "));
    return p;
  }
  if (drug) return pas.filter((p: J) => p.drug.toLowerCase().includes(drug)).at(-1) ?? null;
  if (pas.length === 1) return pas[0];
  if (!pas.length) return null;
  throw new Fail("several prior auths; give pa_id: " + pas.map((p: J) => `${p.id} ${p.drug} (${p.status})`).join(", "));
}
function newPa(rec: J, a: J) {
  const ins = (rec.Insurance ?? [{}])[0];
  const drug = a.drug || rec.RequestedDrug?.[0]?.label;
  if (!drug) throw new Fail("drug is required for a new prior auth");
  return {
    id: `${rec.mrn}-PriorAuth-S${sid()}`, pmgType: "PriorAuth", resourceType: "Claim", use: "preauthorization", payer: ins.payer, memberId: ins.memberId,
    plan: ins.plan, drug, status: "New", createdDate: AS_OF, icd10Submitted: rec.CancerOccurrence?.[0]?.code?.code,
  };
}

async function draftPa(a: J) {
  const mrn = await resolveMrn(a.mrn);
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const rec = await record(mrn, created ? null : session);
  let p = findPa(rec, a);
  const ev: J = { op: "pa_draft", mrn, by: a.by ?? "Optimist" };
  if (!p) { p = newPa(rec, a); ev.pa = p; }
  const kind = low(a.kind) || (low(p.status).includes("denied") ? "appeal" : "request");
  const status = kind === "appeal" ? "Appeal draft ready (simulated)" : "Draft ready (simulated)";
  Object.assign(ev, { pa_id: p.id, drug: p.drug, set: { status, draftKind: kind, draftUpdated: AS_OF }, draft: String(a.letter ?? "").slice(0, 12000) || null });
  await append(session, ev);
  const pol = p.payerPolicy ? (await fetchData("payer-policies.json")).policies.find((x: J) => x.id === p.payerPolicy) : null;
  return done(session, created, {
    ok: true,
    pa: { id: p.id, drug: p.drug, payer: p.payer, memberId: p.memberId, previousStatus: p.status, status, kind, letterSaved: !!a.letter, denialReason: p.denialReason, appealDeadline: p.appealDeadline },
    policy: pol ? { id: pol.id, documentationRequired: pol.documentationRequired } : null,
    next: "Review, then mark_prior_auth_submitted to simulate sending it.",
  });
}

async function submitPa(a: J) {
  const mrn = await resolveMrn(a.mrn);
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const rec = await record(mrn, created ? null : session);
  let p = findPa(rec, a);
  const ev: J = { op: "pa_submit", mrn, by: a.by ?? "Optimist" };
  if (!p) { p = newPa(rec, a); ev.pa = p; }
  const st = low(p.status);
  const appeal = st.includes("denied") || st.includes("appeal") || low(a.kind) === "appeal";
  const ref = appeal && p.reference ? p.reference : `SIM-${String(p.memberId ?? "SIM").split("-")[0]}-PA-${sid(6)}`;
  const method = a.method || (p.payerPortal ? "portal" : "fax");
  const status = appeal ? "Appeal submitted (simulated)" : "Submitted (simulated)";
  Object.assign(ev, { pa_id: p.id, drug: p.drug, set: { status, reference: ref, submittedDate: AS_OF, submissionMethod: method, submissionNote: String(a.note ?? "").slice(0, 1000) || null }, draft: String(a.letter ?? "").slice(0, 12000) || null });
  await append(session, ev);
  await append(session, {
    op: "inbox_add", mrn, item: {
      id: `${mrn}-InboxItem-S${sid()}`, pmgType: "InboxItem", resourceType: "Communication", date: AS_OF, type: "Payer", from: p.payer ?? "Payer",
      subject: `${appeal ? "Appeal" : "PA request"} received - ${p.drug.split(" (")[0]} (${ref})`,
      body: "Simulated acknowledgement: request received and queued for clinical review. (Demo - nothing was sent.)",
      status: "unread", priority: "normal", assignedTo: "Jamie Authson", patient: rec.summary.name, mrn, simulated: true,
    },
  });
  return done(session, created, { ok: true, pa: { id: p.id, drug: p.drug, payer: p.payer, previousStatus: p.status, status, reference: ref, method, submitted: AS_OF } });
}

async function replyInbox(a: J) {
  const iid = String(a.item_id ?? "").trim();
  if (!iid) throw new Fail("item_id is required (from list_inbox)");
  const [session, created] = sessionOf(a, true) as [string, boolean];
  const [, inbox] = await allTasks(created ? null : session);
  const m = inbox.find((m: J) => m.id.toLowerCase() === iid.toLowerCase());
  if (!m) throw new Fail(`no inbox item ${iid}; use list_inbox for ids`);
  const text = String(a.text ?? "").trim().slice(0, 4000);
  await append(session, { op: "reply_inbox", item_id: m.id, mrn: m.mrn, text: text || null, by: a.by ?? "Optimist" });
  return done(session, created, { ok: true, item: m.id, patient: `${m.mrn} ${m.patient}`, subject: m.subject, to: m.from, status: "read", replied: !!text });
}

async function reset(a: J) {
  const [session, created] = sessionOf(a, true) as [string, boolean];
  if (!created) {
    await append(session, { op: "reset" });
    return { ok: true, session, reset: "All demo changes in this session were cleared; data is back to the 2026-12-10 baseline." };
  }
  return { ok: true, session, note: "Fresh demo session (baseline data). " + KEEP };
}


// ---------- MCP (Streamable HTTP, stateless JSON responses) ----------
const BY_NAME: Record<string, H> = {
  list_patients: listPatients, get_patient: getPatient, list_tasks: listTasks, list_inbox: listInbox, get_payer_policy: getPolicy,
  trial_prescreen: prescreen, complete_task: completeTask, add_task: addTask, add_note: addNote, draft_prior_auth: draftPa,
  mark_prior_auth_submitted: submitPa, reply_inbox: replyInbox, reset_demo: reset,
};
const INSTRUCTIONS = "Synthetic SABCS 2026 demo EMR (Lone Star Breast Oncology, as of 2026-12-10, 20 fictional patients). Call reset_demo once, then pass the returned session id to every tool so this visitor's simulated actions show up. Actions are simulated; nothing leaves the demo.";

async function mcpOne(msg: J): Promise<J | null> {
  const { id, method, params } = msg ?? {};
  const ok = (result: J) => ({ jsonrpc: "2.0", id, result });
  const err = (code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (id === undefined || id === null) return null; // notification
  switch (method) {
    case "initialize":
      return ok({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "demo-emr", title: "Demo EMR (synthetic)", version: "1.0.0" }, instructions: INSTRUCTIONS });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: MCP_TOOLS });
    case "tools/call": {
      const h = BY_NAME[params?.name];
      if (!h) return err(-32602, `unknown tool ${params?.name}`);
      const t0 = Date.now();
      try {
        const r = await h({ ...(params?.arguments ?? {}) });
        r.ms = Date.now() - t0;
        return ok({ content: [{ type: "text", text: JSON.stringify(clean(r)) }], isError: false });
      } catch (e) {
        const m = e instanceof Fail ? e.message : `server: ${(e as Error).message?.slice(0, 200)}`;
        return ok({ content: [{ type: "text", text: JSON.stringify({ error: m }) }], isError: true });
      }
    }
    default: return err(-32601, `method not found: ${method}`);
  }
}

async function mcp(req: Request): Promise<Response> {
  const h = { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
  if (req.method === "GET") return new Response("SSE stream not offered", { status: 405, headers: { Allow: "POST, DELETE" } });
  if (req.method === "DELETE") return new Response(null, { status: 204 });
  if (req.method !== "POST") return new Response(null, { status: 405 });
  let body: J;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }), { status: 400, headers: h }); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(mcpOne))).filter((x) => x);
    return out.length ? new Response(JSON.stringify(out), { headers: h }) : new Response(null, { status: 202 });
  }
  const r = await mcpOne(body);
  return r ? new Response(JSON.stringify(r), { headers: h }) : new Response(null, { status: 202 });
}

// ---------- routing ----------
type H = (a: J) => Promise<J>;
const ROUTES: [string, RegExp, H, string[]][] = [
  ["GET", /^\/patients$/, listPatients, []],
  ["GET", /^\/patients\/([^/]+)$/, getPatient, ["mrn"]],
  ["GET", /^\/tasks$/, listTasks, []],
  ["GET", /^\/inbox$/, listInbox, []],
  ["GET", /^\/policies$/, getPolicy, []],
  ["GET", /^\/prescreen$/, prescreen, []],
  ["POST", /^\/tasks$/, addTask, []],
  ["POST", /^\/tasks\/([^/]+)\/complete$/, completeTask, ["task_id"]],
  ["POST", /^\/notes$/, addNote, []],
  ["POST", /^\/prior-auth\/draft$/, draftPa, []],
  ["POST", /^\/prior-auth\/submit$/, submitPa, []],
  ["POST", /^\/inbox\/([^/]+)\/reply$/, replyInbox, ["item_id"]],
  ["POST", /^\/reset$/, reset, []],
];

const json = (o: J, status = 200) => new Response(JSON.stringify(clean(o)), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });

export async function handle(req: Request): Promise<Response> {
  const t0 = Date.now();
  const url = new URL(req.url);
  const path = (url.pathname.replace(/^.*?\/demo-emr(?=\/|$)/, "") || "/").replace(/\/+$/, "") || "/";
  if (path === "/mcp") return mcp(req);
  if (path === "/" || path === "/health") return json({ ok: true, service: "Demo EMR (synthetic, SABCS 2026)", asOf: AS_OF, store: MEMORY_ONLY ? "memory" : SB_URL && SB_KEY ? "postgres" : "ntfy" });
  for (const [method, re, h, names] of ROUTES) {
    const m = path.match(re);
    if (!m || method !== req.method) continue;
    const a: J = Object.fromEntries(url.searchParams);
    if (req.method === "POST") {
      try { Object.assign(a, await req.json()); } catch { /* empty body */ }
    }
    names.forEach((n, i) => (a[n] = decodeURIComponent(m[i + 1])));
    try {
      const r = await h(a);
      r.ms = Date.now() - t0;
      return json(r);
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, 400);
      console.error(e);
      return json({ error: `server: ${(e as Error).message?.slice(0, 200)}` }, 502);
    }
  }
  return json({ error: "not found" }, 404);
}

if (import.meta.main) Deno.serve({ port: Number(Deno.env.get("PORT") ?? 8000) }, handle);
