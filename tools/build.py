#!/usr/bin/env python3
"""Build the synthetic SABCS 2026 demo EMR data set (JSON + FHIR-like bundles).
Run:  python3 tools/build.py   (writes ./data). Deterministic. ALL DATA IS SYNTHETIC."""
import json, os, random, datetime as dt, sys, zlib
sys.path.insert(0, os.path.dirname(__file__))
from common import *
import patients_a, patients_b

ROOT = os.path.join(os.path.dirname(__file__), "..", "data")
D = lambda s: dt.date.fromisoformat(s)
iso = lambda d: d.isoformat()
TD = D(TODAY)
DISCLAIMER = "SYNTHETIC DEMO DATA - fictional patient created for the SABCS 2026 demo. Not a real person. No PHI."

SUBTYPE = {
 "M100001": "HR+/HER2-low", "M100002": "HR+/HER2-negative (IHC 0)", "M100003": "HR+/HER2-low, ESR1-mutant", "M100004": "HR+/HER2-negative (early, high-risk)",
 "M100005": "HR+/HER2-low (ISH addendum)", "M100006": "HER2-positive (ER-low)", "M100007": "Triple-negative, gBRCA1", "M100008": "Triple-negative (HER2 0)",
 "M100009": "HR+/HER2-negative, PIK3CA-mutant", "M100010": "HR+/HER2-ultralow, ESR1-mutant", "M100011": "HR+/HER2-negative, gBRCA2", "M100012": "HR+/HER2-negative (early, high-risk)",
 "M100013": "HER2-positive/HR+ (early)", "M100014": "HR+/HER2-negative (early, low-risk)", "M100015": "ER+/PR-, HER2 equivocal (ISH pending)", "M100016": "HR-negative/HER2-low",
 "M100017": "HR+/HER2-low (lobular)", "M100018": "HR+/HER2-negative, gBRCA2 (early)", "M100019": "HER2-positive/HR- (locally advanced)", "M100020": "HR+/HER2-ultralow"}
LANG = {"M100005": "Spanish (interpreter requested)", "M100013": "Spanish (bilingual; prefers Spanish written materials)", "M100002": "English/Spanish"}
def seed_key(mrn):
    """Stable seed for the synthetic generators (randomised vitals/labs, accession numbers).
    Derived from the patient number so re-numbering MRNs (M1000NN) does not change any values."""
    return "DEMO-%04d" % (int(mrn[1:]) - 100000)

DRUGKEY = {"enhertu": "trastuzumab deruxtecan", "kisqali": "ribociclib"}
PA_DRUG_LABEL = {"enhertu": "Trastuzumab deruxtecan (Enhertu)", "kisqali": "Ribociclib (Kisqali)"}

def age(dob, on=TD):
    b = D(dob); return on.year - b.year - ((on.month, on.day) < (b.month, b.day))

def flag(test, v):
    _, unit, lo, hi, _ = LABS[test]
    if not isinstance(v, (int, float)): return ""
    if lo is not None and v < lo: return "L"
    if hi is not None and v > hi: return "H"
    return ""

class Rec:
    def __init__(self, s):
        self.s = s; self.mrn = s["mrn"]; self.n = {}; self.edges = []; self.c = {}
        self.rng = random.Random(seed_key(self.mrn))
    def nid(self, t):
        self.c[t] = self.c.get(t, 0) + 1; return f"{self.mrn}-{t}-{self.c[t]:03d}"
    def add(self, t, fhir, node, rel=None, frm=None):
        node = dict(id=self.nid(t), pmgType=t, resourceType=fhir, **node)
        self.n.setdefault(t, []).append(node)
        if rel: self.edges.append({"from": frm or self.mrn, "rel": rel, "to": node["id"]})
        return node

