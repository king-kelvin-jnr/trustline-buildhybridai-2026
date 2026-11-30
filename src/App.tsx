import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  Check,
  CheckCheck,
  ClipboardCheck,
  Copy,
  Cpu,
  FileText,
  Info,
  LoaderCircle,
  LockKeyhole,
  MessageSquareText,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { SignalList } from './components/SignalList';
import { describeAnalysisError } from './lib/errors';
import {
  appCheckConfigured,
  checkDeviceModelAvailability,
  cloudConfigPresent,
  describeDeviceAvailability,
  createTrustlineModel,
  firebaseConfigured,
  getBrowserReadiness,
  type DeviceModelAvailability,
  type InferencePreference,
} from './lib/firebase';
import { buildAnalysisPrompt } from './lib/prompt';
import {
  parseModelReport,
  resolveInferenceSource,
  riskClass,
  type AnalysisRecord,
} from './lib/report';
import './styles.css';

const MAX_MESSAGE_LENGTH = 12000;

const examples = [
  {
    label: 'Job offer',
    text: 'Congratulations! You have been shortlisted for a remote data entry role paying $850 per week. To activate your employee profile, send a $45 processing fee today. Reply with your full name and a photo of your ID so we can issue your contract.',
  },
  {
    label: 'Payment request',
    text: 'Your delivery is on hold due to an unpaid customs balance. Pay ₦18,500 within 30 minutes using the transfer details below or your parcel will be returned. Do not call the courier office because their lines are busy.',
  },
];

function getSourceLabel(source: AnalysisRecord['inferenceSource']): string {
  if (source === 'ON_DEVICE') return 'On-device inference';
  if (source === 'IN_CLOUD') return 'Firebase cloud inference';
  return 'Inference source unverified';
}

function getSourceNote(source: AnalysisRecord['inferenceSource']): string {
  if (source === 'ON_DEVICE') return 'The Firebase AI Logic response confirms this analysis ran on this device.';
  if (source === 'IN_CLOUD') return 'The Firebase AI Logic response confirms this analysis used the configured cloud model.';
  return 'The SDK did not provide a recognized inference source, so TRUSTLINE will not guess where this ran.';
}

