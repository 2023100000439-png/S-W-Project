# KritiCare: Smart ICU and NICU Care System

## Run it
1. XAMPP: start **MySQL** (and Apache, for phpMyAdmin). Import `database.sql` at http://localhost/phpmyadmin
2. Backend: `cd server`, copy `.env.example` to `.env`, fill `JWT_SECRET` and `ADMIN_PASSWORD`, then `npm install && npm start`
3. Frontend (second terminal): `cd client`, `npm install && npm run dev`, open http://localhost:5173
4. Log in as admin, then create the doctor, nurse, lab, pharmacist and billing accounts.

## Demo order
Admin adds beds/equipment -> nurse adds patient, assigns bed, records vitals -> pharmacist adds drug barcode ->
doctor orders medicine -> pharmacist verifies -> nurse marks given -> lab adds result -> billing generates bill.

## Files
- server/server.js: API, roles, billing, handover, alerts
- server/clinical.js: health score rules (demo only)
- client/src/config.js: screens and form fields
- client/src/main.jsx: React UI

## Limits
Student prototype, not for real patient care. No medical device or external lab connection. Lab results are typed, not file uploads.
Before real use it needs HTTPS, audit logs, input validation and clinician-approved rules.

## Git
`git init`, add a `.gitignore` containing `node_modules` and `.env`, then commit and push to GitHub.
