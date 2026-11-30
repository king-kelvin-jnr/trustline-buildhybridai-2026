import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { analystInstructions } from './prompt';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  Schema,
} from 'firebase/ai';

export type InferencePreference = 'prefer-device' | 'prefer-cloud';
export type FirebaseModel = ReturnType<typeof getGenerativeModel>;

const env = import.meta.env;
const requiredFirebaseValues = [
  env.VITE_FIREBASE_API_KEY,
  env.VITE_FIREBASE_AUTH_DOMAIN,
  env.VITE_FIREBASE_PROJECT_ID,
  env.VITE_FIREBASE_APP_ID,
];

export const firebaseConfigured = requiredFirebaseValues.every(
  (value) => typeof value === 'string' && value.trim().length > 0 && !value.startsWith('your-'),
);

export const appCheckConfigured = Boolean(
  env.VITE_FIREBASE_APPCHECK_SITE_KEY &&
    !env.VITE_FIREBASE_APPCHECK_SITE_KEY.startsWith('your-'),
);

export const cloudConfigPresent = firebaseConfigured && appCheckConfigured;
export const configuredCloudModel = env.VITE_GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

let appInitialized = false;
let appCheckInitialized = false;

function initializeFirebaseServices(): void {
  if (!firebaseConfigured || appInitialized) return;

  const app = getApps().length > 0
    ? getApp()
    : initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
        ...(env.VITE_FIREBASE_MESSAGING_SENDER_ID
          ? { messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID }
          : {}),
        ...(env.VITE_FIREBASE_STORAGE_BUCKET
          ? { storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET }
          : {}),
      });

  if (appCheckConfigured && !appCheckInitialized) {
    const debugTokenEnabled = import.meta.env.DEV && env.VITE_APPCHECK_DEBUG_TOKEN === 'true';
    if (debugTokenEnabled) {
      // Firebase documents this flag for local development. The generated token must
      // be safelisted manually in Firebase Console and must never be shipped.
      (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }

    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(env.VITE_FIREBASE_APPCHECK_SITE_KEY!),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckInitialized = true;
  }

  appInitialized = true;
}

const reportSchema = Schema.object({
  properties: {
    riskLevel: Schema.enumString({ enum: ['Low concern', 'Caution', 'High concern'] }),
    riskRationale: Schema.string(),
    summary: Schema.string(),
    suspiciousSignals: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          detail: Schema.string(),
          evidenceExcerpt: Schema.string(),
        },
      }),
    }),
    reassuringSignals: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          detail: Schema.string(),
          evidenceExcerpt: Schema.string(),
        },
      }),
    }),
    uncertainties: Schema.array({ items: Schema.string() }),
    verificationSteps: Schema.array({ items: Schema.string() }),
    suggestedReply: Schema.string(),
  },
});



export function createTrustlineModel(preference: InferencePreference): FirebaseModel {
  initializeFirebaseServices();
  if (!firebaseConfigured) {
    throw new Error('Firebase is not configured. Add the required VITE_FIREBASE_* values to your .env file.');
  }

  const app = getApp();
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const mode = preference === 'prefer-device'
    ? InferenceMode.PREFER_ON_DEVICE
    : InferenceMode.PREFER_IN_CLOUD;

  return getGenerativeModel(ai, {
    mode,
    inCloudParams: {
      model: configuredCloudModel,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: reportSchema,
        temperature: 0.2,
        maxOutputTokens: 1800,
      },
    },
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        initialPrompts: [
          {
            role: 'system',
            content: [{ type: 'text', value: analystInstructions }],
          },
        ],
      },
      promptOptions: {
        responseConstraint: reportSchema,
      },
    },
  });
}


export type DeviceModelAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported' | 'unknown';

export async function checkDeviceModelAvailability(): Promise<DeviceModelAvailability> {
  const api = (globalThis as typeof globalThis & {
    LanguageModel?: {
      availability: (options: {
        expectedInputs: Array<{ type: 'text'; languages: string[] }>;
        expectedOutputs: Array<{ type: 'text'; languages: string[] }>;
      }) => Promise<string>;
    };
  }).LanguageModel;

  if (!api || typeof api.availability !== 'function') return 'unsupported';
  try {
    const status = await api.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    if (status === 'available' || status === 'downloadable' || status === 'downloading' || status === 'unavailable') {
      return status;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function describeDeviceAvailability(status: DeviceModelAvailability): string {
  switch (status) {
    case 'available': return 'Prompt API reports that the local model is available.';
    case 'downloadable': return 'Prompt API reports that the local model can be downloaded when you analyse.';
    case 'downloading': return 'Prompt API reports that the local model is downloading.';
    case 'unavailable': return 'Prompt API reports that the local model is unavailable on this device.';
    case 'unsupported': return 'Chrome Prompt API is not detected in this browser session.';
    default: return 'Local model readiness could not be determined before analysis.';
  }
}

export function getBrowserReadiness(): {
  browserEligible: boolean;
  browserLabel: string;
  reason: string;
} {
  if (typeof navigator === 'undefined') {
    return { browserEligible: false, browserLabel: 'Browser unavailable', reason: 'Open TRUSTLINE in a supported desktop browser.' };
  }

  const userAgent = navigator.userAgent;
  const isChrome = /Chrome\/(\d+)/.test(userAgent) && !/Edg\//.test(userAgent) && !/OPR\//.test(userAgent);
  const chromeMatch = isChrome ? userAgent.match(/Chrome\/(\d+)/) : null;
  const version = chromeMatch ? Number(chromeMatch[1]) : 0;
  const isDesktop = !/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
  const hasPromptApi = 'LanguageModel' in globalThis;
  const isEligible = isDesktop && version >= 139 && hasPromptApi;

  if (isEligible) {
    return {
      browserEligible: true,
      browserLabel: `Chrome ${version} · Prompt API detected`,
      reason: 'Chrome desktop meets the documented browser/API checks. Model readiness is confirmed only during initialization.',
    };
  }

  if (version >= 139 && isDesktop && !hasPromptApi) {
    return {
      browserEligible: false,
      browserLabel: `Chrome ${version} · Prompt API not detected`,
      reason: 'Check Chrome built-in AI availability, device resources, and the Prompt API flag. Cloud fallback may still work.',
    };
  }

  return {
    browserEligible: false,
    browserLabel: 'Local inference not detected',
    reason: 'On-device inference requires Chrome desktop 139+ with the Prompt API available. Cloud inference can still work when Firebase and App Check are configured.',
  };
}