def build(s):
    r = Rec(s); mrn = s["mrn"]; ins = s["insurance"]; payer = PAYERS[ins["payer"]]
    onc = PROVIDERS[s["oncologist"]]
    pname = f"{s['given']} {s['family']}"
    pid = mrn  # the patient id IS the MRN (M1000NN)
    patient = {"id": pid, "pmgType": "Patient", "resourceType": "Patient", "synthetic": True, "disclaimer": DISCLAIMER,
        "identifier": [{"system": "urn:demo:lone-star-breast-oncology:mrn", "value": mrn}],
        "mrn": mrn, "name": {"given": [s["given"]], "family": s["family"], "text": pname}, "gender": "female", "birthDate": s["dob"], "age": age(s["dob"]),
        "address": s["address"], "telecom": [{"system": "phone", "value": s["phone"], "use": "mobile"}, {"system": "email", "value": f"{s['given'].lower()}.{s['family'].lower()}@example.com"}],
        "preferredLanguage": LANG.get(mrn, "English"), "menopausalStatus": s["menopause"], "ecog": s["ecog"],
        "primaryOncologist": onc["name"], "nurseNavigator": PROVIDERS["PRV-NAV"]["name"], "clinic": CLINIC["name"],
        "emergencyContact": {"name": "Family contact (fictional)", "phone": "(512) 555-01" + mrn[-2:].replace("0", "9", 1)},
        "heightCm": s["height"], "weightKg": s["weight"], "bsaM2": round(((s["height"] * s["weight"]) / 3600) ** 0.5, 2)}
    dx = s["dx"]

    # Providers / facilities / insurance
    prov_ids = {s["oncologist"], "PRV-NAV", "PRV-PA", "PRV-CRC"}
    fac_ids = {"FAC-LSBO-CENTRAL", "FAC-LSBO-INFUSION", "FAC-SYNTH-PATH"}
    insn = r.add("Insurance", "Coverage", {"payer": payer["name"], "payerFictional": True, "plan": ins["plan"], "planType": ins["type"], "memberId": ins["member_id"],
        "groupNumber": ins["group"], "subscriber": "Self", "relationship": "self", "effectiveDate": ins["effective"], "status": "active",
        "eligibilityVerification": ins.get("verification", f"Verified {TODAY} (demo)"), "payerPhone": payer["phone"], "payerFax": payer["fax"],
        "payerPortal": payer.get("portal"), "pharmacyBenefit": "DemoRx PBM (fictional) - BIN 000000 / PCN DEMO",
        "note": payer.get("note")}, "HAS_INSURANCE")

    # Conditions
    side = dx["side"].capitalize()
    cancer = r.add("CancerOccurrence", "Condition", {"code": {"system": "ICD-10-CM", "code": dx["icd10"], "display": f"Malignant neoplasm of {dx['site']} of {dx['side']} female breast"},
        "bodySite": f"{side} breast, {dx['site']}", "laterality": dx["side"], "histology": dx["histology"], "diagnosisDate": dx["date"], "tumorSizeCm": dx.get("size_cm"),
        "clinicalStatus": "active" if s.get("recurrence") or "IV" in s["current_stage"] or "on neoadjuvant" in s["current_stage"] or "incomplete" in s["current_stage"] else "remission/NED (on adjuvant therapy or surveillance)",
        "subtype": SUBTYPE[mrn], "currentStage": s["current_stage"],
        "recurrence": s.get("recurrence")}, "HAS_CANCER")
    r.add("ConditionState", "Condition", {"code": {"system": "ICD-10-CM", "code": dx["icd10"], "display": f"Breast cancer, {dx['side']} ({dx['site']})"}, "category": "oncology-primary", "onsetDate": dx["date"], "clinicalStatus": "active"}, "HAS_CONDITION")
    hr_pos = SUBTYPE[mrn].startswith("HR+") or SUBTYPE[mrn].startswith("ER+") or "/HR+" in SUBTYPE[mrn]
    r.add("ConditionState", "Condition", {"code": {"system": "ICD-10-CM", "code": "Z17.0" if hr_pos else "Z17.1", "display": "Estrogen receptor positive status" if hr_pos else "Estrogen receptor negative status"}, "category": "oncology-status", "onsetDate": dx["date"], "clinicalStatus": "active"}, "HAS_CONDITION")
    for name, code, onset in s["comorbid"]:
        r.add("ConditionState", "Condition", {"code": {"system": "ICD-10-CM", "code": code, "display": name}, "category": "comorbidity", "onsetDate": onset, "clinicalStatus": "active"}, "HAS_CONDITION")
    for site, code, date, method in s["mets"]:
        m = r.add("Metastasis", "Condition", {"site": site, "code": {"system": "ICD-10-CM", "code": code, "display": f"Secondary malignant neoplasm - {site}"}, "diagnosisDate": date, "confirmation": method, "status": "active"}, "HAS_METASTASIS", cancer["id"])
        r.add("ConditionState", "Condition", {"code": m["code"], "category": "oncology-metastasis", "onsetDate": date, "clinicalStatus": "active"}, "HAS_CONDITION")
    # Stage / grade
    r.add("Stage", "Observation", {"type": "clinical", "system": "AJCC 8th edition (anatomic)", "tnm": dx["ctnm"], "stageGroup": dx["cstage"], "date": dx["date"]}, "HAS_STAGE", cancer["id"])
    if dx.get("ptnm"):
        r.add("Stage", "Observation", {"type": "pathologic" if not dx["ptnm"].startswith("yp") else "post-neoadjuvant pathologic", "system": "AJCC 8th edition (anatomic)", "tnm": dx["ptnm"], "stageGroup": dx["pstage"], "date": dx["date"]}, "HAS_STAGE", cancer["id"])
    if s.get("recurrence") or "IV" in s["current_stage"]:
        r.add("Stage", "Observation", {"type": "current", "system": "AJCC 8th edition", "stageGroup": s["current_stage"], "date": (s.get("recurrence") or {}).get("date", dx["date"])}, "HAS_STAGE", cancer["id"])
    r.add("Grade", "Observation", {"system": "Nottingham (modified Scarff-Bloom-Richardson)", "value": dx["grade"], "display": f"Grade {dx['grade']}", "date": dx["date"]}, "HAS_GRADE", cancer["id"])

    # Documents for reports + biomarkers
    docs_by_date = []
    for rep in s["reports"]:
        fac_ids.add(rep["lab"])
        kind = {"pathology": "Pathology report", "ngs": "Genomic profiling report (tissue NGS)", "ctdna": "Genomic profiling report (ctDNA)", "germline": "Germline genetic test report", "genomic": "Genomic assay report"}[rep["kind"]]
        acc = rep["accession"] or f"{'SP' if rep['kind']=='pathology' else 'DS'}-{rep['date'][2:4]}-{zlib.crc32((seed_key(mrn) + rep["date"] + rep["kind"]).encode()) % 90000 + 10000}"
        lines = [f"{FACILITIES[rep['lab']]['name'].upper()}", f"*** {DISCLAIMER} ***", "", f"{kind.upper()}", f"Patient: {pname}    MRN: {mrn}    DOB: {s['dob']}",
                 f"Accession: {acc}    Collected: {rep['date']}    Status: {rep['status'].upper()}", f"Ordering physician: {onc['name']}", "",
                 "SPECIMEN:", f"  {rep['specimen']}", "", "DIAGNOSIS / SUMMARY:", f"  {rep['dx']}"]
        if rep["markers"]:
            lines += ["", "BIOMARKER RESULTS:"] + [f"  {m[0]:<34} {m[1]}  [{m[2]}]  ({m[3]})" for m in rep["markers"]]
        if rep["comment"]:
            lines += ["", "COMMENT:", f"  {rep['comment']}"]
        if rep["kind"] == "pathology" and any(m[0].startswith("HER2") for m in rep["markers"]):
            lines += ["", "HER2 testing performed and interpreted per ASCO/CAP guideline (2023 update). Cold ischemia <1 h; formalin fixation 6-72 h."]
        lines += ["", f"Electronically signed: {PROVIDERS['PRV-TESTA']['name'] if rep['lab']=='FAC-SYNTH-PATH' else 'DemoSeq Laboratory Director (fictional)'}  {rep['date']}"]
        doc = r.add("Document", "DocumentReference", {"type": kind, "title": f"{kind} - {rep['specimen'][:60]}", "date": rep["date"], "status": rep["status"], "accession": acc,
                    "author": PROVIDERS['PRV-TESTA']['name'] if rep['lab']=='FAC-SYNTH-PATH' else "DemoSeq Genomics (fictional)", "facility": FACILITIES[rep["lab"]]["name"], "text": "\n".join(lines)}, "HAS_DOCUMENT")
        for m in rep["markers"]:
            b = r.add("Biomarker", "Observation", {"name": m[0], "value": m[1], "interpretation": m[2], "method": m[3], "specimen": rep["specimen"], "date": rep["date"],
                      "status": "pending" if m[2] == "pending" else "final", "sourceDocument": doc["id"], "category": "germline" if "germline" in m[0] else ("genomic" if rep["kind"] in ("ngs", "ctdna", "genomic") else "IHC/ISH")}, "HAS_BIOMARKER", cancer["id"])
            r.edges.append({"from": b["id"], "rel": "DERIVED_FROM", "to": doc["id"]})

    # Treatment plans + meds
    def med_status(ls):
        return {"completed": "completed", "active": "active", "planned": "intended", "on hold": "on-hold", "pending decision": "intended"}.get(ls, ls)
    for ln in s["lines"]:
        tp = r.add("TreatmentPlan", "CarePlan", {"setting": ln["setting"], "lineOfTherapy": ln["line"], "regimen": ln["regimen"], "intent": ln["intent"] or ("palliative" if ln["setting"] == "metastatic" else "curative"),
                   "startDate": ln["start"], "endDate": ln["end"], "status": ln["status"], "bestResponse": ln["response"], "reasonStopped": ln["stop"], "prescriber": onc["name"]}, "HAS_TREATMENT_PLAN")
        for dname, dose, route, sched in ln["drugs"]:
            brand, code = DRUGS.get(dname, (dname, ""))
            ms = r.add("MedicationState", "MedicationStatement", {"medication": dname, "brand": brand, "code": {"system": "HCPCS" if code.startswith("J") else "route", "code": code},
                       "dose": dose, "route": route, "schedule": sched, "category": "antineoplastic" if dname not in ("goserelin", "leuprolide") else "ovarian function suppression",
                       "startDate": ln["start"], "endDate": ln["end"], "status": med_status(ln["status"]), "regimen": ln["regimen"], "setting": ln["setting"], "lineOfTherapy": ln["line"]}, "HAS_MEDICATION")
            r.edges.append({"from": tp["id"], "rel": "INCLUDES", "to": ms["id"]})
    for name, sig, start in s["support"]:
        r.add("MedicationState", "MedicationStatement", {"medication": name, "dose": sig, "category": "supportive/other", "startDate": start, "endDate": None, "status": "active"}, "HAS_MEDICATION")
    for sub, reac, sev in s["allergies"]:
        r.add("Allergies", "AllergyIntolerance", {"substance": sub, "reaction": reac, "severity": sev, "status": "active", "verification": "confirmed"}, "HAS_ALLERGY")
    if not s["allergies"]:
        r.add("Allergies", "AllergyIntolerance", {"substance": "No known drug allergies", "reaction": None, "severity": None, "status": "active", "verification": "confirmed"}, "HAS_ALLERGY")

    # Procedures
    for p in s["procedures"]:
        fac_ids.add(p["facility"]); prov_ids.add(p["provider"])
        r.add("Procedure", "Procedure", {"name": p["name"], "code": {"system": "CPT", "code": p["cpt"]}, "date": p["date"], "status": p["status"], "detail": p["detail"],
              "performer": PROVIDERS[p["provider"]]["name"], "facility": FACILITIES[p["facility"]]["name"]}, "HAS_PROCEDURE")

    # Imaging
    prov_ids.add("PRV-SAMPLE"); fac_ids.add("FAC-HILL-IMAGING")
    for im in s["imaging"]:
        node = r.add("ImagingStudy", "ImagingStudy", {"modality": im["modality"], "region": im["region"], "date": im["date"], "status": im["status"], "dueDate": im["due"],
                     "overdue": bool(im["status"] in ("ordered",) and im["due"] and D(im["due"]) < TD), "reason": im["reason"],
                     "impression": im["impression"] if im["status"] == "final" else None, "orderDescription": im["impression"] if im["status"] != "final" else None,
                     "facility": FACILITIES["FAC-HILL-IMAGING"]["name"], "readingRadiologist": PROVIDERS["PRV-SAMPLE"]["name"] if im["status"] == "final" else None}, "HAS_IMAGING")
        if im["status"] == "final":
            txt = "\n".join([FACILITIES["FAC-HILL-IMAGING"]["name"].upper(), f"*** {DISCLAIMER} ***", "", f"{im['modality'].upper()} - {im['region'].upper()}",
                             f"Patient: {pname}    MRN: {mrn}    DOB: {s['dob']}    Exam date: {im['date']}", f"Ordering: {onc['name']}", "",
                             f"CLINICAL INDICATION: Breast cancer ({dx['icd10']}); {'restaging' if im['date'] > dx['date'] else 'diagnostic evaluation'}.",
                             "COMPARISON: Prior studies in PACS when available.", "", "FINDINGS:", f"  {im['findings'] or im['impression']}", "", "IMPRESSION:", f"  {im['impression']}", "",
                             f"Electronically signed: {PROVIDERS['PRV-SAMPLE']['name']}  {im['date']}"])
            d = r.add("Document", "DocumentReference", {"type": "Imaging report", "title": f"{im['modality']} {im['region']}", "date": im["date"], "status": "final", "author": PROVIDERS["PRV-SAMPLE"]["name"], "facility": FACILITIES["FAC-HILL-IMAGING"]["name"], "text": txt}, "HAS_DOCUMENT")
            r.edges.append({"from": node["id"], "rel": "HAS_REPORT", "to": d["id"]})

    # Labs
    lp = s["labs"]; last = D(lp["last"])
    dates = [last - dt.timedelta(days=lp["interval"] * k) for k in range(lp["n"] - 1, -1, -1)]
    panel = ["WBC", "ANC", "HGB", "PLT", "CREAT", "AST", "ALT", "TBILI", "ALP", "GLU", "ALB", "CA", "K"]
    if any(k == "MG" for k in lp["over"]): panel.append("MG")
    for i, d in enumerate(dates):
        for t in panel:
            ov = lp["over"].get(t)
            if ov and i >= len(dates) - len(ov):
                v = ov[i - (len(dates) - len(ov))]
            else:
                b = BASE.get(t, 2.0)
                v = b * (1 + r.rng.uniform(-0.08, 0.08))
                v = round(v) if t in ("PLT", "AST", "ALT", "ALP", "GLU") else round(v, 1 if t not in ("CREAT", "TBILI") else 2)
            loinc, unit, lo, hi, disp = LABS[t]
            r.add("Laboratory", "Observation", {"test": disp, "code": {"system": "LOINC", "code": loinc}, "value": v, "unit": unit, "referenceRange": f"{lo if lo is not None else ''}-{hi if hi is not None else ''}",
                  "flag": flag(t, v), "date": iso(d), "panel": "CBC w/ diff" if t in ("WBC", "ANC", "HGB", "PLT") else "CMP", "status": "final"}, "HAS_LAB")
    for t, d, v in lp.get("markers", []):
        loinc, unit, lo, hi, disp = LABS[t]
        r.add("Laboratory", "Observation", {"test": disp, "code": {"system": "LOINC", "code": loinc}, "value": v, "unit": unit, "referenceRange": f"<{hi}", "flag": flag(t, v), "date": d, "panel": "Tumor marker", "status": "final"}, "HAS_LAB")
    for d, t, v in s.get("extra_labs", []):
        loinc, unit, lo, hi, disp = LABS[t]
        r.add("Laboratory", "Observation", {"test": disp, "code": {"system": "LOINC", "code": loinc}, "value": v, "unit": unit,
              "referenceRange": (f"{lo if lo is not None else ''}-{hi if hi is not None else ''}" if (lo or hi) else "see report"), "flag": flag(t, v), "date": d,
              "panel": {"LVEF": "Cardiac function", "QTCF": "ECG"}.get(t, "Chemistry/endocrine"), "status": "final"}, "HAS_LAB")

    # Encounters + vitals
    enc_dates = {}
    for d, typ, reason in s.get("visits", []):
        enc_dates[d] = (typ, reason)
    active_iv = [ln for ln in s["lines"] if ln["status"] == "active" and any(x[2] == "IV" for x in ln["drugs"])]
    for d in dates:
        k = iso(d)
        if k not in enc_dates:
            enc_dates[k] = ("Infusion" if active_iv and D(active_iv[0]["start"]) <= d else "Lab/clinic visit", "Treatment visit with labs" if active_iv else "Follow-up labs")
    consult_date = iso(D(dx["date"]) + dt.timedelta(days=9))
    enc_dates.setdefault(consult_date, ("New patient consult", "New diagnosis of breast cancer"))
    for k in sorted(enc_dates):
        typ, reason = enc_dates[k]
        fac = "FAC-LSBO-INFUSION" if typ in ("Infusion", "Injection") else ("FAC-PECAN-HOSP" if "Hospital" in typ else "FAC-LSBO-CENTRAL")
        fac_ids.add(fac)
        e = r.add("Encounter", "Encounter", {"type": typ, "date": k, "reason": reason, "provider": onc["name"], "facility": FACILITIES[fac]["name"], "status": "finished" if D(k) <= TD else "planned"}, "HAS_ENCOUNTER")
        if typ != "Telephone":
            w = s["weight"] + r.rng.uniform(-1.2, 1.2)
            r.add("Vitals", "Observation", {"date": k, "encounter": e["id"], "bpSystolic": r.rng.randint(112, 138), "bpDiastolic": r.rng.randint(68, 86), "heartRate": r.rng.randint(66, 92),
                  "temperatureC": round(r.rng.uniform(36.4, 37.1), 1), "respiratoryRate": r.rng.randint(14, 18), "spo2": r.rng.randint(95, 99), "weightKg": round(w, 1),
                  "heightCm": s["height"], "bmi": round(w / (s["height"] / 100) ** 2, 1), "painScore": r.rng.randint(0, 3), "ecog": s["ecog"]}, "HAS_VITALS", e["id"])

    # Clinical notes
    encs = r.n["Encounter"]
    last_visit = max([e for e in encs if e["type"] in ("Office visit", "New patient consult", "Survivorship visit") and D(e["date"]) <= TD], key=lambda e: e["date"], default=encs[-1])
    hist = [(dx["date"], f"Diagnosed {side.lower()} breast {dx['histology']}, grade {dx['grade']}, {dx['ctnm']} (clinical stage {dx['cstage']}).")]
    for p in s["procedures"]:
        if p["date"] and p["status"] == "completed": hist.append((p["date"], f"{p['name']}{' - ' + p['detail'] if p['detail'] else ''}."))
    for ln in s["lines"]:
        if ln["start"] and ln["status"] not in ("planned",):
            hist.append((ln["start"], f"{ln['setting'].capitalize()}{' line ' + str(ln['line']) if ln['line'] else ''}: {ln['regimen']} ({ln['start']} - {ln['end'] or 'present'}){'; ' + ln['response'] if ln['response'] else ''}{'; stopped: ' + ln['stop'] if ln['stop'] else ''}."))
    if s.get("recurrence"):
        rc = s["recurrence"]; hist.append((rc["date"], f"{rc['type']}: {rc['detail']} ({rc['interval']})."))
    hist = sorted(h for h in hist if h[0] <= last_visit['date'])
    bms = r.n.get("Biomarker", [])
    latest_lab_date = max(x["date"] for x in r.n["Laboratory"] if x["panel"] in ("CBC w/ diff", "CMP"))
    lab_line = ", ".join(f"{x['test']} {x['value']}{(' ' + x['flag']) if x['flag'] else ''}" for x in r.n["Laboratory"] if x["date"] == latest_lab_date)
    meds_active = [m for m in r.n["MedicationState"] if m["status"] in ("active",)]
    final_imgs = [x for x in r.n["ImagingStudy"] if x["status"] == "final" and x["date"] <= last_visit["date"]]
    last_img = max(final_imgs, key=lambda x: x["date"]) if final_imgs else None
    note = [CLINIC["name"].upper() + " - MEDICAL ONCOLOGY PROGRESS NOTE", f"*** {DISCLAIMER} ***", "",
            f"Patient: {pname}    MRN: {mrn}    DOB: {s['dob']} ({age(s['dob'], D(last_visit['date']))} y)    Payer: {payer['name']} {ins['member_id']}",
            f"Date of service: {last_visit['date']}    Provider: {onc['name']}    Visit: {last_visit['type']} - {last_visit['reason']}", "",
            f"DIAGNOSIS: {side} breast {dx['histology']} ({dx['icd10']}), {SUBTYPE[mrn]}. Current: {s['current_stage']}.", "",
            "ONCOLOGIC HISTORY:"] + [f"  - {d}: {t}" for d, t in hist] + ["", "BIOMARKERS:"] + \
           [f"  - {b['name']}: {b['value']} [{b['interpretation']}] - {b['specimen']}, {b['date']}" for b in bms] + \
           ["", "INTERVAL HISTORY:", "  " + s["hpi"], "", "CURRENT MEDICATIONS:"] + [f"  - {m['medication']} {m['dose']}{' ' + m.get('route','') if m.get('route') else ''}{' ' + m.get('schedule','') if m.get('schedule') else ''}" for m in meds_active] + \
           ["", "ALLERGIES: " + "; ".join(f"{a['substance']}{' (' + a['reaction'] + ')' if a['reaction'] else ''}" for a in r.n["Allergies"]),
            "", f"PHYSICAL EXAM: ECOG {s['ecog']}. " + s["exam"], "", f"LABS ({latest_lab_date}): {lab_line}"]
    if last_img: note += ["", f"IMAGING ({last_img['date']}, {last_img['modality']} {last_img['region']}): {last_img['impression']}"]
    note += ["", "ASSESSMENT:", "  " + s["assessment"], "", "PLAN:"] + [f"  {i+1}. {p}" for i, p in enumerate(s["plan"])] + ["", f"Electronically signed: {onc['name']}  {last_visit['date']}"]
    d = r.add("Document", "DocumentReference", {"type": "Progress note", "title": f"Medical oncology progress note - {last_visit['reason']}", "date": last_visit["date"], "status": "final", "author": onc["name"], "facility": CLINIC["name"], "text": "\n".join(note)}, "HAS_DOCUMENT")
    r.edges.append({"from": last_visit["id"], "rel": "HAS_DOCUMENT", "to": d["id"]})
    cons = next((e for e in encs if e["date"] == consult_date), None)
    initial_bms = [b for b in bms if b["date"] == dx["date"]]
    ctext = [CLINIC["name"].upper() + " - NEW PATIENT CONSULTATION", f"*** {DISCLAIMER} ***", "", f"Patient: {pname}    MRN: {mrn}    DOB: {s['dob']} ({age(s['dob'], D(consult_date))} y)",
             f"Date of service: {consult_date}    Provider: {onc['name']}    Referred by: Dr. Pat Primary (PCP, fictional)", "",
             f"REASON FOR CONSULTATION: Newly diagnosed {side.lower()} breast {dx['histology'].lower()}.", "",
             f"HPI: {age(s['dob'], D(consult_date))}-year-old {s['menopause'].split(' (')[0]} woman with a {dx.get('size_cm')} cm {side.lower()} breast mass ({dx['site']}). Core biopsy {dx['date']}: {dx['histology']}, grade {dx['grade']}.",
             "BIOMARKERS AT DIAGNOSIS: " + ("; ".join(f"{b['name']} {b['value']}" for b in initial_bms) or "see pathology"),
             f"CLINICAL STAGE: {dx['ctnm']} - stage {dx['cstage']}.", "", "PAST MEDICAL HISTORY: " + ("; ".join(c[0] for c in s["comorbid"]) or "None"),
             "FAMILY HISTORY: See genetics documentation.", "SOCIAL: Lives in Central Texas (fictional address). Never smoker. Rare alcohol.", "",
             "ASSESSMENT/PLAN: Discussed diagnosis, staging, biomarker-directed treatment and multidisciplinary plan. Genetic counseling offered. Navigator introduced.", "", f"Electronically signed: {onc['name']}  {consult_date}"]
    d2 = r.add("Document", "DocumentReference", {"type": "Consult note", "title": "New patient consultation", "date": consult_date, "status": "final", "author": onc["name"], "facility": CLINIC["name"], "text": "\n".join(ctext)}, "HAS_DOCUMENT")
    if cons: r.edges.append({"from": cons["id"], "rel": "HAS_DOCUMENT", "to": d2["id"]})

    # Prior auth
    for pa in s["pa"]:
        dk = pa["drug"]; dname = DRUGKEY.get(dk, dk)
        brand, code = DRUGS.get(dname, (dname, ""))
        line_obj = next((ln for ln in s["lines"] if any(x[0] == dname for x in ln["drugs"])), None)
        drug_tuple = next((x for x in (line_obj["drugs"] if line_obj else []) if x[0] == dname), None)
        pol = next((p["id"] for p in PAYER_POLICIES if p["payer"] == payer["name"] and dname.split()[0] in p["drug"].lower()), None)
        rd = r.add("RequestedDrug", "MedicationRequest", {"medication": dname, "label": PA_DRUG_LABEL.get(dk, f"{dname} ({brand})"), "code": {"system": "HCPCS" if code.startswith("J") else "NDC/oral", "code": code},
                   "dose": drug_tuple[1] if drug_tuple else None, "route": drug_tuple[2] if drug_tuple else None, "frequency": drug_tuple[3] if drug_tuple else None,
                   "plannedStart": line_obj["start"] if line_obj else None, "duration": "6 months (initial)" if dk == "enhertu" else ("3 years" if pa["line"].startswith("Adjuvant") and dk == "kisqali" else "12 months"),
                   "siteOfCare": "Lone Star Breast Oncology Infusion Center" if (drug_tuple and drug_tuple[2] == "IV") else "Specialty pharmacy (DemoRx, fictional)",
                   "diagnosis": pa["icd10"], "lineOfTherapy": pa["line"], "prescriber": onc["name"], "prescriberNpi": onc["npi"]})
        pn = r.add("PriorAuth", "Claim", {"use": "preauthorization", "reference": pa["ref"], "payer": payer["name"], "memberId": ins["member_id"], "plan": ins["plan"], "drug": rd["label"], "status": pa["status"],
                   "createdDate": pa["created"], "lineOfTherapy": pa["line"], "icd10Submitted": pa["icd10"], "authorizationNumber": pa.get("auth"), "validityPeriod": pa.get("valid"),
                   "denialReason": pa.get("denial"), "appealDeadline": pa.get("appeal_deadline"), "peerToPeerDeadline": pa.get("p2p_deadline"), "payerPolicy": pol,
                   "payerPortal": payer.get("portal"), "notes": pa["notes"], "history": [{"date": h[0], "event": h[1]} for h in pa["history"]], "requestedDrug": rd["id"],
                   "specialist": PROVIDERS["PRV-PA"]["name"]}, "HAS_PRIOR_AUTH")
        r.edges += [{"from": pn["id"], "rel": "REQUESTS", "to": rd["id"]}, {"from": pn["id"], "rel": "UNDER_COVERAGE", "to": insn["id"]}]
        if pa.get("denial"):
            dl = "\n".join([payer["name"].upper() + " (FICTIONAL PAYER)", f"*** {DISCLAIMER} ***", "", "NOTICE OF ADVERSE BENEFIT DETERMINATION", f"Date: {pa['history'][-1][0]}",
                            f"Member: {pname}   Member ID: {ins['member_id']}   DOB: {s['dob']}", f"Reference: {pa['ref']}", f"Requesting provider: {onc['name']}, {CLINIC['name']}",
                            f"Service requested: {rd['label']} {rd['dose']} {rd['route']} {rd['frequency']}", "", "DECISION: DENIED", "", "REASON:", f"  {pa['denial']}", "",
                            f"Policy applied: {pol} (fictional).", "", "YOUR RIGHTS:", f"  You or your provider may appeal by {pa.get('appeal_deadline')}. Peer-to-peer review may be requested by {pa.get('p2p_deadline')}.",
                            f"  Fax appeals to {payer['fax']}. Phone {payer['phone']}."])
            dd = r.add("Document", "DocumentReference", {"type": "Payer letter", "title": f"Denial letter {pa['ref']}", "date": pa["history"][-1][0], "status": "final", "author": payer["name"], "facility": payer["name"], "text": dl}, "HAS_DOCUMENT")
            r.edges.append({"from": pn["id"], "rel": "HAS_DOCUMENT", "to": dd["id"]})

    # Navigator tasks + inbox
    for t in s["tasks"]:
        overdue = t["status"] in ("open", "missed") and D(t["due"]) < TD
        r.add("NavigatorTask", "Task", {"title": t["title"], "category": t["category"], "dueDate": t["due"], "createdDate": t["created"], "status": t["status"], "overdue": overdue,
              "daysOverdue": (TD - D(t["due"])).days if overdue else 0, "priority": t["priority"], "owner": PROVIDERS[t["owner"]]["name"], "ownerRole": PROVIDERS[t["owner"]]["role"],
              "detail": t["detail"], "patient": pname, "mrn": mrn}, "HAS_TASK")
        prov_ids.add(t["owner"])
    for m in s["inbox"]:
        r.add("InboxItem", "Communication", {"date": m["date"], "type": m["type"], "from": m["frm"], "subject": m["subject"], "body": m["body"], "status": m["status"], "priority": m["priority"],
              "assignedTo": PROVIDERS["PRV-NAV"]["name"] if m["type"] in ("Patient message", "Pharmacy", "Referral") else (PROVIDERS["PRV-PA"]["name"] if m["type"] in ("Payer", "Fax", "Task reminder") else onc["name"]),
              "patient": pname, "mrn": mrn}, "HAS_INBOX_ITEM")

    for pid_ in sorted(prov_ids):
        p = PROVIDERS[pid_]; r.add("Provider", "Practitioner", {"providerId": p["id"], "name": p["name"], "role": p["role"], "specialty": p["specialty"], "npi": p["npi"], "organization": CLINIC["name"] if pid_ not in ("PRV-SAMPLE", "PRV-TESTA", "PRV-CARD") else "Affiliated (fictional)"}, "HAS_PROVIDER")
    for fid in sorted(fac_ids):
        f = FACILITIES[fid]; r.add("Facility", "Location", {"facilityId": f["id"], "name": f["name"], "type": f["type"], "address": f["address"], "phone": f["phone"]}, "RECEIVES_CARE_AT")

    order = ["ConditionState", "CancerOccurrence", "Stage", "Grade", "Biomarker", "Metastasis", "MedicationState", "TreatmentPlan", "Laboratory", "Vitals", "Procedure", "Allergies",
             "Encounter", "ImagingStudy", "Document", "Insurance", "Provider", "Facility", "PriorAuth", "RequestedDrug", "NavigatorTask", "InboxItem"]
    for k in ("Laboratory", "Vitals", "Encounter", "Document"):
        r.n.get(k, []).sort(key=lambda x: x.get("date") or "", reverse=True)
    open_tasks = [t for t in r.n.get("NavigatorTask", []) if t["status"] not in ("done",)]
    summary = {"mrn": mrn, "name": pname, "dob": s["dob"], "age": age(s["dob"]), "sex": "F", "subtype": SUBTYPE[mrn], "diagnosis": f"{side} breast {dx['histology']} ({dx['icd10']})",
               "stage": s["current_stage"], "currentTherapy": "; ".join(ln["regimen"] + f" [{ln['status']}]" for ln in s["lines"] if ln["status"] in ("active", "planned", "on hold", "pending decision")) or "None (workup)",
               "oncologist": onc["name"], "payer": payer["name"], "plan": ins["plan"], "memberId": ins["member_id"], "bluebonnetPortalMember": ins["payer"] == "BBH",
               "priorAuths": [{"ref": p["reference"], "drug": p["drug"], "status": p["status"]} for p in r.n.get("PriorAuth", [])],
               "openTasks": len(open_tasks), "overdueTasks": sum(1 for t in open_tasks if t["overdue"]), "unreadInbox": sum(1 for m in r.n.get("InboxItem", []) if m["status"] == "unread"),
               "scenario": s["scenario"], "useCases": s["use_cases"], "dataQualityFlags": s["messiness"], "ecog": s["ecog"], "lastVisit": last_visit["date"]}
    rec = {"resourceType": "PatientRecord", "schema": "pmg-like-v1", "synthetic": True, "disclaimer": DISCLAIMER, "generated": TODAY, "mrn": mrn, "summary": summary, "Patient": patient}
    for k in order: rec[k] = r.n.get(k, [])
    rec["edges"] = [{"from": pid, "rel": e["rel"], "to": e["to"]} if e["from"] == mrn else e for e in r.edges]
    return rec

