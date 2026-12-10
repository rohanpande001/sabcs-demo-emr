# SABCS 2026 demo EMR — Lone Star Breast Oncology (SYNTHETIC)

> **SYNTHETIC DEMO DATA — NOT REAL PATIENTS.** Every patient, provider, clinic, payer, address, phone and MRN is invented. No real chart, PMG, OncoEMR or payer data was used or copied. Built for the SABCS 2026 Optimist demo.

**Live site:** https://rohanpande001.github.io/sabcs-demo-emr/
**Demo login:** `demo.user` / `OncoDemo#2026` (static site — the login is a client-side gate, not security)
**Raw data (no auth):** [`data/index.json`](https://rohanpande001.github.io/sabcs-demo-emr/data/index.json) (roster + flags) · [`data/patients.json`](https://rohanpande001.github.io/sabcs-demo-emr/data/patients.json) (all full records) · `data/patients/DEMO-00NN.json` · `data/fhir/DEMO-00NN.json` (FHIR-like Bundle) · [`data/tasks.json`](https://rohanpande001.github.io/sabcs-demo-emr/data/tasks.json) (all navigator tasks + inbox) · [`data/payer-policies.json`](https://rohanpande001.github.io/sabcs-demo-emr/data/payer-policies.json) (fictional payer criteria) · `data/reference.json` (providers, facilities)

"As-of" date of the dataset is **2026-12-10** (overdue/due calculations use it).

## What the site does
Static HTML/CSS/JS (no backend), mobile friendly, red synthetic-data banner on every page.
- **Patients**: searchable list (name, MRN, member ID, subtype, drug…), filters by use case and payer.
- **Chart** (`app.html#/patient/DEMO-0005/summary`): Summary, Diagnosis & staging, Biomarkers, Treatment, Medications, Labs (table), Vitals, Notes, Documents (realistic pathology / NGS / germline / imaging / consult / progress-note / payer-letter text), Imaging (with overdue flags), **Prior auth**, Tasks & inbox, Encounters, Raw JSON.
- **Inbox**, **Navigator tasks** (overdue flags, mark done — saved in browser localStorage; "Reset demo" restores), **Prior auth** work queue, **Data / API** page.
- Stable element ids (`#patient-search`, `#patient-row-DEMO-0001`, `#chart-tab-pa`, `#task-table`, …) so a browser agent can drive it.

## Data model (PMG-like graph, JSON + FHIR-like)
Each `data/patients/<MRN>.json` is a `PatientRecord` with `summary`, `Patient`, and arrays named after PMG node types, plus `edges` (graph relations such as `HAS_BIOMARKER`, `HAS_PRIOR_AUTH`, `REQUESTS`, `UNDER_COVERAGE`, `DERIVED_FROM`). Every node has `pmgType`, a FHIR-analog `resourceType`, and an `id` like `DEMO-0001-Biomarker-003`.

| PMG node | FHIR analog | Notes |
|---|---|---|
| Patient | Patient | MRN `DEMO-00NN`; `identifier` also carries the Bluebonnet portal MRN (`MRN-000N`) where applicable |
| ConditionState, CancerOccurrence, Stage, Grade, Metastasis | Condition / Observation | ICD-10, AJCC 8 clinical + pathologic + current stage, Nottingham grade |
| Biomarker | Observation | ER, PR, HER2 IHC/ISH (incl. HER2-low/ultralow), Ki-67, PD-L1 CPS, PIK3CA, ESR1, BRCA1/2 germline, TMB/MSI, Oncotype; each links to its source Document |
| MedicationState, TreatmentPlan | MedicationStatement / CarePlan | Lines of therapy (adjuvant/neoadjuvant/metastatic L1..L4) with dates, response, reason stopped |
| Laboratory, Vitals | Observation | CBC/CMP time series, tumor markers, LVEF, QTcF, A1c, TSH |
| Procedure, Encounter, ImagingStudy | Procedure / Encounter / ImagingStudy | Imaging includes ordered-but-unscheduled / overdue studies |
| Document | DocumentReference | Full report text (pathology, NGS/ctDNA, germline, imaging, notes, payer letters) |
| Allergies, Insurance, Provider, Facility | AllergyIntolerance / Coverage / Practitioner / Location | |
| PriorAuth, RequestedDrug | Claim (preauthorization) / MedicationRequest | status, reference, auth #, denial reason, appeal/P2P deadlines, payer policy id |
| NavigatorTask, InboxItem | Task / Communication | extra (not in PMG): nurse-navigator worklist and inbox |

### Bluebonnet alignment
DEMO-0001..0005 reuse the five members of the [Bluebonnet mock payer portal](https://rohanpande001.github.io/bluebonnet-mock-payer/) (same names, DOBs, member IDs `BBH-100001..100005`, portal MRNs `MRN-0001..0005`, provider Dr. Alex Demo / NPI 1234567893) and the three seeded PAs (`BBH-PA-2026-100101` approved Kisqali; `…100102` Enhertu in review; `…100103` Enhertu denied). Criteria in `data/payer-policies.json` mirror the portal's rules (policies `BB-ONC-0420`, `BB-ONC-0377`). Other payers (Gulf Coast Health, Prairie Mutual, Lone Star Senior Advantage, Texas Demo Medicaid) are fictional with no portal.

## Patient roster
| MRN | Name | Subtype | Payer / member | Scenario | Prior auth | Demos |
|---|---|---|---|---|---|---|
| DEMO-0001 | Jane Sample | HR+/HER2-low | Bluebonnet Health Plan `BBH-100001` | HR+/HER2-low metastatic breast cancer (bone, liver), progressed on 2L capecitabine; Enhertu planned 3L - Bluebonnet PA not yet submitted. | Trastuzumab deruxtecan: Not submitted (draft needed) | Prior auth: Enhertu (Bluebonnet); Trial pre-screen: HR+/HER2-low MBC post-chemo |
| DEMO-0002 | Maria Testcase | HR+/HER2-negative (IHC 0) | Bluebonnet Health Plan `BBH-100002` | De novo HR+/HER2- (IHC 0) bone-only metastatic breast cancer; 1L ribociclib + letrozole started 2026-12-05 after Bluebonnet approval. Monitoring calendar (ECG/LFT) and pending NGS. | Ribociclib: Approved | Nurse navigator: ribociclib monitoring + overdue items; Prior auth: approved Kisqali example (BBH-PA-2026-100101) |
| DEMO-0003 | Linda Placeholder | HR+/HER2-low, ESR1-mutant | Bluebonnet Health Plan `BBH-100003` | HR+/HER2-low (IHC 2+/ISH-) MBC with ESR1 Y537S; post AI+palbociclib, elacestrant, paclitaxel. Enhertu PA BBH-PA-2026-100102 in review. | Trastuzumab deruxtecan: In review | Prior auth: Enhertu in review (Bluebonnet); Trial pre-screen: ESR1-mutant / HER2-low MBC |
| DEMO-0004 | Ann Example | HR+/HER2-negative (early, high-risk) | Bluebonnet Health Plan `BBH-100004` | Premenopausal high-risk early HR+/HER2- (stage IIB, pN1a, grade 3, Ki-67 35%) after mastectomy, ddAC-T and PMRT; adjuvant ribociclib (NATALEE) + OFS/AI planned - Kisqali PA not yet started. | Ribociclib: Not submitted (draft needed) | Prior auth: Kisqali adjuvant (Bluebonnet); Nurse navigator: ECG/estradiol before ribociclib |
| DEMO-0005 | Rosa Fictitious | HR+/HER2-low (ISH addendum) | Bluebonnet Health Plan `BBH-100005` | HR+ MBC (liver, bone) after ribociclib+AI and capecitabine; Enhertu PA BBH-PA-2026-100103 DENIED (HER2 'not documented', no prior therapy listed). ISH addendum now shows HER2-low - appeal needed. | Trastuzumab deruxtecan: Denied | Prior auth: Enhertu DENIED -> appeal letter (Bluebonnet); Nurse navigator: appeal/P2P deadlines |
| DEMO-0006 | Patricia Mockwell | HER2-positive (ER-low) | Gulf Coast Health `GCH-4410021` | De novo HER2+ MBC (liver, bone) with new brain metastases after 1L THP; SRS done; Enhertu 2L PA pended by Gulf Coast for an echo within 3 months - echo overdue. | Trastuzumab deruxtecan: Pended - information requested | Prior auth: Enhertu HER2+ (pended - missing LVEF); Nurse navigator: overdue echo; Trial pre-screen: HER2+ brain mets |
| DEMO-0007 | Grace Fakerson | Triple-negative, gBRCA1 | Prairie Mutual Insurance `PMI-7720145` | Germline BRCA1 carrier with stage IIB TNBC; KEYNOTE-522 with residual disease (RCB-II); now adjuvant pembrolizumab + olaparib. Immune hypothyroidism; overdue TSH and RRSO referral. | olaparib: Approved | Nurse navigator: irAE thyroid labs, genetics cascade, RRSO referral; Trial pre-screen: residual TNBC / gBRCA |
| DEMO-0008 | Dorothy Synthetica | Triple-negative (HER2 0) | Lone Star Senior Advantage `LSSA-30088412` | Metastatic TNBC (lung, mediastinal nodes) on 2L sacituzumab govitecan after pembro + nab-paclitaxel; neutropenia with dose reduction; restaging CT overdue. | sacituzumab govitecan: Approved | Nurse navigator: overdue restaging CT, G-CSF; Trial pre-screen: TNBC after prior ADC/IO |
| DEMO-0009 | Helen Notreal | HR+/HER2-negative, PIK3CA-mutant | Prairie Mutual Insurance `PMI-7720588` | HR+/HER2- MBC with PIK3CA H1047R; progressed on 1L letrozole + ribociclib (09/2026). Deciding 2L: PI3K-alpha trial vs capivasertib + fulvestrant. Prediabetes (A1c 6.1). | — | Trial pre-screen: PIK3CA-mutant HR+/HER2- MBC (2L); Teach-me-your-workflow: research coordinator pre-screen |
| DEMO-0010 | Barbara Testwell | HR+/HER2-ultralow, ESR1-mutant | Lone Star Senior Advantage `LSSA-30091277` | HR+/HER2-ultralow bone-only MBC with ESR1 D538G on 2L elacestrant (since 06/2026); CA 27-29 creeping up; restaging due 12/15. | — | Trial pre-screen: ESR1-mutant MBC; Nurse navigator: upcoming restaging |
| DEMO-0011 | Susan Placebo | HR+/HER2-negative, gBRCA2 | Gulf Coast Health `GCH-4412907` | Germline BRCA2 carrier (found only at recurrence) with HR+/HER2- MBC; 2L olaparib with anemia; monthly CBC overdue. | olaparib: Approved | Nurse navigator: overdue CBC on olaparib, transfusion threshold; Trial pre-screen: gBRCA2 HR+ MBC |
| DEMO-0012 | Karen Dummy | HR+/HER2-negative (early, high-risk) | Prairie Mutual Insurance `PMI-7731034` | High-risk early HR+/HER2- stage IIIA (pN2a) on adjuvant abemaciclib + letrozole (monarchE) with diarrhea/dose reduction; 6-month reauthorization overdue; DEXA overdue. | abemaciclib: Reauthorization due | Nurse navigator: PA reauthorization + overdue DEXA + LFTs |
| DEMO-0013 | Nancy Fictional | HER2-positive/HR+ (early) | Texas Demo Medicaid `TDM-55120773` | Early HER2+/HR+ stage IIA with residual disease after TCHP; adjuvant T-DM1 (C8 of 14) + tamoxifen. Echo overdue (q3 months), mild thrombocytopenia. | ado-trastuzumab emtansine: Approved | Nurse navigator: overdue echo on T-DM1 |
| DEMO-0014 | Betty Imaginary | HR+/HER2-negative (early, low-risk) | Lone Star Senior Advantage `LSSA-30017745` | Low-risk stage IA HR+/HER2- (Oncotype RS 12) on adjuvant anastrozole (year 3); annual mammogram and DEXA overdue; arthralgias. | — | Nurse navigator: survivorship overdue items; Trial pre-screen negative example (low risk) |
| DEMO-0015 | Sandra Sampleton | ER+/PR-, HER2 equivocal (ISH pending) | Gulf Coast Health `GCH-4419330` | New diagnosis right breast IDC grade 3 (cT2 cN1); HER2 IHC 2+ with FISH pending, Ki-67 pending; staging scans and MRI ordered but not scheduled; insurance not verified. | breast MRI: Not submitted | Nurse navigator: new-patient intake checklist; Trial pre-screen: incomplete workup (HER2 pending) |
| DEMO-0016 | Carol Mockingbird | HR-negative/HER2-low | Gulf Coast Health `GCH-4415562` | HR-negative/HER2-low (IHC 1+) metastatic breast cancer (lung, pleura) after carboplatin/gemcitabine and sacituzumab; Enhertu PA DENIED by Gulf Coast ('HER2 from primary >24 months old') although a 2025 lung biopsy shows IHC 1+ - appeal needed. | Trastuzumab deruxtecan: Denied | Prior auth: Enhertu denial -> appeal (Gulf Coast); Trial pre-screen: HER2-low HR-negative MBC |
| DEMO-0017 | Deborah Exampleton | HR+/HER2-low (lobular) | Lone Star Senior Advantage `LSSA-30104456` | Relapse on adjuvant anastrozole (bone, nodes) - endocrine-resistant; 1L Kisqali + fulvestrant PA pending with Lone Star Senior Advantage for 16 days (no response); fulvestrant already started. | Ribociclib: Pending - no response | Prior auth: Kisqali pending - chase; Nurse navigator: overdue PA follow-up, copay assistance |
| DEMO-0018 | Michelle Phantom | HR+/HER2-negative, gBRCA2 (early) | Prairie Mutual Insurance `PMI-7740021` | Young gBRCA2 carrier with high-risk early HR+/HER2- (residual ypT2 ypN1a, CPS+EG 3) on adjuvant olaparib + OFS/exemestane; fertility preservation done. | olaparib: Approved | Nurse navigator: survivorship + olaparib CBC; Trial pre-screen: young women / gBRCA early stage |
| DEMO-0019 | Laura Testarossa | HER2-positive/HR- (locally advanced) | Texas Demo Medicaid `TDM-55139902` | Locally advanced HER2+/HR- stage IIIB (cT4b N1) on neoadjuvant TCHP (C4 of 6); grade 3 diarrhea admission; echo before C5 overdue; C5 due 12/15. | pertuzumab + trastuzumab: Approved | Nurse navigator: overdue echo before C5, toxicity follow-up |
| DEMO-0020 | Joan Hypothetical | HR+/HER2-ultralow | Lone Star Senior Advantage `LSSA-30008891` | Elderly, chemo-naive HR+/HER2-ultralow MBC (bone, liver) after 2 endocrine-based lines; Enhertu (DESTINY-Breast06) planned - PA draft needed; pathology synoptic says 'HER2 0' (ultralow in comment). CrCl ~45. | Trastuzumab deruxtecan: Not submitted (draft needed) | Prior auth: Enhertu HER2-ultralow (Medicare Advantage); Trial pre-screen: elderly/renal edge case |

Use-case map: **(1) trial pre-screen** — 0001, 0003, 0006, 0007, 0008, 0009 (PIK3CA), 0010 (ESR1), 0011, 0014 (negative), 0015 (incomplete workup), 0016, 0018, 0020. **(2) prior auth** — Enhertu: 0001 (draft), 0003 (in review), 0005 (denied→appeal), 0006 (pended, echo), 0016 (denied→appeal), 0020 (ultralow, draft); Kisqali: 0002 (approved), 0004 (adjuvant draft), 0017 (pending, no response). **(3) navigator tracker** — every patient has tasks/inbox; richest overdue: 0004, 0007, 0008, 0011, 0012, 0013, 0014, 0015, 0019. **(4) teach-me-your-workflow** — 0009 (coordinator pre-screen) or 0005 (appeal).

## Regenerate
`python3 tools/build.py` rewrites `data/` deterministically from `tools/patients_a.py`, `tools/patients_b.py`, `tools/common.py`. Add patients there.

## Caveats
Clinical content is plausible but invented for demo purposes; not medical advice. Payer policy text is fictional. Trial IDs are not embedded in patient data (agents should search ClinicalTrials.gov live).
