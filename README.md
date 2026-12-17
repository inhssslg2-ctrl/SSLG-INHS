# INHS SSLG — StudentSphere

Official web portal of the **Iloilo National High School Supreme Secondary Learner Government (INHS SSLG)**.

Live site: [https://iloilonhs-sslg.vercel.app](https://iloilonhs-sslg.vercel.app)

---

## Features

### Public Portal
- **Home (`/`):** Full-width hero carousel, live website visit counter, INHS overview, Mission/Vision/Values cards, and contact directory.
- **SSLG Officers (`/officers`):** Directory of elected student government officers ordered by display priority.
- **Announcements (`/announcements`):** School updates and advisories synced live from Cloud Firestore.
- **Resolutions (`/resolutions`):** Official SSLG resolutions passed, searchable and ordered chronologically.
- **School Information & Footer:** Responsive 4-column institutional footer with quick links, auth-aware learner portals, back-to-top navigation, and official contact channels.

### Access Gate & Student Authentication
- **Role-Based Access Gate (`#entryGate`):** Presents Guest access, Student Login, Student Registration, and Admin Login options on first visit.
- **Locked `@iloilonhs.edu.ph` School Email:** Split email field with a fixed `@iloilonhs.edu.ph` suffix during registration; automatically strips the domain if a full INHS email is pasted and blocks non-INHS domains on both the client and Firestore Security Rules (`create`).
- **Email Verification & Account Recovery:** Sends a Firebase verification email upon student registration, requires verified emails to sign in or restore student sessions, provides a 1-click **Resend verification email** button, supports logging in with **Student ID or School Email**, and includes a **Forgot password?** reset flow.
- **First-Party Auth Action Handler (`/auth/action`):** Handles `verifyEmail`, `resetPassword`, and `recoverEmail` links directly inside the app using the initialized Firebase config (preventing Firebase's hosted handler errors if `apiKey=` is omitted in query params).
- **Show/Hide Password Toggles:** Reusable eye-icon toggle (`PasswordInput`) on all password inputs across Student Login, Student Registration, Password Reset, Student Dashboard, Admin Login, and Officer creation.

### Student Dashboard & Feedback
- **Student Dashboard (`/student-dashboard`):** Displays student number, school email, grade level, and INHS special program, plus an authenticated password update form (re-authenticates current password and prevents reusing it).
- **Feedback & Concerns (`/feedback`):** Signed-in learners can submit concerns directly to SSLG officers (protected by a 5-submission per-student quota enforced in both UI and Firestore Rules).

### SSLG Admin Dashboard
- **Admin Portal (`/admin/login` & `/admin/dashboard`):** Supports role-based officer access (`president`, `vice_president`, `secretary`, `treasurer`, `auditor`, `pio`, `protocol_officer`).
- **First-Time President Bootstrap:** Automatically detects when `meta/bootstrap` is absent on `/admin/login` to initialize the primary President account and seed default website records.
- **Full CRUD & Audit Trail:** Manage Announcements, Officers (with client-side WebP compression), Resolutions, Student directory, Feedback workflow statuses, Officer accounts (created via a secondary Firebase Auth app instance without signing out the President), and immutable Activity Logs.

### UI & Theming
- **Light & Dark Mode:** Unified CSS token system across `:root[data-theme="dark"]` and `body.dark`, initialized pre-paint in `index.html` to avoid theme flicker, with responsive mobile layouts across all pages.

---

## Tech Stack

- **Frontend:** React 19 (`react`, `react-dom`), Vite 8, React Router 7 (`react-router-dom`)
- **Backend & Auth:** Firebase SDK v13 (Firebase Authentication + Cloud Firestore)
- **Icons & Fonts:** Font Awesome 6.7.2, Google Fonts (`Montserrat`, `Poppins`)
- **Hosting & Rewrites:** Vercel (`vercel.json`)

---

## Project Structure

```text
my-app/
├── public/
│   ├── assets/
│   │   ├── images/
│   │   │   ├── campus/          # Campus photography
│   │   │   ├── hero/            # Hero carousel banners
│   │   │   ├── officers/        # Default officer portraits
│   │   │   ├── projects/        # Featured project imagery
│   │   │   └── uploads/         # Additional site media
│   │   └── logos/               # INHS seal & SSLG official logos
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── components/
│   │   ├── AccessGate.jsx       # Entry portal (Guest, Student Login, Register, Reset)
│   │   ├── Footer.jsx           # 4-column institutional footer
│   │   ├── Header.jsx           # Navigation bar, auth menu & theme toggle
│   │   ├── OfficerGrid.jsx      # Reusable SSLG officers grid
│   │   ├── PageLoader.jsx       # Initial page transition loader
│   │   └── PasswordInput.jsx    # Reusable password field with visibility toggle
│   ├── context/
│   │   ├── AuthContext.jsx      # Firebase Auth, profile listeners, verification & reset logic
│   │   └── ThemeContext.jsx     # Light/dark theme state & persistence
│   ├── data/
│   │   └── seedData.js          # Programs, grade levels, admin roles & default seed records
│   ├── pages/
│   │   ├── AdminDashboardPage.jsx
│   │   ├── AdminLoginPage.jsx
│   │   ├── AnnouncementsPage.jsx
│   │   ├── AuthActionPage.jsx   # First-party /auth/action email & password link handler
│   │   ├── FeedbackPage.jsx
│   │   ├── HomePage.jsx
│   │   ├── OfficersPage.jsx
│   │   ├── ResolutionsPage.jsx
│   │   └── StudentDashboardPage.jsx
│   ├── styles/                  # Modular page, component, responsive & dark-mode CSS
│   ├── App.jsx                  # Route definitions & layout wrapper
│   ├── firebase.js              # Firebase app, Auth, Firestore & secondary Auth instance
│   ├── index.css                # Global CSS import order
│   └── main.jsx                 # React root mount
├── .firebaserc                  # Firebase project alias (inhs-studentsphere-2627)
├── firebase.json                # Auth providers, Firestore rules/region & hosting config
├── firestore.rules              # Production Firestore security & schema validation rules
├── package.json                 # Scripts & dependencies
├── vercel.json                  # SPA rewrite rules for Vercel deployment
└── vite.config.js               # Vite + React Compiler + code-splitting configuration
```

---

## Getting Started

### Prerequisites
- **Node.js 18+** and **npm**
- **Firebase CLI** (via `npx -y firebase-tools@latest`) for deploying Firestore Security Rules

### Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start the development server:**
   ```bash
   npm run dev
   ```
3. **Run ESLint checks:**
   ```bash
   npm run lint
   ```
4. **Build for production & preview locally:**
   ```bash
   npm run build
   npm run preview
   ```

---

## Firebase Configuration & Required Console Setup

- **Firebase Project ID:** `inhs-studentsphere-2627` (configured in `.firebaserc` and `src/firebase.js`)
- **Cloud Firestore Region:** `asia-southeast1`

### Deploying Firestore Security Rules

To deploy changes made to `firestore.rules`:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules --project inhs-studentsphere-2627
```

### Email Action URL Setup (Fixes `"The selected page mode is invalid."` / empty `apiKey=`)

Firebase Authentication email templates (such as **Email address verification** and **Password reset**) are managed in the Firebase Console and cannot be modified through `firebase.json` or `firebase deploy`. If verification links point to `inhs-studentsphere-2627.firebaseapp.com/__/auth/action?...&apiKey=&lang=en` with an empty `apiKey`, configure the project's templates once in the Firebase Console:

1. Open **[Firebase Console → Authentication → Templates](https://console.firebase.google.com/project/inhs-studentsphere-2627/authentication/emails)**.
2. Click **Email address verification** → **Edit** (pencil icon) → **Customize action URL**, and set the URL to:
   ```text
   https://iloilonhs-sslg.vercel.app/auth/action
   ```
   *(If the template was previously modified and parameters look out of sync, click **Reset template** first before saving your custom action URL.)*
3. Repeat the same **Customize action URL** step for **Password reset**:
   ```text
   https://iloilonhs-sslg.vercel.app/auth/action
   ```
4. Open **[Firebase Console → Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/inhs-studentsphere-2627/authentication/settings)** and ensure `iloilonhs-sslg.vercel.app` (and `localhost` for local testing) are listed.

### Firestore Collections Overview

| Collection / Document | Purpose |
| :--- | :--- |
| `announcements` | Public school announcements & category tags |
| `profiles` | Public SSLG officer profiles (`display_order`, bio, photo) |
| `resolutions` | Official SSLG resolutions |
| `students/{uid}` | Learner profile data & 5-submission feedback counter |
| `student_id_lookup/{studentId}` | Case-normalized Student ID → email lookup for sign-in |
| `admins/{uid}` | Role-scoped officer admin accounts (`president` + officers) |
| `complaints` | Learner feedback/concern submissions |
| `activity_logs` | Immutable audit log of admin actions |
| `meta/bootstrap` | One-time initialization lock & President UID |
| `meta/website_statistics` | Public total visit counter |

### First-Time Admin Bootstrap

When setting up a fresh Firebase project where `meta/bootstrap` does not exist yet, navigate to `/admin/login`. Submitting a username and an 8+ character password creates the initial `president` account, locks `meta/bootstrap`, and seeds default announcements, officer placeholders, and resolutions.

---

## Deployment (Vercel)

1. Push changes to the `main` branch of `inhssslg2-ctrl/SSLG-INHS` (or trigger a deploy in Vercel).
2. Vercel builds using:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Client-side routes (`/`, `/officers`, `/announcements`, `/resolutions`, `/feedback`, `/student-dashboard`, `/auth/action`, `/admin/login`, `/admin/dashboard`) are served via `vercel.json` rewrites while preserving `/assets/*` static files.