export default function App() {
  const [message, setMessage] = useState('');
  const [preference, setPreference] = useState<InferencePreference>('prefer-device');
  const [record, setRecord] = useState<AnalysisRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deviceProgress, setDeviceProgress] = useState<number | null>(null);
  const [deviceState, setDeviceState] = useState('On-device readiness is checked when you analyse.');
  const [copied, setCopied] = useState(false);
  const [deviceAvailability, setDeviceAvailability] = useState<DeviceModelAvailability>('unknown');
  const browser = useMemo(() => getBrowserReadiness(), []);

  useEffect(() => {
    let active = true;
    void checkDeviceModelAvailability().then((status) => {
      if (active) setDeviceAvailability(status);
    });
    return () => { active = false; };
  }, []);

  const handleAnalyze = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      setError('Paste a message or choose an example before starting an analysis.');
      return;
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(`Keep the message under ${MAX_MESSAGE_LENGTH.toLocaleString()} characters.`);
      return;
    }
    if (!firebaseConfigured) {
      setError('Firebase is not configured yet. Copy .env.example to .env and add your Firebase Web app values before running an analysis.');
      return;
    }

    setBusy(true);
    setError('');
    setRecord(null);
    setDeviceProgress(null);
    setDeviceState('Requesting on-device model initialisation…');

    try {
      const model = createTrustlineModel(preference);
      // Firebase requires this call after a user gesture and before generateContent.
      // Do not wait for a first-time model download: PREFER_* modes can then use
      // their documented fallback path while Chrome prepares the local model.
      try {
        void model.initializeDeviceModel((progress) => {
          if (Number.isFinite(progress)) {
            const bounded = Math.max(0, Math.min(1, progress));
            setDeviceProgress(bounded);
            setDeviceState(bounded >= 1 ? 'On-device model initialised.' : 'Chrome is preparing its on-device model.');
          }
        }).then(() => {
          setDeviceState('On-device model initialised.');
        }).catch(() => {
          setDeviceState('On-device initialisation was unavailable. Hybrid inference may use its cloud fallback.');
        });
      } catch {
        // Some browsers reject on-device initialisation synchronously. In a hybrid
        // mode, still try generateContent so the SDK can use the configured fallback.
        setDeviceState('On-device initialisation is unavailable. Trying the configured hybrid fallback.');
      }

      const result = await model.generateContent(buildAnalysisPrompt(trimmed));
      const rawText = result.response.text();
      const parsed = parseModelReport(rawText, trimmed);
      parsed.inferenceSource = resolveInferenceSource(
        (result.response as unknown as { inferenceSource?: unknown }).inferenceSource,
      );
      setRecord(parsed);
    } catch (cause) {
      setError(describeAnalysisError(cause, { cloudConfigPresent, browserEligible: browser.browserEligible }));
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setMessage('');
    setRecord(null);
    setError('');
    setDeviceProgress(null);
    setDeviceState('On-device readiness is checked when you analyse.');
    setCopied(false);
  };

  const handleCopyReply = async () => {
    if (!record?.report.suggestedReply) return;
    try {
      await navigator.clipboard.writeText(record.report.suggestedReply);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access was blocked. Select the reply text and copy it manually.');
    }
  };

  const risk = record ? riskClass(record.report.riskLevel) : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="TRUSTLINE home">
          <span className="brand-mark"><Shield size={21} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="brand-name">TRUSTLINE<span className="brand-period">.</span></span>
        </a>
        <nav className="top-nav" aria-label="Main navigation">
          <a href="#workspace">Workspace</a>
          <a href="#method">How it works</a>
        </nav>
        <div className="topbar-trust"><span className="status-pip" /> Private by default</div>
      </header>

      <main id="top" className="page-wrap">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> A second look for digital life</div>
            <h1 id="hero-title">Pause before<br /><em>you trust.</em></h1>
            <p className="hero-description">A clearer way to examine messages, offers and payment requests before you act. Evidence first. Certainty never assumed.</p>
          </div>
          <div className="hero-side-note">
            <div className="hero-side-icon"><ShieldCheck size={19} aria-hidden="true" /></div>
            <p>Trust is earned.<br /><strong>Verification is a habit.</strong></p>
          </div>
        </section>

        <div className="workspace-grid" id="workspace">
          <section className="workspace-card" aria-labelledby="workspace-title">
            <div className="card-kicker-row">
              <div className="card-kicker"><span className="kicker-dot" /> ANALYSIS WORKSPACE</div>
              <span className="input-limit">TEXT ONLY · UP TO 12,000 CHARACTERS</span>
            </div>
            <div className="workspace-title-row">
              <div>
                <h2 id="workspace-title">What did they send you?</h2>
                <p>Paste the message, job offer, claim or payment request you want to examine.</p>
              </div>
              <div className="workspace-icon"><FileText size={20} aria-hidden="true" /></div>
            </div>

            <label className="sr-only" htmlFor="message-input">Message to analyse</label>
            <textarea
              id="message-input"
              value={message}
              onChange={(event) => {
                setMessage(event.target.value.slice(0, MAX_MESSAGE_LENGTH));
                if (error) setError('');
              }}
              placeholder={'Paste the message here…\n\nInclude the wording that made you pause. You can remove names, phone numbers and other personal details first.'}
              maxLength={MAX_MESSAGE_LENGTH}
              rows={8}
              disabled={busy}
            />
            <div className="composer-meta">
              <span><LockKeyhole size={13} aria-hidden="true" /> Your text is not saved by TRUSTLINE</span>
              <span className={message.length > MAX_MESSAGE_LENGTH * 0.9 ? 'char-count char-count--near' : 'char-count'}>{message.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}</span>
            </div>

            <div className="example-row" aria-label="Example messages">
              <span>TRY AN EXAMPLE</span>
              {examples.map((example) => (
                <button
                  type="button"
                  className="example-chip"
                  key={example.label}
                  onClick={() => {
                    setMessage(example.text);
                    setRecord(null);
                    setError('');
                  }}
                  disabled={busy}
                >
                  {example.label} <ArrowDownRight size={13} aria-hidden="true" />
                </button>
              ))}
            </div>

            <div className="inference-control">
              <div className="inference-control__copy">
                <span className="mini-label">INFERENCE PREFERENCE</span>
                <strong><Cpu size={15} aria-hidden="true" /> Hybrid AI</strong>
              </div>
              <div className="segmented" role="group" aria-label="Inference preference">
                <button type="button" className={preference === 'prefer-device' ? 'segment is-active' : 'segment'} onClick={() => setPreference('prefer-device')} disabled={busy}>Prefer on-device</button>
                <button type="button" className={preference === 'prefer-cloud' ? 'segment is-active' : 'segment'} onClick={() => setPreference('prefer-cloud')} disabled={busy}>Prefer cloud</button>
              </div>
            </div>
            <div className="inference-footnote">
              {preference === 'prefer-device'
                ? 'Try Chrome on-device first; use Firebase cloud only when the local model is unavailable.'
                : 'Try Firebase cloud first; fall back to Chrome on-device when the cloud path is unavailable.'}
            </div>

            {error && (
              <div className="error-banner" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>{error}</span>
                <button type="button" className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button>
              </div>
            )}

            {busy && (
              <div className="loading-state" role="status" aria-live="polite">
                <LoaderCircle className="spin" size={18} aria-hidden="true" />
                <div className="loading-copy">
                  <strong>Examining the signals</strong>
                  <span>{deviceState}</span>
                </div>
                {deviceProgress !== null && <span className="progress-value">{Math.round(deviceProgress * 100)}%</span>}
              </div>
            )}

            <div className="action-row">
              <button type="button" className="primary-button" onClick={handleAnalyze} disabled={busy || !message.trim()}>
                {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}
                {busy ? 'Analysing…' : 'Analyse message'}
                {!busy && <ArrowRight size={16} />}
              </button>
              <button type="button" className="clear-button" onClick={handleClear} disabled={busy || (!message && !record && !error)}>
                <Trash2 size={15} /> Clear
              </button>
            </div>
          </section>

          <aside className="right-rail" aria-label="TRUSTLINE principles and status">
            <section className="rail-card rail-card--dark">
              <div className="rail-eyebrow">THE TRUSTLINE STANDARD</div>
              <h3>Signals, not<br /><em>verdicts.</em></h3>
              <p>AI can help you notice patterns. It cannot confirm who sent a message or guarantee what happens next.</p>
              <div className="rail-rule" />
              <div className="rail-principle"><span>01</span><div><strong>Observe</strong><small>Spot pressure, unusual requests and context.</small></div></div>
              <div className="rail-principle"><span>02</span><div><strong>Verify</strong><small>Check through a channel you find independently.</small></div></div>
              <div className="rail-principle"><span>03</span><div><strong>Decide</strong><small>Keep control of the final decision.</small></div></div>
            </section>

            <section className="rail-card rail-card--light">
              <div className="rail-card-title"><LockKeyhole size={16} /><span>Privacy by default</span></div>
              <p>Your pasted text is processed for this analysis and is not written to a TRUSTLINE database or browser storage.</p>
              <div className="privacy-note"><CheckCheck size={15} /> No message history</div>
              <div className="privacy-note"><CheckCheck size={15} /> No URL crawling</div>
              <div className="privacy-note"><CheckCheck size={15} /> No automatic sharing</div>
            </section>

            <section className="runtime-card">
              <div className="runtime-card__top"><span className="runtime-label">RUNTIME CHECK</span><span className="runtime-indicator"><span /> ENV</span></div>
              <div className="runtime-line"><span className="runtime-icon"><Cpu size={14} /></span><div><strong>{browser.browserLabel}</strong><small>{describeDeviceAvailability(deviceAvailability)} {browser.reason}</small></div></div>
              <div className="runtime-line"><span className="runtime-icon"><Wifi size={14} /></span><div><strong>{cloudConfigPresent ? 'Firebase + App Check values detected' : 'Cloud fallback needs setup'}</strong><small>{firebaseConfigured ? (appCheckConfigured ? 'Client values and provider key found; token acceptance is confirmed only per request.' : 'Add a reCAPTCHA v3 site key to enable cloud fallback.') : 'Add Firebase Web app values in your .env file.'}</small></div></div>
            </section>
          </aside>
        </div>

        {record && (
          <section className="report" aria-labelledby="report-title" aria-live="polite">
            <div className="report-topline">
              <div className="card-kicker"><span className="kicker-dot" /> YOUR TRUSTLINE REPORT</div>
              <div className="report-actions"><span className="source-pill"><span />{getSourceLabel(record.inferenceSource)}</span><button type="button" className="text-button" onClick={handleClear}><RotateCcw size={14} /> New analysis</button></div>
            </div>
            <div className={`verdict-card verdict-card--${risk}`}>
              <div className="verdict-marker"><ShieldAlertIcon risk={risk ?? 'caution'} /></div>
              <div className="verdict-copy">
                <span className="mini-label">ASSESSMENT · NOT A GUARANTEE</span>
                <h2 id="report-title">{record.report.riskLevel}</h2>
                <p>{record.report.riskRationale}</p>
              </div>
              <div className="verdict-stamp">TRUSTLINE<br /><span>REVIEW</span></div>
            </div>

            <div className="report-summary">
              <div className="summary-icon"><MessageSquareText size={17} /></div>
              <div><span className="mini-label">AT A GLANCE</span><p>{record.report.summary}</p></div>
            </div>

            <div className="signal-grid">
              <SignalList title="Signals to question" description="Details that may warrant caution." signals={record.report.suspiciousSignals} tone="warning" />
              <SignalList title="Reassuring signals" description="Context that may reduce concern, if verified." signals={record.report.reassuringSignals} tone="positive" />
            </div>

            {record.evidenceRemoved > 0 && (
              <div className="evidence-note"><Info size={15} /> {record.evidenceRemoved} AI-provided excerpt{record.evidenceRemoved === 1 ? ' was' : 's were'} omitted because it could not be matched exactly to your pasted text.</div>
            )}

            <div className="action-grid">
              <section className="report-block report-block--checks">
                <div className="block-heading"><span className="block-icon"><ClipboardCheck size={16} /></span><div><h3>Before you act</h3><p>Independent checks to reduce uncertainty.</p></div></div>
                {record.report.verificationSteps.length > 0 ? (
                  <ol className="verification-list">
                    {record.report.verificationSteps.map((step, index) => <li key={`${index}-${step}`}><span>{String(index + 1).padStart(2, '0')}</span>{step}</li>)}
                  </ol>
                ) : <p className="empty-signal">No verification steps were returned. Seek an independent official contact before acting.</p>}
              </section>
              <section className="report-block report-block--uncertainty">
                <div className="block-heading"><span className="block-icon"><Info size={16} /></span><div><h3>What remains unknown</h3><p>Limits of a text-only review.</p></div></div>
                {record.report.uncertainties.length > 0 ? (
                  <ul className="uncertainty-list">{record.report.uncertainties.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                ) : <p className="empty-signal">The model did not list additional uncertainties. Sender identity and external facts are still unverified.</p>}
              </section>
            </div>

            {record.report.suggestedReply && (
              <section className="reply-block">
                <div className="reply-header"><div><span className="mini-label">OPTIONAL · EDIT BEFORE SENDING</span><h3>A measured reply</h3></div><button type="button" className="copy-button" onClick={handleCopyReply}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy reply'}</button></div>
                <p>{record.report.suggestedReply}</p>
              </section>
            )}

            <div className="report-disclaimer"><ShieldCheck size={15} /><span>{getSourceNote(record.inferenceSource)} TRUSTLINE provides decision support, not proof, legal advice or a guarantee of safety.</span></div>
          </section>
        )}

        <section className="method-section" id="method">
          <div className="method-heading">
            <div className="eyebrow"><span className="eyebrow-line" /> UNDER THE HOOD</div>
            <h2>One experience.<br /><em>Two places to think.</em></h2>
            <p>TRUSTLINE uses Firebase AI Logic’s hybrid inference support to choose where a single-turn analysis runs.</p>
          </div>
          <div className="method-cards">
            <article className="method-card">
              <div className="method-card-icon"><Cpu size={18} /></div>
              <span className="method-index">01 / LOCAL</span>
              <h3>On your device</h3>
              <p>When available, Firebase AI Logic can route the prompt to Chrome’s built-in Prompt API. The pasted text stays on your device for that inference path.</p>
            </article>
            <article className="method-card">
              <div className="method-card-icon"><Wifi size={18} /></div>
              <span className="method-index">02 / CLOUD</span>
              <h3>Firebase cloud</h3>
              <p>When the selected hybrid preference falls back to cloud, the request goes through Firebase AI Logic and is protected by Firebase App Check.</p>
            </article>
            <article className="method-card method-card--note">
              <div className="method-card-icon"><Info size={18} /></div>
              <span className="method-index">THE IMPORTANT PART</span>
              <h3>No pretend privacy</h3>
              <p>The report labels its source only when Firebase returns a recognised source value. Cloud fallback sends the prompt to the configured service.</p>
            </article>
          </div>
          <details className="setup-details">
            <summary>Local inference requirements and setup notes <ArrowDownRight size={15} /></summary>
            <div className="details-body">
              <p>On-device inference requires Chrome desktop 139 or later with the Prompt API available. Chrome may need built-in AI features enabled and the local model downloaded. Device storage, memory, CPU/GPU and browser configuration affect availability. TRUSTLINE does not claim the local model is ready based only on browser version.</p>
              <p>To test Chrome’s Prompt API, open <code>chrome://on-device-internals</code> and follow Chrome’s built-in AI status. Firebase’s local development guide also documents the Prompt API flag <code>chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</code>. Restart Chrome after changing flags.</p>
              <p>Cloud inference requires a Firebase project with Firebase AI Logic enabled and App Check configured. In localhost development, enable the App Check debug flag, then safelist the generated token in Firebase Console. Never commit that token.</p>
            </div>
          </details>
        </section>
      </main>

      <footer className="footer">
        <a className="brand brand--footer" href="#top"><span className="brand-mark"><Shield size={18} /></span><span className="brand-name">TRUSTLINE<span className="brand-period">.</span></span></a>
        <span>Pause. Check. Decide.</span>
        <span>Built for people, not panic.</span>
      </footer>
    </div>
  );
}

function ShieldAlertIcon({ risk }: { risk: 'low' | 'caution' | 'high' }) {
  return risk === 'low' ? <ShieldCheck size={23} /> : <AlertCircle size={23} />;
}
