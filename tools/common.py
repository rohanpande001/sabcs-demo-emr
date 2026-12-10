"""Shared fictional reference data for the SABCS 2026 synthetic demo EMR.
EVERYTHING here is invented. No real patients, providers, payers or facilities."""

TODAY = "2026-12-10"

CLINIC = {
    "id": "FAC-LSBO-CENTRAL", "name": "Lone Star Breast Oncology", "type": "Outpatient oncology clinic",
    "address": "100 Example Blvd, Suite 200, Austin, TX 00000 (fictional)", "phone": "(555) 010-0199", "fax": "(555) 010-0198",
    "taxId": "00-0000000 (fictional)",
}

FACILITIES = {
    "FAC-LSBO-CENTRAL": CLINIC,
    "FAC-LSBO-INFUSION": {"id": "FAC-LSBO-INFUSION", "name": "Lone Star Breast Oncology Infusion Center", "type": "Infusion center",
                          "address": "100 Example Blvd, Suite 250, Austin, TX 00000 (fictional)", "phone": "(555) 010-0197"},
    "FAC-HILL-IMAGING": {"id": "FAC-HILL-IMAGING", "name": "Hill Country Demo Imaging", "type": "Imaging center",
                         "address": "42 Placeholder Pkwy, Austin, TX 00000 (fictional)", "phone": "(555) 010-0150"},
    "FAC-PECAN-HOSP": {"id": "FAC-PECAN-HOSP", "name": "Pecan Valley Demo Hospital", "type": "Hospital",
                       "address": "9 Sample Medical Dr, Round Rock, TX 00000 (fictional)", "phone": "(555) 010-0160"},
    "FAC-SYNTH-PATH": {"id": "FAC-SYNTH-PATH", "name": "Synthetic Pathology Associates", "type": "Pathology laboratory",
                       "address": "7 Test Tube Way, Austin, TX 00000 (fictional)", "phone": "(555) 010-0170"},
    "FAC-DEMOSEQ": {"id": "FAC-DEMOSEQ", "name": "DemoSeq Genomics (fictional lab)", "type": "Reference genomics laboratory",
                    "address": "1 Sequence Ct, Nowhere, CA 00000 (fictional)", "phone": "(555) 010-0180"},
    "FAC-DEMO-RT": {"id": "FAC-DEMO-RT", "name": "Lone Star Radiation Oncology (demo)", "type": "Radiation oncology",
                    "address": "100 Example Blvd, Suite 100, Austin, TX 00000 (fictional)", "phone": "(555) 010-0140"},
}

PROVIDERS = {
    "PRV-DEMO": {"id": "PRV-DEMO", "name": "Dr. Alex Demo, MD", "role": "Medical Oncologist", "specialty": "Hematology/Oncology", "npi": "1234567893",
                 "npiNote": "CMS example NPI used by the Bluebonnet mock payer portal"},
    "PRV-PLACEHOLDER": {"id": "PRV-PLACEHOLDER", "name": "Dr. Priya Placeholder, MD", "role": "Medical Oncologist", "specialty": "Hematology/Oncology", "npi": "DEMO-NPI-0002"},
    "PRV-FICTIONAL": {"id": "PRV-FICTIONAL", "name": "Dr. Sam Fictional, MD", "role": "Breast Surgeon", "specialty": "Surgical Oncology", "npi": "DEMO-NPI-0003"},
    "PRV-MOCK": {"id": "PRV-MOCK", "name": "Dr. Jordan Mock, MD", "role": "Radiation Oncologist", "specialty": "Radiation Oncology", "npi": "DEMO-NPI-0004"},
    "PRV-SAMPLE": {"id": "PRV-SAMPLE", "name": "Dr. Casey Sample, MD", "role": "Radiologist", "specialty": "Diagnostic Radiology", "npi": "DEMO-NPI-0005"},
    "PRV-TESTA": {"id": "PRV-TESTA", "name": "Dr. Morgan Testa, MD", "role": "Pathologist", "specialty": "Anatomic Pathology", "npi": "DEMO-NPI-0006"},
    "PRV-NAV": {"id": "PRV-NAV", "name": "Taylor Navigator, RN, OCN", "role": "Nurse Navigator", "specialty": "Oncology Nursing", "npi": None},
    "PRV-CRC": {"id": "PRV-CRC", "name": "Riley Coordinator, CCRP", "role": "Research Coordinator", "specialty": "Clinical Research", "npi": None},
    "PRV-PA": {"id": "PRV-PA", "name": "Jamie Authson", "role": "Prior Authorization Specialist", "specialty": "Revenue Cycle", "npi": None},
    "PRV-PHARM": {"id": "PRV-PHARM", "name": "Dana Pharmer, PharmD, BCOP", "role": "Oncology Pharmacist", "specialty": "Pharmacy", "npi": None},
    "PRV-GC": {"id": "PRV-GC", "name": "Avery Geneson, MS, CGC", "role": "Genetic Counselor", "specialty": "Cancer Genetics", "npi": None},
    "PRV-CARD": {"id": "PRV-CARD", "name": "Dr. Robin Heartwell, MD", "role": "Cardio-oncologist", "specialty": "Cardiology", "npi": "DEMO-NPI-0007"},
}

