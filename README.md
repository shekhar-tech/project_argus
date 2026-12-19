# Project ARGUS — Live Vision Console

A static, browser-only camera dashboard for anonymous multi-face detection and voluntary social-profile sharing. Inspired by science-fiction HUD interfaces, with original artwork and layout.

## Deploy to GitHub Pages (no installation or build step)

1. Create a new GitHub repository, e.g. `project-argus`.
2. Set it to Public if using GitHub Free. Do not add any participant data to the repository.
3. Extract the archive. Upload **the contents** of the `Project-ARGUS` folder into the repository root (not the enclosing folder). Include `index.html`, `styles.css`, `app.js`, `tracker.js`, `.nojekyll`, and this README. You can create the empty `.nojekyll` file using GitHub's add-file UI if your file picker hides dotfiles.
4. Commit the files to the `main` branch.
5. Open the repository's **Settings → Pages**.
6. Under Build and deployment, choose **Deploy from a branch**, choose `main` and `/(root)`, then **Save**.
7. Wait for GitHub to finish publishing, then click the actual Pages URL displayed in Settings. Typically it is `https://YOUR-USERNAME.github.io/project-argus/`.
8. Open the site in an updated Chrome or Edge browser, then allow the camera when you click **Activate camera**.

GitHub reference: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

### Optional command-line deployment

After creating an empty repository, run these commands from the extracted project folder:

```sh
git init
git add .
git commit -m "Initial ARGUS release"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/project-argus.git
git push -u origin main
```

Then configure Pages as above. Never commit real participant data.

## How to use

- Click **Activate camera**. The application requests video-only camera access and downloads a face detection model the first time. Faces are detected and labeled with temporary anonymous track IDs.
- To explore without a webcam or model download, click **Explore demo**. It uses fictional silhouettes and three fixed example tracks; the scene is not live AI.
- Each consenting participant uses **Register participant** to enter their own display name, optional direct social profile URLs and consent. A random private check-in code is shown once. Copy or write it down.
- Select a visible track and have the participant enter their own check-in code and confirm sharing. Their profile card and voluntarily supplied links appear for up to 60 seconds.
- The track-to-profile association is temporary and **unverified**. It is cleared when tracking becomes ambiguous, a face is lost, the visible count changes, the feed is stopped, or the participant ends their check-in. Check in again if necessary.
- **Clear check-ins** ends all current sharing. Remove a participant from the directory to revoke their code and profile. All registry data disappears on tab reload/close.
- **Stop feed** stops video capture. Leaving the tab also stops it.

## Architecture

```
Webcam (video only)
    ↓
Browser MediaPipe Face Detector (location of faces only)
    ↓
Geometry-based tracker (temporary track IDs)
    ↓
Participant selects their own track and enters private code
    ↓
Session-only profile card with explicitly provided social links
```

The app does not automatically identify anyone by their face, look up strangers, perform reverse image searches, scrape social media, use recognition embeddings, save photos, or record footage. A code-based self check-in replaces biometric identity matching. It verifies possession of a local code, not the face or real-world identity of the person.

## Files

- `index.html`: dashboard, forms and accessible dialogs.
- `styles.css`: responsive dark cyan HUD layout.
- `app.js`: camera lifecycle, model integration, consent flow and cards.
- `tracker.js`: anonymous one-to-one bounding-box tracker.
- `.nojekyll`: serve static files without Jekyll.
- `tests/tracker.test.mjs`: standalone tracker logic tests (optional).
- `README.md`: deployment and use guide.

## Browser/runtime dependencies

No backend, API key, build tools, Firebase or local installation are required for the deployed site. The camera requires a secure context (HTTPS or localhost). Application files are served by GitHub Pages. MediaPipe Tasks Vision 0.10.14 and WebAssembly assets are loaded from jsDelivr; the detector weights come from Google's public MediaPipe model storage. An internet connection and permission to access these hosts are required for live detection. Demo mode does not require them.

MediaPipe source and license: https://github.com/google-ai-edge/mediapipe (Apache-2.0).
Detectors are imperfect and may miss faces, especially in poor lighting or at a distance. The app uses a short-range detector. Performance depends on hardware, browser, webcam and lighting. Its scan rate measures updates, not video FPS.

## Privacy and limitations

- No server receives camera frames or participant codes from the app. Third-party dependency hosts do receive ordinary network requests when runtime files download.
- Local profile data is in JavaScript memory only; profiles do not sync between devices, persist across reloads or become public on GitHub.
- Keep codes private. They authorize showing submitted profile links in this tab, not access to any social accounts.
- The tracker uses bounding-box overlap, not face identity recognition. Similar positions or crossing faces can still swap anonymous tracks, so do not rely on this app for identity verification or access control. The UI explicitly marks profile associations as self check-ins.
- Avoid running the camera where people have not been informed or consented. Participants can stop sharing at any time. Do not use the prototype for surveillance, attendance enforcement or decision-making about people.
- The app is a prototype, not a production authentication or security system.

## Troubleshooting

- **Camera unavailable:** ensure the site is HTTPS, camera permissions are allowed, and another app is not occupying the webcam.
- **Model cannot initialize:** check the browser console, network reachability for `cdn.jsdelivr.net` and `storage.googleapis.com`, and try an updated Chrome/Edge browser.
- **No boxes:** face the camera in good lighting, move closer, and check camera preview.
- **GitHub Pages 404:** check that index.html is in the selected publishing root, and check the repository's Pages build status.
- **Preview without camera:** use the demo mode.

## Validation

The anonymous tracking unit tests and a simulated DOM test of registration, URL validation, check-in codes, profile rendering and revocation passed during development. Run the included unit tests with Node.js using:

```sh
node tests/tracker.test.mjs
```

The external detector module and model files were reachable during development. A real webcam / live inference test and visual browser inspection could not be completed in the development environment. After deployment, use a consenting test participant to test live detection and optional check-in, and verify Stop feed releases the camera. Live detection accuracy and throughput remain hardware dependent.
