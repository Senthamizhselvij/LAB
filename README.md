# Pathology Lab – MERN Stack

MongoDB + Express + React (Vite) + Node. Rebuild of the PHP/MySQL `pathology-lab` app.

## Run it
1. Install Node 18+ and MongoDB (Community Server) – make sure MongoDB is running.
2. `npm run install:all`
3. Check `backend/.env` (copy of `.env.example`): set `MONGO_URI` and a long random `JWT_SECRET`.
4. `npm run dev` → open http://localhost:5173
   (First start auto-loads the test catalog and creates users `admin` and `5001`, password `admin123`. **Change these passwords.**)

Production: `npm run build` then `npm start` → everything served on http://localhost:5000.

## Reference ranges (what you asked for)
* **Reference Ranges** page (sidebar) → pick a test → edit Unit / Reference Range → **Save Changes**.
* The range is stored **once**, on the test parameter. Results store only the value (and bold flag), never a copy of the range.
  Every report and result form reads the range live, so a change shows on **all reports – old and new**.
* Health-check packages read their ranges from the component tests (CBC, LFT, …), so one edit updates them too.
* Gender-specific ranges still work: `Male 13 - 17; Female 11.6 - 14.5`.
* Admin/HOD can edit; staff can view. Every edit is kept in "Change history" and in the Activity Log.
* The seed only **adds missing** tests; it never overwrites a range you edited (the old PHP app reset many ranges on every page load).

## Bold in results
In Enter Result, click **B** to make a whole result bold, or select part of the text and click **B** to bold only that part (stored as `**text**`). Out-of-range results are still bolded automatically.

## Differences from the PHP version
* Per-patient override of the reference range/unit on the result form was removed (it is what stopped central edits from reaching old reports).
* Existing MySQL data is not migrated automatically.
* Backup = JSON export/restore from the Backup page (admin) instead of the .bat scripts; `mongodump` also works.

## Folders
* `frontend/` – React (Vite) app
* `backend/` – Express + MongoDB API