PAYERS = {
    "BBH": {"name": "Bluebonnet Health Plan", "fictional": True, "phone": "(555) 010-0300", "fax": "(555) 010-0301",
            "portal": "https://rohanpande001.github.io/bluebonnet-mock-payer/",
            "note": "Matches the Bluebonnet mock payer portal demo (same member IDs, names, DOBs, PA references)."},
    "PMI": {"name": "Prairie Mutual Insurance", "fictional": True, "phone": "(555) 010-0310", "fax": "(555) 010-0311", "portal": None},
    "GCH": {"name": "Gulf Coast Health", "fictional": True, "phone": "(555) 010-0320", "fax": "(555) 010-0321", "portal": None},
    "LSSA": {"name": "Lone Star Senior Advantage", "fictional": True, "phone": "(555) 010-0330", "fax": "(555) 010-0331", "portal": None,
             "type": "Medicare Advantage (fictional)"},
    "TDM": {"name": "Texas Demo Medicaid", "fictional": True, "phone": "(555) 010-0340", "fax": "(555) 010-0341", "portal": None,
            "type": "Medicaid managed care (fictional)"},
}

# Fictional payer medical policies. The Bluebonnet ones mirror the rules coded into the mock payer portal.
PAYER_POLICIES = [
    {"id": "BB-ONC-0420", "payer": "Bluebonnet Health Plan", "drug": "Trastuzumab deruxtecan (Enhertu)", "hcpcs": "J9358",
     "title": "Antibody-Drug Conjugates in Breast Cancer (fictional policy)",
     "criteria": [
         "Diagnosis of unresectable or metastatic breast cancer (ICD-10 C50.x with metastatic disease documented).",
         "HER2 status documented by pathology report (IHC and, if IHC 2+, ISH): HER2-positive (IHC 3+ or ISH-amplified), HER2-low (IHC 1+ or IHC 2+/ISH-negative) or HER2-ultralow (IHC 0 with faint/incomplete membrane staining in <=10% of cells). IHC 0 with no staining (HER2-null) is NOT covered.",
         "HER2-positive: at least one prior anti-HER2-based regimen in the metastatic setting (or in the neoadjuvant/adjuvant setting with recurrence during or within 6 months of completion).",
         "HER2-low: at least one prior chemotherapy in the metastatic setting OR recurrence during or within 6 months of completing adjuvant chemotherapy; if HR-positive, disease is endocrine-refractory.",
         "HER2-ultralow or HER2-low HR-positive, chemotherapy-naive: progression on at least one endocrine therapy in the metastatic setting.",
         "Prior-therapy documentation must list agents, dates and response.",
         "Baseline LVEF documented (echocardiogram or MUGA) within 90 days; no symptomatic CHF.",
         "No history of non-infectious ILD/pneumonitis requiring steroids, or current ILD.",
         "Dose 5.4 mg/kg IV every 3 weeks (HER2-positive/low/ultralow breast). Initial approval 6 months; renewal requires no progression."],
     "documentationRequired": ["Most recent HER2 pathology report (IHC/ISH)", "Prior therapy list with dates and responses", "Most recent clinic note", "Imaging showing metastatic disease/progression", "Baseline echo/MUGA"],
     "turnaround": "Standard 15 calendar days (fictional); urgent 72 hours",
     "appeal": "Appeal within 60 days of denial; peer-to-peer available within 14 days of denial."},
    {"id": "BB-ONC-0377", "payer": "Bluebonnet Health Plan", "drug": "Ribociclib (Kisqali)", "ndc": "oral (specialty pharmacy)",
     "title": "CDK4/6 Inhibitors in HR+ Breast Cancer (fictional policy)",
     "criteria": [
         "HR-positive (ER and/or PR >=1%) breast cancer.",
         "HER2-negative (IHC 0, 1+ or 2+/ISH-negative; HER2-low and ultralow are HER2-negative for this policy). HER2-positive is NOT covered.",
         "Advanced/metastatic: in combination with an aromatase inhibitor (initial endocrine-based therapy) or fulvestrant (initial or after progression on endocrine therapy). Pre/perimenopausal patients must receive ovarian function suppression.",
         "Early breast cancer (adjuvant): stage II or III at high risk of recurrence - any nodal involvement (excluding microscopic only), OR node-negative with tumor >5 cm, OR tumor 2-5 cm with grade 2 (and high genomic risk or Ki-67 >=20%) or grade 3; in combination with an aromatase inhibitor (+ OFS if premenopausal). Maximum 3 years.",
         "Baseline ECG with QTcF <450 ms; baseline LFTs and CBC.",
         "Not used concurrently with another CDK4/6 inhibitor; no progression on prior CDK4/6 inhibitor in the same setting.",
         "Dose: metastatic 600 mg daily days 1-21 of 28; adjuvant 400 mg daily days 1-21 of 28."],
     "documentationRequired": ["ER/PR/HER2 pathology report", "Stage (TNM) and nodal status for adjuvant use", "Menopausal status / OFS plan", "Planned endocrine partner", "Baseline ECG"],
     "turnaround": "Standard 15 calendar days (fictional); urgent 72 hours",
     "appeal": "Appeal within 60 days of denial; peer-to-peer available within 14 days of denial."},
    {"id": "GCH-RX-118", "payer": "Gulf Coast Health", "drug": "Trastuzumab deruxtecan (Enhertu)", "hcpcs": "J9358",
     "title": "Fam-trastuzumab deruxtecan-nxki (fictional policy)",
     "criteria": [
         "Metastatic or unresectable breast cancer.",
         "HER2 result from a specimen obtained in the metastatic/recurrent setting within the last 24 months, unless not clinically feasible (must be documented).",
         "HER2-positive after prior anti-HER2 regimen, or HER2-low after >=1 prior chemotherapy in the metastatic setting, or HER2-ultralow/low HR+ after >=1 endocrine therapy.",
         "LVEF >=50% documented within the past 3 months.",
         "Prescribed by or in consultation with an oncologist."],
     "documentationRequired": ["HER2 report from metastatic specimen", "Treatment history", "Echo/MUGA within 3 months", "Latest progress note"],
     "turnaround": "14 days standard (fictional)", "appeal": "180 days from denial (fictional)."},
    {"id": "LSSA-PartD-CDK46", "payer": "Lone Star Senior Advantage", "drug": "Ribociclib (Kisqali)",
     "title": "CDK4/6 inhibitors - Part D coverage determination (fictional)",
     "criteria": ["HR+/HER2- advanced or metastatic breast cancer, or high-risk early breast cancer.", "Used with an aromatase inhibitor or fulvestrant.", "Baseline ECG documented."],
     "documentationRequired": ["Pathology ER/PR/HER2", "Clinic note with treatment plan"],
     "turnaround": "Standard coverage determination: 72 hours (expedited 24 hours) after receipt (fictional)",
     "appeal": "Redetermination within 65 days (fictional)."},
    {"id": "LSSA-PartB-ADC", "payer": "Lone Star Senior Advantage", "drug": "Trastuzumab deruxtecan (Enhertu)", "hcpcs": "J9358",
     "title": "Antibody-drug conjugates - Part B prior authorization (fictional)",
     "criteria": ["FDA-labeled or NCCN category 1/2A indication.", "HER2 status (positive/low/ultralow) documented.", "Baseline LVEF documented."],
     "documentationRequired": ["Pathology HER2 report", "Treatment history", "Clinic note", "Echo"],
     "turnaround": "14 days standard (fictional)", "appeal": "65 days (fictional)."},
    {"id": "PMI-ONC-022", "payer": "Prairie Mutual Insurance", "drug": "Abemaciclib (Verzenio)",
     "title": "Oral CDK4/6 inhibitors (fictional)",
     "criteria": ["HR+/HER2- breast cancer.", "Adjuvant: node-positive high risk (>=4 nodes, or 1-3 nodes with grade 3 or tumor >=5 cm). Max 2 years.", "Re-authorization every 6 months with attestation of tolerance and no recurrence."],
     "documentationRequired": ["Pathology report", "Latest clinic note", "LFTs within 60 days"],
     "turnaround": "Standard 5 business days (fictional)", "appeal": "180 days (fictional)."},
]

