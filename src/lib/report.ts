export type RiskLevel = 'Low concern' | 'Caution' | 'High concern';

export interface Signal {
  title: string;
  detail: string;
  evidenceExcerpt: string;
}

export interface TrustlineReport {
  riskLevel: RiskLevel;
  riskRationale: string;
  summary: string;
  suspiciousSignals: Signal[];
  reassuringSignals: Signal[];
  uncertainties: string[];
  verificationSteps: string[];
  suggestedReply: string;
}

export type InferenceSource = 'ON_DEVICE' | 'IN_CLOUD' | 'UNVERIFIED';

export interface AnalysisRecord {
  report: TrustlineReport;
  inferenceSource: InferenceSource;
  evidenceRemoved: number;
}

export class ReportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReportValidationError';
  }
}

function asRecord(value: unknown, fieldName: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ReportValidationError(`The AI response has an invalid ${fieldName} field.`);
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, fieldName: string, maxLength = 1200): string {
  if (typeof value !== 'string') {
    throw new ReportValidationError(`The AI response has an invalid ${fieldName} field.`);
  }
  return value.trim().slice(0, maxLength);
}

function asStringArray(value: unknown, fieldName: string, maxItems = 8): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ReportValidationError(`The AI response has an invalid ${fieldName} list.`);
  }
  return value.slice(0, maxItems).map((item) => String(item).trim()).filter(Boolean);
}

function parseSignals(value: unknown, fieldName: string): Signal[] {
  if (!Array.isArray(value)) {
    throw new ReportValidationError(`The AI response has an invalid ${fieldName} list.`);
  }

  return value.slice(0, 8).map((item, index) => {
    const signal = asRecord(item, `${fieldName}[${index}]`);
    return {
      title: asString(signal.title, `${fieldName}[${index}].title`, 100),
      detail: asString(signal.detail, `${fieldName}[${index}].detail`, 480),
      evidenceExcerpt: asString(signal.evidenceExcerpt, `${fieldName}[${index}].evidenceExcerpt`, 220),
    };
  });
}

export function parseModelReport(rawText: string, submittedText: string): AnalysisRecord {
  let decoded: unknown;
  const normalized = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  try {
    decoded = JSON.parse(normalized) as unknown;
  } catch {
    throw new ReportValidationError('The AI returned an unreadable report. Retry the analysis.');
  }

  const source = asRecord(decoded, 'root');
  const riskLevel = source.riskLevel;
  if (riskLevel !== 'Low concern' && riskLevel !== 'Caution' && riskLevel !== 'High concern') {
    throw new ReportValidationError('The AI returned an unsupported risk category. Retry the analysis.');
  }

  const suspiciousSignals = parseSignals(source.suspiciousSignals, 'suspiciousSignals');
  const reassuringSignals = parseSignals(source.reassuringSignals, 'reassuringSignals');
  let evidenceRemoved = 0;

  // A quote is presented as evidence only if it appears verbatim in the user's text.
  const verifySignals = (signals: Signal[]): Signal[] => signals.map((signal) => {
    if (signal.evidenceExcerpt.length === 0 || submittedText.includes(signal.evidenceExcerpt)) {
      return signal;
    }
    evidenceRemoved += 1;
    return { ...signal, evidenceExcerpt: '' };
  });

  const report: TrustlineReport = {
    riskLevel,
    riskRationale: asString(source.riskRationale, 'riskRationale', 420),
    summary: asString(source.summary, 'summary', 700),
    suspiciousSignals: verifySignals(suspiciousSignals),
    reassuringSignals: verifySignals(reassuringSignals),
    uncertainties: asStringArray(source.uncertainties, 'uncertainties', 6),
    verificationSteps: asStringArray(source.verificationSteps, 'verificationSteps', 7),
    suggestedReply: asString(source.suggestedReply, 'suggestedReply', 650),
  };

  return { report, inferenceSource: 'UNVERIFIED', evidenceRemoved };
}

export function resolveInferenceSource(value: unknown): InferenceSource {
  return value === 'ON_DEVICE' || value === 'IN_CLOUD' ? value : 'UNVERIFIED';
}

export function riskClass(level: RiskLevel): 'low' | 'caution' | 'high' {
  if (level === 'High concern') return 'high';
  if (level === 'Caution') return 'caution';
  return 'low';
}
