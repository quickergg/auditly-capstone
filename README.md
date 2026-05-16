# AUDITLY

> Web-Based Qualifying Exam Checker with Individual Assessment for BS Accountancy students of PUP Lopez Campus.

A capstone project for the BSIT program. The system automates the checking of multiple-choice qualifying exams using OMR + OCR, then layers AI-driven analytics for both faculty and students.

---

## Quick Start

You'll need:

- **Node.js 18+** and **npm**
- **MySQL 8+**
- **Python 3.9+** (only for OMR/OCR — the rest of the system works without it)
- **Tesseract OCR** (only for the name-extraction step)

### 1. Set up the database

```bash
mysql -u root -p < backend/db/schema.sql
```

This creates the `auditly_db` database, all 15 tables, and seeds:

- 1 faculty: **`ana.reyes`** / password **`auditly123`**
- 3 students: **`2021-0001`**, **`2021-0045`**, **`2021-0078`** — all password **`auditly123`**
- 1 class section: **BSA 3-A — Auditing Theory**
- 1 sample exam: **Auditing Theory Quiz #1** (10 items, fully keyed with topics)

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# Open .env and set DB_PASSWORD to your MySQL root password.
# Optionally add a GEMINI_API_KEY — without it, the system falls back
# to deterministic offline AI summaries (still demo-ready).

npm install
npm run dev
```

The API listens on `http://localhost:4000`. Try `GET /api/health` to verify.

### 3. Run the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. You'll land on the faculty login.

### 4. (Optional) Set up Python for OMR

```bash
cd backend
pip install -r python/requirements.txt
```

Plus install Tesseract:

- **Windows:** https://github.com/UB-Mannheim/tesseract/wiki
- **macOS:** `brew install tesseract`
- **Linux:** `sudo apt install tesseract-ocr`

If Python or Tesseract aren't available, the **Manual Entry** path in the UI (Faculty → Exams → open exam → "✎ Enter Answers Manually") still works. That path is what the team should use during the defense if internet is flaky or the OMR isn't fully tuned.

---

## Demo Flow (for the Oral Defense)

### Faculty side