# name: (LOINC, unit, low, high, display)
LABS = {
    "WBC": ("6690-2", "K/uL", 4.0, 11.0, "White blood cell count"),
    "ANC": ("751-8", "K/uL", 1.5, 7.5, "Absolute neutrophil count"),
    "HGB": ("718-7", "g/dL", 12.0, 15.5, "Hemoglobin"),
    "PLT": ("777-3", "K/uL", 150, 400, "Platelet count"),
    "CREAT": ("2160-0", "mg/dL", 0.5, 1.1, "Creatinine"),
    "AST": ("1920-8", "U/L", 10, 40, "AST"),
    "ALT": ("1742-6", "U/L", 7, 56, "ALT"),
    "TBILI": ("1975-2", "mg/dL", 0.1, 1.2, "Total bilirubin"),
    "ALP": ("6768-6", "U/L", 44, 147, "Alkaline phosphatase"),
    "GLU": ("2345-7", "mg/dL", 70, 99, "Glucose"),
    "ALB": ("1751-7", "g/dL", 3.5, 5.0, "Albumin"),
    "CA": ("17861-6", "mg/dL", 8.6, 10.3, "Calcium"),
    "K": ("2823-3", "mmol/L", 3.5, 5.1, "Potassium"),
    "CA2729": ("17842-6", "U/mL", 0, 38, "CA 27-29"),
    "CA153": ("6875-9", "U/mL", 0, 30, "CA 15-3"),
    "A1C": ("4548-4", "%", 4.0, 5.6, "Hemoglobin A1c"),
    "TSH": ("3016-3", "mIU/L", 0.4, 4.0, "TSH"),
    "E2": ("2243-4", "pg/mL", None, None, "Estradiol"),
    "FSH": ("15067-2", "mIU/mL", None, None, "FSH"),
    "MG": ("19123-9", "mg/dL", 1.7, 2.2, "Magnesium"),
    "LVEF": ("10230-1", "%", 50, 75, "LVEF (echocardiogram)"),
    "QTCF": ("8636-3", "ms", None, 450, "QTcF (ECG)"),
}

