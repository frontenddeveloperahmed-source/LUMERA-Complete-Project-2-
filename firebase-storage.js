/* ============================================================================
   LUMERA — firebase-storage.js  (OPTIONAL cloud storage integration module)
   ----------------------------------------------------------------------------
   Responsibilities:
     - Connect to YOUR Firebase project (config from firebase-config.js).
     - Upload completed backups / the LUMERA project ZIP archive to the
       dedicated folder  project-archives/LUMERA/  when explicitly enabled.
     - Retrieve the real cloud download URL after a successful upload.
     - Show real upload progress (0-100%) to the UI.
     - Handle every failure gracefully with a clear message.
     - NEVER pretend an upload succeeded. If Firebase is not configured or
       not enabled, every call fails honestly and nothing leaves the device.

   Architecture:
     - The Firebase JS SDK is imported ON DEMAND from Google's CDN only when
       an upload is actually requested while the toggle is ON.
     - With the toggle OFF (default) this file loads zero external requests
       and the whole site keeps working offline / on GitHub Pages.
     - No Admin SDK keys, no secrets — frontend-safe only.
   ========================================================================== */
(function () {
  "use strict";

  /* Only a stable, real published SDK version is used. */
  var SDK_VERSION = "10.12.2";
  var SDK_BASE = "https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/";

  var appPromise = null; // lazy singleton for the initialized Firebase app

  /* ------------------------------------------------ configuration helpers */
  function config() { return window.LUMERA_FIREBASE_CONFIG || null; }
  function options() {
    return window.LUMERA_FIREBASE_OPTIONS || {
      FIREBASE_STORAGE_ENABLED: false,
      STORAGE_FOLDER: "project-archives/LUMERA/",
      USE_ANONYMOUS_AUTH: true
    };
  }

  function isConfigured() {
    var c = config();
    if (!c) return false;
    var keys = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
    return keys.every(function (k) { return typeof c[k] === "string" && c[k].length > 0; });
  }

  function isEnabled() {
    return isConfigured() && options().FIREBASE_STORAGE_ENABLED === true;
  }

  function getConfigSummary() {
    var c = config() || {};
    return {
      configured: isConfigured(),
      enabled: isEnabled(),
      projectId: c.projectId || "",
      storageBucket: c.storageBucket || "",
      storageFolder: options().STORAGE_FOLDER || "project-archives/LUMERA/"
    };
  }

  /* ------------------------------------------------ friendly error mapping */
  function friendlyError(err) {
    var code = (err && err.code) || "";
    var msg = (err && err.message) || String(err);
    if (code === "storage/unauthorized" || /permission/i.test(msg)) {
      return "Permission denied by Firebase Storage rules. Publish the secure rules from firebase-storage.rules and make sure Anonymous sign-in is enabled in Firebase Authentication.";
    }
    if (code === "storage/canceled") return "Upload was canceled.";
    if (code === "storage/retry-limit-exceeded" || /network/i.test(msg)) {
      return "Network error while uploading — check your connection and try again.";
    }
    if (code === "storage/unknown" || /CORS/i.test(msg)) {
      return "Firebase Storage blocked the request (CORS or bucket configuration). Verify the bucket exists and its rules are deployed.";
    }
    return msg;
  }

  /* ------------------------------------------------ firebase initialization */
  function ensureApp() {
    if (!isConfigured()) {
      return Promise.reject(new Error("Firebase is not configured — open firebase-config.js and fill in the [FIREBASE CONFIGURATION] section."));
    }
    if (!appPromise) {
      appPromise = (async function () {
        var appMod = await import(SDK_BASE + "firebase-app.js");
        var app = appMod.initializeApp(config());

        if (options().USE_ANONYMOUS_AUTH !== false) {
          try {
            var authMod = await import(SDK_BASE + "firebase-auth.js");
            var auth = authMod.getAuth(app);
            if (!auth.currentUser) await authMod.signInAnonymously(auth);
          } catch (authErr) {
            // Anonymous auth is optional: rules may allow uploads without it.
            console.warn("LUMERA: anonymous sign-in unavailable.", authErr);
          }
        }
        return app;
      })().catch(function (err) {
        appPromise = null; // allow a retry later
        throw err;
      });
    }
    return appPromise;
  }

  /* ------------------------------------------------ core upload primitive */
  async function uploadBlob(blob, filename, onProgress) {
    if (!isEnabled()) {
      throw new Error("Cloud backup is disabled. Set FIREBASE_STORAGE_ENABLED = true in firebase-config.js to enable it.");
    }
    if (!filename || !/^[A-Za-z0-9._-]+$/.test(filename)) {
      throw new Error("Unsafe file name — use letters, numbers, dots, dashes and underscores only.");
    }

    var app = await ensureApp();
    var storageMod = await import(SDK_BASE + "firebase-storage.js");
    var storage = storageMod.getStorage(app);

    var path = (options().STORAGE_FOLDER || "project-archives/LUMERA/") + filename;
    var storageRef = storageMod.ref(storage, path);

    var task = storageMod.uploadBytesResumable(storageRef, blob, {
      contentType: (blob && blob.type) || "application/octet-stream"
    });

    return new Promise(function (resolve, reject) {
      task.on(
        "state_changed",
        function (snap) {
          if (typeof onProgress === "function") {
            var pct = snap.totalBytes ? (snap.bytesTransferred / snap.totalBytes) * 100 : 0;
            onProgress(pct);
          }
        },
        function (err) {
          reject(new Error(friendlyError(err)));
        },
        function () {
          // Upload finished — fetch the REAL download URL from Firebase.
          storageMod.getDownloadURL(task.snapshot.ref).then(
            function (url) { resolve({ url: url, path: path }); },
            function (err) { reject(new Error(friendlyError(err))); }
          );
        }
      );
    });
  }

  /* ------------------------------------------------------ public operations */

  /* Back up the planner's data as a dated JSON file inside
     project-archives/LUMERA/ and return the real cloud download URL. */
  async function uploadJsonData(dataObject, onProgress) {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var stamp =
      d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    var blob = new Blob([JSON.stringify(dataObject, null, 2)], { type: "application/json" });
    return uploadBlob(blob, "lumera-backup-" + stamp + ".json", onProgress);
  }

  /* Upload the completed LUMERA project archive (LUMERA-Complete-Project.zip)
     or any .zip file the user picks, into project-archives/LUMERA/. */
  async function uploadProjectArchive(file, onProgress) {
    if (!file) throw new Error("No file selected.");
    if (!/\.zip$/i.test(file.name)) throw new Error("Only .zip archives can be uploaded here.");
    if (file.size > 200 * 1024 * 1024) throw new Error("Archive is larger than 200 MB.");
    return uploadBlob(file, file.name, onProgress);
  }

  /* Public API consumed by script.js (Settings > Cloud backup). */
  window.LumeraCloud = {
    isConfigured: isConfigured,
    isEnabled: isEnabled,
    getConfigSummary: getConfigSummary,
    uploadJsonData: uploadJsonData,
    uploadProjectArchive: uploadProjectArchive
  };

  /* Quiet self-check: log the honest state on load (no network calls). */
  console.info(
    "LUMERA Firebase module loaded — configured: " + isConfigured() +
    ", enabled: " + isEnabled() +
    (isEnabled() ? " — uploads will go to " + (options().STORAGE_FOLDER || "project-archives/LUMERA/") : " — cloud backup stays off, all data remains local.")
  );
})();
