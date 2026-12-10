/* Lone Star Breast Oncology - synthetic demo EMR (SABCS 2026). Static, no backend. All data invented. */
(function () {
  'use strict';
  var S = { idx: null, recs: {}, ts: null };
  var ASOF = '2026-12-10';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(d) { if (!d) return '—'; var x = new Date(d + 'T12:00:00'); return isNaN(x) ? esc(d) : x.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
  function getJSON(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
  function taskState() { try { return JSON.parse(localStorage.getItem('emr_task_state') || '{}'); } catch (e) { return {}; } }
  function setTaskState(id, st) { var t = taskState(); t[id] = st; localStorage.setItem('emr_task_state', JSON.stringify(t)); }
  function readState() { try { return JSON.parse(localStorage.getItem('emr_read_state') || '{}'); } catch (e) { return {}; } }
  function taskStatus(t) { return taskState()[t.id] || t.status; }
  function inboxStatus(m) { return readState()[m.id] || m.status; }
  function isOverdue(t) { var st = taskStatus(t); return (st === 'open' || st === 'missed' || st === 'in-progress') && t.dueDate < ASOF; }
  function daysOver(t) { return Math.round((new Date(ASOF) - new Date(t.dueDate)) / 864e5); }
  function pill(text, cls, id) { return '<span class="pill ' + (cls || '') + '"' + (id ? ' id="' + id + '"' : '') + '>' + esc(text) + '</span>'; }
  function paCls(s) { s = (s || '').toLowerCase(); return s.indexOf('denied') > -1 ? 'red' : s.indexOf('approved') > -1 ? 'green' : (s.indexOf('pend') > -1 || s.indexOf('review') > -1 || s.indexOf('due') > -1) ? 'amber' : s.indexOf('not submitted') > -1 ? 'purple' : 'gray'; }
  function card(title, body, id, right) { return '<section class="card"' + (id ? ' id="' + id + '"' : '') + '><div class="card-h"><span>' + title + '</span>' + (right || '') + '</div><div class="body">' + body + '</div></section>'; }
  function table(head, rows, id, cls) { return '<div class="table-wrap"><table' + (id ? ' id="' + id + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="muted">None recorded.</td></tr>') + '</tbody></table></div>'; }

  if (!localStorage.getItem('emr_session')) { location.replace('index.html?next=' + encodeURIComponent(location.hash || '#/patients')); return; }
  $('current-user').textContent = 'Signed in: ' + (JSON.parse(localStorage.getItem('emr_session')).user || 'demo.user');
  $('logout-btn').onclick = function () { localStorage.removeItem('emr_session'); location.href = 'index.html'; };
  $('reset-demo-btn').onclick = function () { localStorage.removeItem('emr_task_state'); localStorage.removeItem('emr_read_state'); route(); counts(); };

  function rec(mrn) { if (S.recs[mrn]) return Promise.resolve(S.recs[mrn]); return getJSON('data/patients/' + mrn + '.json').then(function (r) { S.recs[mrn] = r; return r; }); }

  function counts() {
    if (!S.ts) return;
    var un = S.ts.inbox.filter(function (m) { return inboxStatus(m) === 'unread'; }).length;
    var od = S.ts.tasks.filter(isOverdue).length;
    $('nav-inbox-count').textContent = un || ''; $('nav-tasks-count').textContent = od ? od + ' overdue' : '';
  }
  function navActive(k) { ['patients', 'inbox', 'tasks', 'pa', 'data'].forEach(function (n) { var a = $('nav-' + n); if (a) { if (n === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); } }); }

  // ---------------- Patient list
  function viewPatients(q) {
    navActive('patients');
    var uc = ['All use cases', 'Prior auth', 'Trial pre-screen', 'Nurse navigator'];
    var payers = ['All payers'].concat(Array.from(new Set(S.idx.patients.map(function (p) { return p.payer; }))));
    var h = '<h1>Patient list <span class="muted small">(' + S.idx.patients.length + ' synthetic patients)</span></h1>' +
      '<div class="toolbar"><input type="search" id="patient-search" placeholder="Search name, MRN, member ID, subtype, drug…" value="' + esc(q || '') + '" aria-label="Search patients">' +
      '<select id="filter-usecase" aria-label="Filter by use case">' + uc.map(function (u) { return '<option>' + u + '</option>'; }).join('') + '</select>' +
      '<select id="filter-payer" aria-label="Filter by payer">' + payers.map(function (u) { return '<option>' + esc(u) + '</option>'; }).join('') + '</select></div>' +
      '<div class="card"><div id="patient-table-wrap"></div></div>';
    $('main').innerHTML = h;
    function draw() {
      var s = $('patient-search').value.toLowerCase().trim(), u = $('filter-usecase').value, py = $('filter-payer').value;
      var rows = S.idx.patients.filter(function (p) {
        var blob = JSON.stringify(p).toLowerCase();
        return (!s || s.split(/\s+/).every(function (w) { return blob.indexOf(w) > -1; })) && (u === 'All use cases' || p.useCases.join(' ').indexOf(u) > -1) && (py === 'All payers' || p.payer === py);
      }).map(function (p) {
        var pa = p.priorAuths.map(function (a) { return pill(a.drug.split(' (')[0] + ': ' + a.status, paCls(a.status)); }).join(' ');
        return '<tr class="clickable" id="patient-row-' + p.mrn + '" data-mrn="' + p.mrn + '"><td class="nowrap"><a id="patient-link-' + p.mrn + '" href="#/patient/' + p.mrn + '/summary"><b>' + esc(p.name) + '</b></a><div class="small muted">' + p.mrn + ' · ' + fmt(p.dob) + ' (' + p.age + ' y)</div></td>' +
          '<td>' + esc(p.subtype) + '<div class="small muted">' + esc(p.stage) + '</div></td><td class="hide-sm">' + esc(p.currentTherapy) + '</td>' +
          '<td class="hide-sm">' + esc(p.payer) + '<div class="small muted">' + esc(p.memberId) + '</div></td><td>' + (pa || '<span class="muted small">—</span>') + '</td>' +
          '<td class="nowrap">' + (p.overdueTasks ? pill(p.overdueTasks + ' overdue', 'red') : '') + pill(p.openTasks + ' open', 'gray') + '</td></tr>';
      });
      $('patient-table-wrap').innerHTML = table(['Patient', 'Diagnosis / stage', '<span class="hide-sm">Current therapy</span>', '<span class="hide-sm">Payer</span>', 'Prior auth', 'Tasks'], rows, 'patient-table');
      document.querySelectorAll('#patient-table tr.clickable').forEach(function (tr) { tr.onclick = function (e) { if (e.target.tagName !== 'A') location.hash = '#/patient/' + tr.dataset.mrn + '/summary'; }; });
    }
    $('patient-search').oninput = draw; $('filter-usecase').onchange = draw; $('filter-payer').onchange = draw; draw();
  }

  // ---------------- Chart
  var TABS = [['summary', 'Summary'], ['diagnosis', 'Diagnosis & staging'], ['biomarkers', 'Biomarkers'], ['treatment', 'Treatment'], ['meds', 'Medications'], ['labs', 'Labs'], ['vitals', 'Vitals'],
    ['notes', 'Notes'], ['documents', 'Documents'], ['imaging', 'Imaging'], ['pa', 'Prior auth'], ['tasks', 'Tasks & inbox'], ['encounters', 'Encounters'], ['raw', 'Raw JSON']];
  function viewChart(mrn, tab) {
    navActive('patients');
    rec(mrn).then(function (r) {
      var p = r.Patient, sm = r.summary, ins = r.Insurance[0];
      var alg = r.Allergies.map(function (a) { return a.substance; }).join(', ');
      var openT = r.NavigatorTask.filter(function (t) { return taskStatus(t) !== 'done'; });
      var banner = '<div class="ptbanner" id="patient-banner"><span class="nm" id="patient-name">' + esc(p.name.text) + '</span>' +
        '<span class="kv"><b>MRN</b><span id="patient-mrn">' + esc(p.mrn) + '</span></span><span class="kv"><b>DOB</b>' + fmt(p.birthDate) + ' (' + p.age + ' y F)</span>' +
        '<span class="kv"><b>Dx</b>' + esc(sm.subtype) + '</span><span class="kv"><b>Stage</b>' + esc(sm.stage) + '</span>' +
        '<span class="kv"><b>Payer</b>' + esc(ins.payer) + ' · <span id="patient-member-id">' + esc(ins.memberId) + '</span></span><span class="kv"><b>Onc</b>' + esc(p.primaryOncologist) + '</span>' +
        '<span class="kv"><b>Allergies</b><span style="color:' + (alg.indexOf('No known') > -1 ? 'inherit' : 'var(--red)') + '">' + esc(alg) + '</span></span>' + pill('SYNTHETIC', 'red') + '</div>';
      var nav = '<nav class="chartnav" aria-label="Chart sections">' + TABS.map(function (t) {
        var badge = t[0] === 'tasks' && openT.length ? '<span class="pill ' + (openT.some(isOverdue) ? 'red' : 'gray') + '">' + openT.length + '</span>' : t[0] === 'pa' && r.PriorAuth.length ? '<span class="pill ' + paCls(r.PriorAuth[0].status) + '">' + r.PriorAuth.length + '</span>' : '';
        return '<a id="chart-tab-' + t[0] + '" href="#/patient/' + mrn + '/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '><span>' + t[1] + '</span>' + badge + '</a>';
      }).join('') + '</nav>';
      var fn = { summary: tSummary, diagnosis: tDx, biomarkers: tBio, treatment: tTx, meds: tMeds, labs: tLabs, vitals: tVitals, notes: tNotes, documents: tDocs, imaging: tImg, pa: tPA, tasks: tTasks, encounters: tEnc, raw: tRaw }[tab] || tSummary;
      $('main').innerHTML = banner + '<div class="chart">' + nav + '<div id="chart-content" data-tab="' + tab + '">' + fn(r) + '</div></div>';
      document.title = p.name.text + ' (' + mrn + ') · Demo EMR';
      wireChart(r);
    }).catch(function (e) { $('main').innerHTML = '<div class="alert red">Patient not found: ' + esc(mrn) + '</div>'; });
  }
  function latestHer2(r) { var h = r.Biomarker.filter(function (b) { return b.name.indexOf('HER2') === 0; }); return h.length ? h[h.length - 1] : null; }
  function tSummary(r) {
    var sm = r.summary, flags = sm.dataQualityFlags.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var active = r.TreatmentPlan.filter(function (t) { return ['active', 'planned', 'on hold', 'pending decision'].indexOf(t.status) > -1; });
    var bmKey = {}; r.Biomarker.forEach(function (b) { bmKey[b.name] = b; });
    var bmRows = Object.keys(bmKey).map(function (k) { var b = bmKey[k]; return '<tr><td>' + esc(k) + '</td><td>' + esc(b.value) + '</td><td class="small muted">' + fmt(b.date) + '</td></tr>'; });
    var od = r.NavigatorTask.filter(isOverdue);
    var imgOver = r.ImagingStudy.filter(function (i) { return i.overdue; });
    var alerts = (od.length ? '<div class="alert red" id="alert-overdue"><b>' + od.length + ' overdue navigator task(s):</b> ' + od.map(function (t) { return esc(t.title) + ' (due ' + fmt(t.dueDate) + ')'; }).join('; ') + '</div>' : '') +
      (imgOver.length ? '<div class="alert amber"><b>Overdue imaging:</b> ' + imgOver.map(function (i) { return esc(i.modality + ' ' + i.region) + ' (due ' + fmt(i.dueDate) + ')'; }).join('; ') + '</div>' : '') +
      r.PriorAuth.map(function (a) { return '<div class="alert ' + (paCls(a.status) === 'red' ? 'red' : 'blue') + '"><b>Prior auth – ' + esc(a.drug) + ':</b> ' + esc(a.status) + (a.reference ? ' (' + esc(a.reference) + ')' : '') + (a.appealDeadline ? ' · appeal by ' + fmt(a.appealDeadline) : '') + '</div>'; }).join('');
    var lastLabs = {}; r.Laboratory.forEach(function (l) { if (!lastLabs[l.test]) lastLabs[l.test] = l; });
    var keyLabs = ['Absolute neutrophil count', 'Hemoglobin', 'Platelet count', 'Creatinine', 'AST', 'ALT', 'Total bilirubin', 'CA 27-29', 'CA 15-3', 'LVEF (echocardiogram)', 'QTcF (ECG)', 'Hemoglobin A1c', 'TSH'].filter(function (k) { return lastLabs[k]; })
      .map(function (k) { var l = lastLabs[k]; return '<tr><td>' + esc(k) + '</td><td class="flag-' + l.flag + '">' + esc(l.value) + ' ' + esc(l.unit) + ' ' + esc(l.flag) + '</td><td class="small muted">' + fmt(l.date) + '</td></tr>'; });
    return alerts + '<div class="grid2">' +
      card('Scenario (demo)', '<p style="margin-top:0">' + esc(sm.scenario) + '</p><div>' + sm.useCases.map(function (u) { return pill(u, 'purple'); }).join(' ') + '</div>' + (flags ? '<p class="small muted" style="margin-bottom:2px">Data-quality / workflow flags:</p><ul class="small" style="margin-top:0">' + flags + '</ul>' : ''), 'summary-scenario') +
      card('Problem / diagnosis', '<dl class="kv"><dt>Primary</dt><dd>' + esc(sm.diagnosis) + '</dd><dt>Subtype</dt><dd>' + esc(sm.subtype) + '</dd><dt>Current stage</dt><dd>' + esc(sm.stage) + '</dd><dt>Metastatic sites</dt><dd>' + (r.Metastasis.map(function (m) { return esc(m.site); }).join(', ') || 'None') + '</dd><dt>ECOG</dt><dd>' + r.Patient.ecog + '</dd><dt>Menopause</dt><dd>' + esc(r.Patient.menopausalStatus) + '</dd><dt>Language</dt><dd>' + esc(r.Patient.preferredLanguage) + '</dd><dt>Comorbidities</dt><dd>' + r.ConditionState.filter(function (c) { return c.category === 'comorbidity'; }).map(function (c) { return esc(c.code.display); }).join('; ') + '</dd></dl>', 'summary-dx') +
      card('Current / planned therapy', table(['Regimen', 'Setting', 'Start', 'Status'], active.map(function (t) { return '<tr><td>' + esc(t.regimen) + '</td><td>' + esc(t.setting) + (t.lineOfTherapy ? ' L' + t.lineOfTherapy : '') + '</td><td>' + fmt(t.startDate) + '</td><td>' + pill(t.status, t.status === 'active' ? 'green' : 'amber') + '</td></tr>'; })), 'summary-tx') +
      card('Key biomarkers (latest)', table(['Marker', 'Result', 'Date'], bmRows), 'summary-bio') +
      card('Key labs (latest)', table(['Test', 'Value', 'Date'], keyLabs), 'summary-labs') +
      card('Care team & coverage', '<dl class="kv"><dt>Oncologist</dt><dd>' + esc(r.Patient.primaryOncologist) + '</dd><dt>Navigator</dt><dd>' + esc(r.Patient.nurseNavigator) + '</dd><dt>Payer</dt><dd>' + esc(r.Insurance[0].payer) + ' – ' + esc(r.Insurance[0].plan) + '</dd><dt>Member ID</dt><dd>' + esc(r.Insurance[0].memberId) + '</dd><dt>Eligibility</dt><dd>' + esc(r.Insurance[0].eligibilityVerification) + '</dd><dt>Phone</dt><dd>' + esc(r.Patient.telecom[0].value) + '</dd><dt>Address</dt><dd>' + esc(r.Patient.address) + '</dd></dl>', 'summary-team') +
      '</div>';
  }
  function tDx(r) {
    var c = r.CancerOccurrence[0];
    return card('Cancer occurrence', '<dl class="kv"><dt>Diagnosis</dt><dd>' + esc(c.code.display) + ' (' + esc(c.code.code) + ')</dd><dt>Histology</dt><dd>' + esc(c.histology) + '</dd><dt>Site</dt><dd>' + esc(c.bodySite) + '</dd><dt>Diagnosed</dt><dd>' + fmt(c.diagnosisDate) + '</dd><dt>Tumor size</dt><dd>' + esc(c.tumorSizeCm) + ' cm</dd><dt>Status</dt><dd>' + esc(c.clinicalStatus) + '</dd>' +
      (c.recurrence ? '<dt>Recurrence</dt><dd>' + fmt(c.recurrence.date) + ' – ' + esc(c.recurrence.detail) + ' (' + esc(c.recurrence.interval) + ')</dd>' : '') + '</dl>', 'dx-cancer') +
      card('Stage', table(['Type', 'TNM', 'Stage group', 'System', 'Date'], r.Stage.map(function (s) { return '<tr><td>' + esc(s.type) + '</td><td>' + esc(s.tnm || '—') + '</td><td><b>' + esc(s.stageGroup) + '</b></td><td class="small">' + esc(s.system) + '</td><td>' + fmt(s.date) + '</td></tr>'; }), 'stage-table')) +
      card('Grade', r.Grade.map(function (g) { return esc(g.display + ' – ' + g.system); }).join('<br>')) +
      card('Metastases', table(['Site', 'ICD-10', 'Diagnosed', 'Confirmation'], r.Metastasis.map(function (m) { return '<tr><td>' + esc(m.site) + '</td><td>' + esc(m.code.code) + '</td><td>' + fmt(m.diagnosisDate) + '</td><td>' + esc(m.confirmation) + '</td></tr>'; }), 'mets-table')) +
      card('Problem list', table(['Condition', 'ICD-10', 'Category', 'Onset'], r.ConditionState.map(function (c) { return '<tr><td>' + esc(c.code.display) + '</td><td>' + esc(c.code.code) + '</td><td>' + esc(c.category) + '</td><td>' + fmt(c.onsetDate) + '</td></tr>'; }), 'problem-table'));
  }
  function tBio(r) {
    return card('Biomarkers', table(['Marker', 'Result', 'Interpretation', 'Method', 'Specimen', 'Date', 'Status'], r.Biomarker.slice().sort(function (a, b) { return b.date < a.date ? -1 : 1; }).map(function (b) {
      var cls = b.status === 'pending' ? 'amber' : /pathogenic|mutated|positive|low|ultralow/i.test(b.interpretation) && !/negative/i.test(b.interpretation) ? 'purple' : 'gray';
      return '<tr id="biomarker-' + b.id + '"><td><b>' + esc(b.name) + '</b></td><td>' + esc(b.value) + '</td><td>' + pill(b.interpretation, cls) + '</td><td class="small">' + esc(b.method) + '</td><td class="small">' + esc(b.specimen) + '</td><td class="nowrap">' + fmt(b.date) + '</td><td>' + esc(b.status) + '</td></tr>';
    }), 'biomarker-table'), 'biomarkers-card', '<span class="small muted">Source documents in the Documents tab</span>');
  }
  function tTx(r) {
    return card('Lines of therapy', '<ul class="timeline" id="treatment-timeline">' + r.TreatmentPlan.map(function (t) {
      var meds = r.MedicationState.filter(function (m) { return m.regimen === t.regimen && m.startDate === t.startDate; });
      return '<li><b>' + esc(t.setting) + (t.lineOfTherapy ? ' – line ' + t.lineOfTherapy : '') + ': ' + esc(t.regimen) + '</b> ' + pill(t.status, t.status === 'active' ? 'green' : t.status === 'completed' ? 'gray' : 'amber') +
        '<div class="small muted">' + fmt(t.startDate) + ' → ' + (t.endDate ? fmt(t.endDate) : (t.status === 'active' ? 'present' : '—')) + ' · intent: ' + esc(t.intent) + '</div>' +
        (meds.length ? '<div class="small">' + meds.map(function (m) { return esc(m.medication + ' ' + m.dose + ' ' + m.route + ' ' + m.schedule); }).join('; ') + '</div>' : '') +
        (t.bestResponse ? '<div class="small">Response: ' + esc(t.bestResponse) + '</div>' : '') + (t.reasonStopped ? '<div class="small">Stopped: ' + esc(t.reasonStopped) + '</div>' : '') + '</li>';
    }).join('') + '</ul>') + card('Procedures', table(['Date', 'Procedure', 'CPT', 'Detail', 'Status', 'Performer'], r.Procedure.map(function (p) { return '<tr><td class="nowrap">' + fmt(p.date) + '</td><td>' + esc(p.name) + '</td><td>' + esc(p.code.code) + '</td><td>' + esc(p.detail) + '</td><td>' + pill(p.status, p.status === 'completed' ? 'gray' : 'amber') + '</td><td class="small">' + esc(p.performer) + '</td></tr>'; }), 'procedure-table'));
  }
  function tMeds(r) {
    function rows(f) { return r.MedicationState.filter(f).map(function (m) { return '<tr><td><b>' + esc(m.medication) + '</b>' + (m.brand && m.brand !== m.medication ? ' <span class="muted">(' + esc(m.brand) + ')</span>' : '') + '</td><td>' + esc([m.dose, m.route, m.schedule].filter(Boolean).join(' ')) + '</td><td>' + esc(m.category) + '</td><td class="nowrap">' + fmt(m.startDate) + '</td><td class="nowrap">' + fmt(m.endDate) + '</td><td>' + pill(m.status, m.status === 'active' ? 'green' : m.status === 'completed' ? 'gray' : 'amber') + '</td></tr>'; }); }
    var H = ['Medication', 'Dose / sig', 'Category', 'Start', 'End', 'Status'];
    return card('Active & planned medications', table(H, rows(function (m) { return m.status !== 'completed'; }), 'active-meds-table')) + card('Allergies', table(['Substance', 'Reaction', 'Severity'], r.Allergies.map(function (a) { return '<tr><td>' + esc(a.substance) + '</td><td>' + esc(a.reaction || '—') + '</td><td>' + esc(a.severity || '—') + '</td></tr>'; }), 'allergy-table')) + card('Medication history', table(H, rows(function (m) { return m.status === 'completed'; }), 'med-history-table'));
  }
  function tLabs(r) {
    var panels = {}; r.Laboratory.forEach(function (l) { (panels[l.panel] = panels[l.panel] || []).push(l); });
    var out = '';
    ['CBC w/ diff', 'CMP', 'Tumor marker', 'Cardiac function', 'ECG', 'Chemistry/endocrine'].forEach(function (pn) {
      var L = panels[pn]; if (!L) return;
      var dates = Array.from(new Set(L.map(function (l) { return l.date; }))).sort().reverse().slice(0, 8);
      var tests = Array.from(new Set(L.map(function (l) { return l.test; })));
      var rows = tests.map(function (t) {
        var any = L.find(function (l) { return l.test === t; });
        return '<tr><td class="nowrap"><b>' + esc(t) + '</b><div class="small muted">' + esc(any.unit) + ' · ref ' + esc(any.referenceRange) + '</div></td>' + dates.map(function (d) {
          var l = L.find(function (x) { return x.test === t && x.date === d; }); return '<td class="nowrap ' + (l && l.flag ? 'flag-' + l.flag : '') + '">' + (l ? esc(l.value) + (l.flag ? ' ' + l.flag : '') : '') + '</td>';
        }).join('') + '</tr>';
      });
      out += card(pn, table(['Test'].concat(dates.map(function (d) { return '<span class="nowrap">' + fmt(d) + '</span>'; })), rows, 'lab-table-' + pn.toLowerCase().replace(/[^a-z]+/g, '-')));
    });
    return '<p class="small muted">Most recent results on the left. H/L = outside reference range.</p>' + out;
  }
  function tVitals(r) {
    return card('Vital signs', table(['Date', 'BP', 'HR', 'Temp °C', 'RR', 'SpO2', 'Weight kg', 'BMI', 'Pain', 'ECOG'], r.Vitals.map(function (v) { return '<tr><td class="nowrap">' + fmt(v.date) + '</td><td>' + v.bpSystolic + '/' + v.bpDiastolic + '</td><td>' + v.heartRate + '</td><td>' + v.temperatureC + '</td><td>' + v.respiratoryRate + '</td><td>' + v.spo2 + '%</td><td>' + v.weightKg + '</td><td>' + v.bmi + '</td><td>' + v.painScore + '</td><td>' + v.ecog + '</td></tr>'; }), 'vitals-table'));
  }
  function docView(list, r, prefix) {
    var sel = (location.hash.split('?doc=')[1]) || (list[0] && list[0].id);
    var d = list.find(function (x) { return x.id === sel; }) || list[0];
    return '<div class="doclist"><div class="items" id="' + prefix + '-list">' + list.map(function (x) {
      return '<a id="doc-link-' + x.id + '" href="#/patient/' + r.mrn + '/' + prefix + '?doc=' + x.id + '"' + (d && x.id === d.id ? ' class="sel"' : '') + '><b>' + esc(x.title) + '</b><small>' + esc(x.type) + ' · ' + fmt(x.date) + ' · ' + esc(x.author) + '</small></a>';
    }).join('') + '</div><div>' + (d ? card(esc(d.title), '<pre class="doc" id="document-text">' + esc(d.text) + '</pre>', 'document-viewer', '<button class="btn small secondary" onclick="window.print()">Print</button>') : '<p class="muted">No documents.</p>') + '</div></div>';
  }
  function tNotes(r) { return docView(r.Document.filter(function (d) { return /note/i.test(d.type); }), r, 'notes'); }
  function tDocs(r) { return docView(r.Document, r, 'documents'); }
  function tImg(r) {
    return card('Imaging studies', table(['Date', 'Modality', 'Region', 'Status', 'Impression / order'], r.ImagingStudy.slice().sort(function (a, b) { return (b.date || b.dueDate) < (a.date || a.dueDate) ? -1 : 1; }).map(function (i) {
      return '<tr id="imaging-' + i.id + '"><td class="nowrap">' + (i.date ? fmt(i.date) : '<span class="muted">due ' + fmt(i.dueDate) + '</span>') + '</td><td>' + esc(i.modality) + '</td><td>' + esc(i.region) + '</td><td>' + (i.overdue ? pill('OVERDUE', 'red') : pill(i.status, i.status === 'final' ? 'gray' : 'amber')) + '</td><td>' + esc(i.impression || (i.orderDescription + (i.reason ? ' – ' + i.reason : ''))) + '</td></tr>';
    }), 'imaging-table'));
  }
  function tPA(r) {
    if (!r.PriorAuth.length) return card('Prior authorizations', '<p class="muted">No prior authorization requests on file.</p>', 'pa-card');
    return r.PriorAuth.map(function (a) {
      var rd = r.RequestedDrug.find(function (d) { return d.id === a.requestedDrug; }) || {};
      var portal = a.payerPortal ? ' <a class="btn small secondary" target="_blank" rel="noopener" id="pa-portal-link-' + a.id + '" href="' + esc(a.payerPortal) + '">Open payer portal ↗</a>' : '';
      return card('Prior auth – ' + esc(a.drug) + ' ' + pill(a.status, paCls(a.status), 'pa-status-' + a.id), '<div class="grid2"><dl class="kv">' +
        '<dt>Reference</dt><dd>' + esc(a.reference || '— (not yet submitted)') + '</dd><dt>Payer / plan</dt><dd>' + esc(a.payer) + ' – ' + esc(a.plan) + '</dd><dt>Member ID</dt><dd>' + esc(a.memberId) + '</dd>' +
        '<dt>Line</dt><dd>' + esc(a.lineOfTherapy) + '</dd><dt>ICD-10 submitted</dt><dd>' + esc(a.icd10Submitted) + '</dd><dt>Payer policy</dt><dd>' + esc(a.payerPolicy || '—') + '</dd>' +
        (a.authorizationNumber ? '<dt>Auth #</dt><dd>' + esc(a.authorizationNumber) + '</dd><dt>Valid</dt><dd>' + esc(a.validityPeriod) + '</dd>' : '') +
        (a.denialReason ? '<dt>Denial reason</dt><dd style="color:var(--red)">' + esc(a.denialReason) + '</dd><dt>Appeal deadline</dt><dd><b>' + fmt(a.appealDeadline) + '</b></dd><dt>Peer-to-peer by</dt><dd>' + fmt(a.peerToPeerDeadline) + '</dd>' : '') +
        '<dt>PA specialist</dt><dd>' + esc(a.specialist) + '</dd></dl><dl class="kv"><dt>Requested drug</dt><dd>' + esc(rd.label) + '</dd><dt>Code</dt><dd>' + esc((rd.code || {}).code) + '</dd><dt>Dose</dt><dd>' + esc([rd.dose, rd.route, rd.frequency].join(' ')) + '</dd>' +
        '<dt>Planned start</dt><dd>' + fmt(rd.plannedStart) + '</dd><dt>Duration</dt><dd>' + esc(rd.duration) + '</dd><dt>Site of care</dt><dd>' + esc(rd.siteOfCare) + '</dd><dt>Prescriber</dt><dd>' + esc(rd.prescriber) + ' (NPI ' + esc(rd.prescriberNpi || 'n/a') + ')</dd></dl></div>' +
        '<p><b>Notes:</b> ' + esc(a.notes) + '</p><h4 style="margin:8px 0 4px">History</h4><ul class="timeline">' + a.history.map(function (h) { return '<li><b>' + fmt(h.date) + '</b> – ' + esc(h.event) + '</li>'; }).join('') + '</ul>', 'pa-' + a.id, portal);
    }).join('') + '<p class="small muted">Payer criteria (fictional policies): <a href="data/payer-policies.json" target="_blank">data/payer-policies.json</a></p>';
  }
  function taskRows(list, showPt) {
    return list.map(function (t) {
      var st = taskStatus(t), od = isOverdue(t);
      return '<tr id="task-' + t.id + '" class="' + (st === 'done' ? 'done' : '') + '">' + (showPt ? '<td class="nowrap"><a href="#/patient/' + t.mrn + '/tasks">' + esc(t.patient) + '</a><div class="small muted">' + t.mrn + '</div></td>' : '') +
        '<td><b>' + esc(t.title) + '</b>' + (t.detail ? '<div class="small muted">' + esc(t.detail) + '</div>' : '') + '</td><td>' + esc(t.category) + '</td><td class="nowrap">' + fmt(t.dueDate) + (od ? '<div>' + pill(daysOver(t) + ' d overdue', 'red') + '</div>' : '') + '</td>' +
        '<td>' + pill(t.priority, t.priority === 'high' ? 'red' : 'gray') + '</td><td class="small">' + esc(t.owner) + '<div class="muted">' + esc(t.ownerRole) + '</div></td><td>' + pill(st, st === 'done' ? 'green' : st === 'missed' ? 'red' : 'amber') + '</td>' +
        '<td><button class="btn small ' + (st === 'done' ? 'secondary' : '') + '" data-task="' + t.id + '" id="task-toggle-' + t.id + '">' + (st === 'done' ? 'Reopen' : 'Mark done') + '</button></td></tr>';
    });
  }
  function inboxRows(list, showPt) {
    return list.map(function (m) {
      var st = inboxStatus(m);
      return '<tr id="inbox-' + m.id + '"' + (st === 'unread' ? ' style="font-weight:600"' : '') + '><td class="nowrap">' + fmt(m.date) + '</td>' + (showPt ? '<td class="nowrap"><a href="#/patient/' + m.mrn + '/tasks">' + esc(m.patient) + '</a><div class="small muted">' + m.mrn + '</div></td>' : '') +
        '<td>' + pill(m.type, m.priority === 'high' ? 'red' : 'gray') + '</td><td class="small">' + esc(m.from) + '</td><td>' + esc(m.subject) + '<div class="small muted" style="font-weight:400">' + esc(m.body) + '</div></td><td class="small">' + esc(m.assignedTo) + '</td>' +
        '<td><button class="btn small secondary" data-msg="' + m.id + '" id="inbox-toggle-' + m.id + '">' + (st === 'unread' ? 'Mark read' : 'Mark unread') + '</button></td></tr>';
    });
  }
  var TH = ['Task', 'Category', 'Due', 'Priority', 'Owner', 'Status', ''];
  var IH = ['Date', 'Type', 'From', 'Subject', 'Assigned', ''];
  function tTasks(r) {
    var ts = r.NavigatorTask.slice().sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });
    return card('Navigator tasks', table(TH, taskRows(ts, false), 'patient-task-table')) + card('Inbox items', table(IH, inboxRows(r.InboxItem, false), 'patient-inbox-table'));
  }
  function tEnc(r) { return card('Encounters', table(['Date', 'Type', 'Reason', 'Provider', 'Facility', 'Status'], r.Encounter.map(function (e) { return '<tr><td class="nowrap">' + fmt(e.date) + '</td><td>' + esc(e.type) + '</td><td>' + esc(e.reason) + '</td><td class="small">' + esc(e.provider) + '</td><td class="small">' + esc(e.facility) + '</td><td>' + esc(e.status) + '</td></tr>'; }), 'encounter-table')); }
  function tRaw(r) { return card('Raw record (PMG-like JSON)', '<p class="small">Download: <a id="raw-json-link" href="data/patients/' + r.mrn + '.json" target="_blank">data/patients/' + r.mrn + '.json</a> · FHIR-like bundle: <a href="data/fhir/' + r.mrn + '.json" target="_blank">data/fhir/' + r.mrn + '.json</a></p><pre class="doc">' + esc(JSON.stringify(r.summary, null, 2)) + '</pre>'); }
  function wireChart() { wireButtons(function () { route(); }); }
  function wireButtons(after) {
    document.querySelectorAll('[data-task]').forEach(function (b) { b.onclick = function () { var id = b.dataset.task, t = (S.ts.tasks.find(function (x) { return x.id === id; })); setTaskState(id, taskStatus(t) === 'done' ? 'open' : 'done'); counts(); after(); }; });
    document.querySelectorAll('[data-msg]').forEach(function (b) { b.onclick = function () { var id = b.dataset.msg, m = S.ts.inbox.find(function (x) { return x.id === id; }); var rs = readState(); rs[id] = inboxStatus(m) === 'unread' ? 'read' : 'unread'; localStorage.setItem('emr_read_state', JSON.stringify(rs)); counts(); after(); }; });
  }

  // ---------------- Worklists
  function viewTasks() {
    navActive('tasks');
    var f = (location.hash.split('?f=')[1]) || 'open';
    var all = S.ts.tasks.slice().sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });
    var list = all.filter(function (t) { var st = taskStatus(t); return f === 'all' ? true : f === 'overdue' ? isOverdue(t) : f === 'done' ? st === 'done' : st !== 'done'; });
    var cat = {}; all.filter(isOverdue).forEach(function (t) { cat[t.category] = (cat[t.category] || 0) + 1; });
    var stats = '<div class="stats"><div class="stat"><b id="stat-open">' + all.filter(function (t) { return taskStatus(t) !== 'done'; }).length + '</b>Open tasks</div><div class="stat"><b id="stat-overdue" style="color:var(--red)">' + all.filter(isOverdue).length + '</b>Overdue</div>' +
      '<div class="stat"><b>' + all.filter(function (t) { return taskStatus(t) !== 'done' && t.category === 'Prior auth'; }).length + '</b>Open prior-auth tasks</div><div class="stat"><b>' + all.filter(function (t) { return taskStatus(t) !== 'done' && t.dueDate >= ASOF && t.dueDate <= '2026-12-17'; }).length + '</b>Due in next 7 days</div></div>';
    $('main').innerHTML = '<h1>Nurse navigator worklist</h1>' + stats + '<div class="toolbar">' + ['open', 'overdue', 'done', 'all'].map(function (k) { return '<a class="btn small ' + (k === f ? '' : 'secondary') + '" id="task-filter-' + k + '" href="#/tasks?f=' + k + '">' + k[0].toUpperCase() + k.slice(1) + '</a>'; }).join('') +
      '<span class="small muted">Overdue by category: ' + Object.keys(cat).map(function (k) { return esc(k) + ' ' + cat[k]; }).join(' · ') + '</span></div>' + '<div class="card">' + table(['Patient'].concat(TH), taskRows(list, true), 'task-table') + '</div>';
    wireButtons(viewTasks);
  }
  function viewInbox() {
    navActive('inbox');
    var f = (location.hash.split('?f=')[1]) || 'all';
    var list = S.ts.inbox.filter(function (m) { return f === 'all' || (f === 'unread' ? inboxStatus(m) === 'unread' : m.type === decodeURIComponent(f)); });
    var types = Array.from(new Set(S.ts.inbox.map(function (m) { return m.type; })));
    $('main').innerHTML = '<h1>Inbox</h1><div class="toolbar">' + ['all', 'unread'].concat(types).map(function (k) { return '<a class="btn small ' + (k === decodeURIComponent(f) ? '' : 'secondary') + '" href="#/inbox?f=' + encodeURIComponent(k) + '">' + esc(k) + '</a>'; }).join('') + '</div>' +
      '<div class="card">' + table(['Date', 'Patient', 'Type', 'From', 'Subject', 'Assigned', ''], inboxRows(list, true), 'inbox-table') + '</div>';
    wireButtons(viewInbox);
  }
  function viewPA() {
    navActive('pa');
    Promise.all(S.idx.patients.filter(function (p) { return p.priorAuths.length; }).map(function (p) { return rec(p.mrn); })).then(function (rs) {
      var rows = [];
      rs.forEach(function (r) { r.PriorAuth.forEach(function (a) { var rd = r.RequestedDrug.find(function (d) { return d.id === a.requestedDrug; }) || {};
        rows.push('<tr class="clickable" id="pa-row-' + a.id + '" onclick="location.hash=\'#/patient/' + r.mrn + '/pa\'"><td class="nowrap"><b>' + esc(r.Patient.name.text) + '</b><div class="small muted">' + r.mrn + '</div></td><td>' + esc(a.drug) + '</td><td>' + esc(a.payer) + '<div class="small muted">' + esc(a.memberId) + '</div></td><td>' + esc(a.reference || '—') + '</td><td>' + pill(a.status, paCls(a.status)) + '</td><td class="nowrap">' + fmt(a.createdDate) + '</td><td class="nowrap">' + fmt(rd.plannedStart) + '</td><td class="nowrap">' + (a.appealDeadline ? fmt(a.appealDeadline) : '') + '</td></tr>'); }); });
      $('main').innerHTML = '<h1>Prior authorization work queue</h1><p class="small muted">Payer policies (fictional): <a href="data/payer-policies.json" target="_blank">payer-policies.json</a> · Bluebonnet portal: <a href="https://rohanpande001.github.io/bluebonnet-mock-payer/" target="_blank" rel="noopener">mock payer portal ↗</a></p><div class="card">' + table(['Patient', 'Drug', 'Payer', 'Reference', 'Status', 'Created', 'Planned start', 'Appeal by'], rows, 'pa-table') + '</div>';
    });
  }
  function viewData() {
    navActive('data');
    var base = location.href.split('app.html')[0].split('#')[0];
    var links = [['Roster / summary index', 'data/index.json'], ['All patients (full records)', 'data/patients.json'], ['One patient (PMG-like)', 'data/patients/DEMO-0001.json'], ['One patient (FHIR-like Bundle)', 'data/fhir/DEMO-0001.json'], ['Navigator tasks + inbox', 'data/tasks.json'], ['Payer policies (fictional)', 'data/payer-policies.json'], ['Providers & facilities', 'data/reference.json']];
    $('main').innerHTML = '<h1>Data / API (static JSON)</h1>' + card('Endpoints', '<p>All files are public static JSON (no auth). Every record is synthetic.</p>' + table(['What', 'URL'], links.map(function (l) { return '<tr><td>' + l[0] + '</td><td><a href="' + l[1] + '" target="_blank"><code>' + esc(base + l[1]) + '</code></a></td></tr>'; }), 'data-links')) +
      card('Record shape', '<p>Each patient file has <code>summary</code>, <code>Patient</code> and arrays named after PMG node types: ConditionState, CancerOccurrence, Stage, Grade, Biomarker, Metastasis, MedicationState, TreatmentPlan, Laboratory, Vitals, Procedure, Allergies, Encounter, ImagingStudy, Document, Insurance, Provider, Facility, PriorAuth, RequestedDrug, NavigatorTask, InboxItem, plus <code>edges</code> (graph relations). Each node carries <code>pmgType</code> and a FHIR-analog <code>resourceType</code>.</p>');
  }

  // ---------------- Router
  function route() {
    var h = (location.hash || '#/patients').replace(/^#/, ''), path = h.split('?')[0].split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (path[0] === 'patient' && path[1]) return viewChart(path[1].toUpperCase(), path[2] || 'summary');
    if (path[0] === 'tasks') return viewTasks();
    if (path[0] === 'inbox') return viewInbox();
    if (path[0] === 'prior-auth') return viewPA();
    if (path[0] === 'data') return viewData();
    return viewPatients(new URLSearchParams(h.split('?')[1] || '').get('q'));
  }
  Promise.all([getJSON('data/index.json'), getJSON('data/tasks.json')]).then(function (a) {
    S.idx = a[0]; S.ts = a[1]; $('asof').textContent = S.idx.asOfDate; counts(); window.addEventListener('hashchange', route); route();
  }).catch(function (e) { $('main').innerHTML = '<div class="alert red">Could not load data: ' + esc(e.message) + '</div>'; });
})();