BASE = {"WBC": 6.2, "ANC": 3.8, "HGB": 13.1, "PLT": 245, "CREAT": 0.8, "AST": 22, "ALT": 20, "TBILI": 0.5, "ALP": 85,
        "GLU": 92, "ALB": 4.1, "CA": 9.4, "K": 4.1}

DRUGS = {  # display -> codes (HCPCS for infused/injected, "oral" otherwise)
    "trastuzumab deruxtecan": ("Enhertu", "J9358"), "ribociclib": ("Kisqali", "oral"), "abemaciclib": ("Verzenio", "oral"),
    "palbociclib": ("Ibrance", "oral"), "letrozole": ("Femara", "oral"), "anastrozole": ("Arimidex", "oral"), "exemestane": ("Aromasin", "oral"),
    "tamoxifen": ("tamoxifen", "oral"), "fulvestrant": ("Faslodex", "J9395"), "goserelin": ("Zoladex", "J9202"), "leuprolide": ("Lupron Depot", "J9217"),
    "elacestrant": ("Orserdu", "oral"), "capivasertib": ("Truqap", "oral"), "alpelisib": ("Piqray", "oral"), "everolimus": ("Afinitor", "oral"),
    "olaparib": ("Lynparza", "oral"), "capecitabine": ("Xeloda", "oral"), "paclitaxel": ("paclitaxel", "J9267"), "nab-paclitaxel": ("Abraxane", "J9264"),
    "docetaxel": ("docetaxel", "J9171"), "carboplatin": ("carboplatin", "J9045"), "doxorubicin": ("doxorubicin", "J9000"), "cyclophosphamide": ("cyclophosphamide", "J9070"),
    "gemcitabine": ("gemcitabine", "J9201"), "trastuzumab": ("Herceptin", "J9355"), "pertuzumab": ("Perjeta", "J9306"), "ado-trastuzumab emtansine": ("Kadcyla", "J9354"),
    "pembrolizumab": ("Keytruda", "J9271"), "sacituzumab govitecan": ("Trodelvy", "J9317"), "zoledronic acid": ("Zometa", "J3489"), "denosumab": ("Xgeva", "J0897"),
    "pegfilgrastim": ("Neulasta (biosimilar)", "J2506"),
}