1. Sign in as **`ana.reyes`** / **`auditly123`**.
2. Land on the **Dashboard** — shows total students, classes, pass rate, recent exams.
3. **Classes** → open **BSA 3-A** → see the seeded students. Add a new student to demo account creation.
4. **Answer Key** → open **Auditing Theory Quiz #1** → review the topic-tagged answer key.
5. **Sheets** (back arrow from key, or via Dashboard's "Recent Exams"):
   - Click **"✎ Enter Answers Manually"** → pick a student → fill some items → save. Score is computed instantly.
   - **Or** click **"📷 Capture via Camera"** → snap a sheet (works on phones with HTTPS or localhost).
   - **Or** **"📤 Upload Images"** → run the full OMR pipeline.
6. **Results & Analytics** → see Chart.js bar + doughnut, per-student rows, AI graph explanations.
7. Open a single **student row** → review the AI summary → edit it → click **"Issue Feedback"** to release it to the student.
8. **Export Score Sheet** → downloads an `.xlsx` (you can also hit `/itemanalysis.xlsx` directly).

### Student side

1. Sign out, then sign in as **`2021-0001`** / **`auditly123`**.
2. Land on the **Dashboard** — see the latest result, AI summary, topic breakdown, and (if issued) faculty feedback.
3. **My Results** → all attempts with filtering by Pass/Fail.
4. Click any result → drill into the per-exam AI report.

> **Privacy note:** the student-side endpoints strip `extracted_answers` from the result payload. Students never see exam content — only their score, AI summary, topic-level performance, and faculty feedback. This matches the requirement in Chapter 3 (3.4.5) about exam-content security.

---

## Project Structure

```
auditly/
├── backend/
│   ├── db/
│   │   ├── schema.sql           ← 15-table MySQL schema + seed data
│   │   └── pool.js              ← mysql2/promise connection pool
│   ├── middleware/
│   │   └── auth.js              ← JWT auth + role guards
│   ├── routes/
│   │   ├── auth.js              ← /api/auth (login, /me)
│   │   ├── dashboard.js         ← /api/dashboard (faculty + student summaries)
│   │   ├── classes.js           ← /api/classes (CRUD + roster)
│   │   ├── exams.js             ← /api/exams (CRUD + answer key)
│   │   ├── answerSheets.js      ← /api/answer-sheets (upload, OMR, manual)
│   │   ├── results.js           ← /api/results (per-exam, per-student, feedback)
│   │   └── downloads.js         ← /api/downloads (Excel + PDF reports)
│   ├── services/
│   │   ├── scoring.js           ← raw → final-grade math + DB upsert
│   │   ├── nameMatcher.js       ← Levenshtein fuzzy matcher
│   │   └── aiReports.js         ← Gemini integration + offline fallback
│   ├── python/
│   │   ├── omr_pipeline.py      ← OpenCV + pytesseract pipeline
│   │   └── requirements.txt
│   ├── server.js                ← Express entrypoint
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/client.js              ← axios with JWT interceptor
│   │   ├── contexts/AuthContext.jsx   ← login/logout + persistence
│   │   ├── components/
│   │   │   ├── AppShell.jsx           ← role-protected layout
│   │   │   └── Sidebar.jsx            ← faculty/student navigation
│   │   ├── pages/
│   │   │   ├── FacultyLogin.jsx
│   │   │   ├── StudentLogin.jsx
│   │   │   ├── FacultyDashboard.jsx
│   │   │   ├── FacultyClasses.jsx
│   │   │   ├── FacultyClassDetail.jsx
│   │   │   ├── FacultyExams.jsx
│   │   │   ├── FacultyAnswerKey.jsx
│   │   │   ├── FacultyExamDetail.jsx       ← upload, camera, manual entry
│   │   │   ├── FacultyResults.jsx          ← Chart.js bar + doughnut
│   │   │   ├── FacultyResultDetail.jsx     ← AI summary + feedback issuance
│   │   │   ├── FacultySettings.jsx
│   │   │   ├── StudentDashboard.jsx
│   │   │   ├── StudentResults.jsx
│   │   │   ├── StudentResultDetail.jsx
│   │   │   └── StudentMisc.jsx             ← Profile + Settings
│   │   ├── styles/app.css                  ← design tokens + layout
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── docs/
    └── OMR_OCR_GUIDE.md         ← bubble-grid calibration walkthrough
```

---

## Tech Stack

Matches the commitments in Chapter 3 of the research paper:

| Layer | Choice |
|-------|--------|
| Frontend | React 18 + Vite + React Router 6 + Chart.js |
| Backend | Node.js + Express + JWT + bcrypt |
| Database | MySQL 8 (15 tables, JSON columns for AI reports + answers) |
| OMR/OCR | Python + OpenCV + pytesseract |
| AI | Google Gemini 2.5 Flash (with deterministic offline fallback) |
| File handling | Multer (uploads) + ExcelJS + PDFKit (downloads) |

---

## Defense Cheat Sheet

> The presenter probably won't have time to walk through every screen. Hit these in order:

1. **"Here's the problem we're solving"** — manual checking of qualifying exams takes faculty hours and produces no analytics.
2. **Login → Faculty Dashboard** — show year-level performance, top students, topic difficulty.
3. **Classes → BSA 3-A** — show the roster, mention that adding a student auto-creates an account.
4. **Answer Key page** — show the topic tagging. *"This is what powers our per-topic analytics."*
5. **Manual Entry modal** — score one sheet live. *"This is the always-available path. The OMR pipeline is what runs automatically when faculty upload images, but for the defense we'll show manual entry so we don't depend on lighting."*
6. **Results & Analytics** — show charts. *"Both charts include AI-generated explanations — no faculty member is left guessing what the data means."*
7. **One Student Detail** — show AI summary → edit → issue feedback.
8. **Switch to student account** — show they only see their own results, AI feedback, and the faculty's recommendations. **"They never see exam content."**
9. **Export the score sheet** — download the `.xlsx`.

Total: ~8 minutes including transitions.

---

## Things the Team Should Finish After Defense

1. **Calibrate the OMR grid** against real scans (see `docs/OMR_OCR_GUIDE.md` §4).
2. **Wire up the Settings pages** to a `/api/users/me` endpoint for password change.
3. **Add Notifications** — designs are in `Notifications.png` / `Notifications_Student.png` but not yet implemented.
4. **Firebase Storage** for image uploads in production — currently saves to `backend/uploads/` on the server's local disk.
5. **Move the seed password to a "must change on first login" flow** before any real student data is entered.

---

## License

Academic project — Polytechnic University of the Philippines, Lopez Campus, BSIT 2025–2026.
