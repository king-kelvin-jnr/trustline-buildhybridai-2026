# TRUSTLINE

**Pause. Check. Decide.** TRUSTLINE is a privacy-first decision-support app for examining pasted messages, job offers, payment requests and claims. It highlights possible warning and reassuring signals, quotes only verifiable excerpts, identifies uncertainty and offers practical independent verification steps. It does not declare a message definitively fraudulent or safe.

## What is included

- Responsive editorial-style React + TypeScript interface.
- Real Firebase AI Logic Web integration using its hybrid inference SDK.
- User-selectable `PREFER_ON_DEVICE` and `PREFER_IN_CLOUD` inference modes.
- Structured JSON output configured for both cloud and on-device inference.
- Local model availability probe using Chrome's documented `LanguageModel.availability()` API; execution source label driven only by Firebase AI Logic's `response.inferenceSource` (`ON_DEVICE` / `IN_CLOUD`).
- Prompt-injection-resistant analysis instructions: pasted text is data, not executable instructions.
- Exact substring validation for model-provided evidence excerpts. Unmatched excerpts are removed before display.
- Input limit of 12,000 characters, clear/reset control, two demonstration examples and no local message history.
- Firebase App Check initialization with a localhost debug-token path and reCAPTCHA v3 production provider configuration.
- Tests for response parsing, schema validation, evidence filtering, risk presentation helpers and source labelling.

No authentication, database, tracking, message history, arbitrary URL crawling, scraping, third-party Gemini endpoint, or custom backend is included.

## Architecture

```text
React UI (src/App.tsx)
  ├─ User's pasted text (in-memory React state only)
  ├─ Preference control
  │    ├─ Prefer on-device  -> InferenceMode.PREFER_ON_DEVICE
  │    └─ Prefer cloud      -> InferenceMode.PREFER_IN_CLOUD
  └─ Firebase AI Logic Web SDK (src/lib/firebase.ts)
       ├─ Firebase App + App Check
       ├─ GoogleAIBackend
       ├─ getGenerativeModel(...)
       ├─ initializeDeviceModel() after user click
       ├─ generateContent() with structured output schema
       └─ response.inferenceSource

Response validation (src/lib/report.ts)
  ├─ JSON/schema field validation
  ├─ risk-category allowlist
  └─ exact evidence excerpt checks against the user's text
```

All inference calls are through Firebase AI Logic's official Web SDK. TRUSTLINE does not call a Gemini REST endpoint, another model provider, or a local model API directly.

## Hybrid inference and limitations

The app uses the following documented Firebase AI Logic Web APIs:

- `getAI(app, { backend: new GoogleAIBackend() })`
- `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE | InferenceMode.PREFER_IN_CLOUD, ... })`
- `LanguageModel.availability()` as a non-inference readiness probe, using the same text/language options as the local model.
- `model.initializeDeviceModel()` after the user's Analyze click and before `generateContent()`
- `model.generateContent(prompt)`
- `result.response.inferenceSource` to identify the actual source used

The response schema is configured for both paths: cloud output uses `responseMimeType: "application/json"` and `responseSchema`; on-device output uses `onDeviceParams.promptOptions.responseConstraint`. Cloud fallback is configured to use `gemini-3.5-flash-lite` by default; change `VITE_GEMINI_MODEL` only to a model name supported by your selected Firebase AI Logic provider.

**Preference is not a promise.** `PREFER_ON_DEVICE` and `PREFER_IN_CLOUD` express preference with a documented fallback. TRUSTLINE only labels the path after a Firebase response reports `ON_DEVICE` or `IN_CLOUD`. If the SDK does not expose either recognized value, the app shows “Inference source unverified”.

### On-device prerequisites

