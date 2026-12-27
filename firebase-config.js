/* ============================================================================
   LUMERA — firebase-config.js
   ----------------------------------------------------------------------------
   OPTIONAL Firebase integration. The website works 100% without Firebase:
   if this file is missing or the toggle below is false, nothing is loaded
   from Google's servers and nothing is ever uploaded.

   HOW TO ENABLE CLOUD BACKUP (all steps, ~5 minutes):
     1. Create / open your project at https://console.firebase.google.com
     2. Add a Web App and copy its configuration object.
     3. Paste the values into [FIREBASE CONFIGURATION] below.
     4. In the console: Build > Storage > Get started (creates the bucket).
     5. Enable Build > Authentication > Sign-in method > Anonymous (the app
        signs in anonymously so the secure storage rules below can be used).
     6. Deploy the rules from firebase-storage.rules (console > Storage >
        Rules > paste > Publish).
     7. Set FIREBASE_STORAGE_ENABLED = true below, save, reload the site.
        The "Cloud backup" card in Settings becomes active.

   SECURITY NOTES
     - The web config values below are PUBLIC client identifiers by design
       (they identify your project to Firebase; they are not secrets).
     - NEVER place a Firebase Admin SDK service-account private key, any
       server key, or .env secrets in frontend files or in this repository.
     - Uploads only go to YOUR OWN Firebase project, inside the folder
       project-archives/LUMERA/
   ========================================================================== */

/* ============================================================
   [FIREBASE CONFIGURATION] — clearly identified placeholder section
   ------------------------------------------------------------
   Values below were supplied by the project owner. Replace them
   with YOUR Firebase web app config if they differ.
   ============================================================ */
window.LUMERA_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCEoGfAQvOsirmMz9aa-mOVUU9Y98gutNo",            // [FIREBASE apiKey]
  authDomain: "planning-with-ai-b0018.firebaseapp.com",          // [FIREBASE authDomain]
  projectId: "planning-with-ai-b0018",                           // [FIREBASE projectId]
  storageBucket: "planning-with-ai-b0018.firebasestorage.app",   // [FIREBASE storageBucket]
  messagingSenderId: "253111305940",                             // [FIREBASE messagingSenderId]
  appId: "1:253111305940:web:9edc358c99509c093c5d41"              // [FIREBASE appId]
};

/* ============================================================
   [FIREBASE STORAGE INTEGRATION OPTIONS]
   ============================================================ */
window.LUMERA_FIREBASE_OPTIONS = {
  /* MASTER TOGGLE — cloud backup is OFF until you set this to true.
     The site keeps working perfectly (and fully offline) while it is false. */
  FIREBASE_STORAGE_ENABLED: false,

  /* [FIREBASE STORAGE FOLDER PATH]
     Dedicated folder for every file this app uploads to your bucket. */
  STORAGE_FOLDER: "project-archives/LUMERA/",

  /* Sign in anonymously before uploading so the SECURE storage rules in
     firebase-storage.rules (which require request.auth != null) pass.
     Keep this true unless your rules allow public writes (not recommended). */
  USE_ANONYMOUS_AUTH: true
};

/* ----------------------------------------------------------------------------
   REFERENCE — official Firebase Console template (ES-module style).
   LUMERA loads the same SDK on demand via dynamic import() inside
   firebase-storage.js, so no build step or npm install is required and the
   app still works when opened straight from disk (file://).

   // Import the functions you need from the SDKs you need
   import { initializeApp } from "firebase/app";
   // TODO: Add SDKs for Firebase products that you want to use
   // https://firebase.google.com/docs/web/setup#available-libraries

   // Your web app's Firebase configuration
   const firebaseConfig = {
     apiKey: "AIzaSyCEoGfAQvOsirmMz9aa-mOVUU9Y98gutNo",
     authDomain: "planning-with-ai-b0018.firebaseapp.com",
     projectId: "planning-with-ai-b0018",
     storageBucket: "planning-with-ai-b0018.firebasestorage.app",
     messagingSenderId: "253111305940",
     appId: "1:253111305940:web:9edc358c99509c093c5d41"
   };

   // Initialize Firebase
   const app = initializeApp(firebaseConfig);
   ---------------------------------------------------------------------------- */