def fhir_bundle(rec):
    entries = [{"fullUrl": f"urn:demo:{rec['Patient']['id']}", "resource": rec["Patient"]}]
    for k, v in rec.items():
        if isinstance(v, list) and k not in ("edges",):
            for n in v: entries.append({"fullUrl": f"urn:demo:{n['id']}", "resource": n})
    return {"resourceType": "Bundle", "type": "collection", "id": f"bundle-{rec['mrn']}", "timestamp": TODAY + "T00:00:00Z", "meta": {"tag": [{"code": "SYNTHETIC", "display": DISCLAIMER}]}, "entry": entries}

def main():
    specs = patients_a.P + patients_b.P
    recs = [build(s) for s in specs]
    os.makedirs(os.path.join(ROOT, "patients"), exist_ok=True); os.makedirs(os.path.join(ROOT, "fhir"), exist_ok=True)
    w = lambda p, o: open(os.path.join(ROOT, p), "w").write(json.dumps(o, indent=1, ensure_ascii=False))
    for rec in recs:
        w(f"patients/{rec['mrn']}.json", rec); w(f"fhir/{rec['mrn']}.json", fhir_bundle(rec))
    meta = {"synthetic": True, "disclaimer": "ALL DATA SYNTHETIC - invented for the SABCS 2026 Optimist demo. No real patients, providers, payers or PHI.", "generated": TODAY, "asOfDate": TODAY,
            "clinic": CLINIC, "schema": "pmg-like-v1 (see README)", "count": len(recs)}
    open(os.path.join(ROOT, "patients.json"), "w").write(json.dumps({**meta, "patients": recs}, separators=(",", ":"), ensure_ascii=False))
    w("index.json", {**meta, "patients": [r["summary"] for r in recs], "files": {"all": "patients.json", "perPatient": "patients/{MRN}.json", "fhir": "fhir/{MRN}.json", "tasks": "tasks.json", "payerPolicies": "payer-policies.json"}})
    tasks = [t for r in recs for t in r["NavigatorTask"]]; inbox = [m for r in recs for m in r["InboxItem"]]
    tasks.sort(key=lambda t: (t["status"] == "done", t["dueDate"])); inbox.sort(key=lambda m: m["date"], reverse=True)
    w("tasks.json", {**meta, "tasks": tasks, "inbox": inbox})
    w("payer-policies.json", {**meta, "payers": PAYERS, "policies": PAYER_POLICIES})
    w("reference.json", {**meta, "providers": PROVIDERS, "facilities": FACILITIES})
    print(len(recs), "patients;", len(tasks), "tasks;", len(inbox), "inbox;", sum(len(r["Laboratory"]) for r in recs), "labs;", sum(len(r["Document"]) for r in recs), "documents")

if __name__ == "__main__":
    main()