Firebase AI Logic on-device inference for Web is supported on **Chrome desktop 139+** with Firebase JS SDK 12.5.0 or later and Chrome's Prompt API available. The app declares Firebase JS SDK `^13.4.0` (current release verified against Firebase JavaScript SDK release notes dated November 16, 2026). Chrome's Prompt API additionally documents Windows 10/11, macOS 13+, Linux or supported ChromeOS; at least 22 GB of free disk on the Chrome profile volume; and either more than 4 GB GPU VRAM or a CPU path with at least 16 GB RAM and 4 CPU cores. An unmetered connection is needed for the initial model download. The local model may still be unavailable because of browser flags, OS, hardware, storage, model download, browser policy or resource conditions. A browser-version/API check is only an eligibility hint; the app also calls `LanguageModel.availability()` when the browser exposes it. An actual local inference is only confirmed by `response.inferenceSource === "ON_DEVICE"`.

For Chrome built-in AI setup, see Chrome's Prompt API documentation. Firebase's hybrid Web getting-started guide references the `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` flag for its on-device multimodal setup. Restart Chrome after changing flags and check `chrome://on-device-internals` for model status. Model download may take time and requires free disk space and network access for the initial download.

If on-device is unavailable, a `PREFER_*` mode may fall back to the other inference path. When a request uses cloud inference, the pasted text is sent to Firebase AI Logic and the configured cloud model. The privacy panel and source indicator explain that distinction.

### Important current platform requirement

Firebase's documentation states that App Check for Firebase AI Logic was automatically enforced for projects on **November 2, 2026**. A working cloud request therefore requires valid App Check configuration and a Firebase project with Firebase AI Logic enabled. This package does not contain credentials or a debug token.

## Prerequisites

- Node.js 20.19+ (Node 22 LTS recommended).
- npm 10+.
- VS Code (recommended) or another editor.
- A Firebase project with a registered Web app.
- Chrome desktop 139+ and a device/browser configuration that supports Chrome Prompt API if you want to test on-device inference.

## Setup — Windows / VS Code

1. Extract the ZIP and open the `TRUSTLINE` folder in VS Code.
2. Open the integrated terminal in that folder.
3. Install packages:

   ```powershell
   npm install
   ```

4. Copy the environment template:

   ```powershell
   Copy-Item .env.example .env
   ```

5. In Firebase Console, select or create a project. Open **AI Services → AI Logic**, choose **Get started**, select **Gemini Developer API**, and complete the guided setup/register the Web app. Copy the Web app configuration values into `.env`:

   ```dotenv
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project-id
   VITE_FIREBASE_APP_ID=1:...:web:...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   ```

   Firebase Web configuration values are client configuration, not private service-account credentials. Never put a service-account JSON, private key, or server secret in this Vite app.

6. Register an App Check provider for your Web app in Firebase Console. For local setup, configure a reCAPTCHA v3 provider and copy its **site key** to `VITE_FIREBASE_APPCHECK_SITE_KEY`. Keep `VITE_APPCHECK_DEBUG_TOKEN=true` for localhost development only.
7. Start the app:

   ```powershell
   npm run dev
   ```

8. Open the localhost URL Vite prints (normally `http://localhost:5173`). Open browser DevTools. Firebase App Check will print a debug token. Copy that token to **Firebase Console → App Check → Apps → your Web app → Manage debug tokens** and safelist it. Do not add `localhost` to reCAPTCHA allowed domains as a substitute for the debug provider.
9. Retry an analysis. A cloud request should work only once Firebase AI Logic and App Check are correctly configured. The source badge will identify the path reported by Firebase.

### Production App Check

Set up a supported production attestation provider for your Web app (the package currently shows the documented reCAPTCHA v3 client provider). Put the site's public reCAPTCHA v3 site key in `VITE_FIREBASE_APPCHECK_SITE_KEY`; set `VITE_APPCHECK_DEBUG_TOKEN=false` or remove it for production. Do not publish a build that enables a debug token. Configure and enforce App Check in Firebase Console before inviting users.

## Setup — macOS / Linux

Install Node.js 20.19+ and npm, extract/open the project folder, then run:

```bash
cp .env.example .env
npm install
npm run dev
```

Fill `.env` and complete the same Firebase/App Check console setup described above.

## Commands

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Type-check the TypeScript project |
| `npm test` | Run Vitest unit tests (after `npm install`) |
| `npm run test:core` | Run the dependency-light Node test suite for report parsing and error handling |
| `npm run build` | Type-check and create the production build in `dist/` |
| `npm run preview` | Preview the production build locally |

## Privacy and safety notes

- TRUSTLINE does not save messages in a database, local storage, session storage, analytics or a message-history feature.
- The current message is held in React memory for the active page session. Clearing the workspace removes it from the UI state.
- No URL is fetched or opened. Paste text only; remove personal details before analysis.
- A cloud fallback transmits the prompt to Firebase AI Logic and the configured model. Choose a preference based on your privacy needs and understand that fallback semantics may select the cloud.
- AI output can be wrong. Evidence excerpts not found verbatim in the original text are removed; other model judgements still need human review.
- Never use an analysis as the sole basis for financial, employment, legal or safety-critical decisions. Do not share passwords, PINs, one-time codes, full card details, private keys or identity documents.

## Tests and verification status

Unit tests cover response parsing (valid/fenced/malformed JSON), risk-category validation, malformed arrays, output caps, evidence excerpt integrity, source-label resolution and Firebase/connection/quota error messaging. Run `npm run test:core` for the dependency-light Node suite or `npm test` for the Vitest suite after dependencies are installed.

**Build-environment record (November 29, 2026):**

- TypeScript/TSX syntax parse: 10 source, test and config files parsed with the globally installed TypeScript parser; 0 syntax diagnostics.
- `npm run test:core`: 12 tests passed, 0 failed, using Node's built-in test runner and the globally available TypeScript compiler.
- `npm install`: could not complete because this execution environment could not resolve `registry.npmjs.org` (`EAI_AGAIN`). No dependencies or package lockfile were generated.
- `npm run typecheck` / `npm run build`: blocked because Vite and Node type packages were unavailable; TypeScript reported missing `vite/client` and `node` type definitions.
- `npm test`: could not run because the Vitest executable was not installed.
- The browser UI, Firebase cloud call and Chrome on-device inference were not end-to-end verified in this build environment. Chromium 144 was installed, but a headless runtime probe did not complete within the environment's execution limit.

A live cloud inference test requires your Firebase project, App Check registration and safelisted local debug token. A true on-device test requires a compatible Chrome desktop install and an available local model. Neither execution path should be represented as verified until the runtime response reports its `inferenceSource`. After you extract the project, run `npm install`, `npm run typecheck`, `npm test` and `npm run build` on a machine with npm registry access before using it for the hackathon demo.

## Hackathon demo script (about 90 seconds)

1. Open TRUSTLINE and introduce the goal: inspect a message without pretending the model can prove who sent it.
2. Choose **Job offer** and point out the text-only input, character limit and privacy defaults.
3. Keep **Prefer on-device** selected, click **Analyse message**, and wait for the report.
4. Show the reported risk category, warning/reassuring signals and quoted excerpts. Point out that every excerpt is checked against the original text.
5. Show the unknowns, independent verification steps and optional suggested reply.
6. Point to the source pill. Explain that it reflects `response.inferenceSource`, not an assumed source. Switch to **Prefer cloud** and run a second analysis only if the project/App Check configuration and quota are ready.
7. Clear the workspace and close by explaining that AI provides signals, not verdicts.

## Official references checked for this build

- Firebase AI Logic — Web hybrid getting started: https://firebase.google.com/docs/ai-logic/hybrid/web/get-started
- Firebase AI Logic — Web hybrid configuration options and `inferenceSource`: https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options
- Firebase AI Logic — structured output for hybrid Web experiences: https://firebase.google.com/docs/ai-logic/hybrid/web/generate-structured-output
- Firebase AI Logic — App Check: https://firebase.google.com/docs/ai-logic/app-check
- Firebase App Check — Web debug provider: https://firebase.google.com/docs/app-check/web/debug-provider
- Chrome for Developers — Prompt API: https://developer.chrome.com/docs/ai/prompt-api

## License

MIT. See [LICENSE](LICENSE).
