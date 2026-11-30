export interface RuntimeCapabilities {
  cloudConfigPresent: boolean;
  browserEligible: boolean;
}

export function describeAnalysisError(cause: unknown, capabilities: RuntimeCapabilities): string {
  const detail = cause instanceof Error ? cause.message : 'An unexpected error prevented analysis.';
  const lower = detail.toLowerCase();

  if (!capabilities.cloudConfigPresent && !capabilities.browserEligible) {
    return 'This device does not appear ready for on-device inference, and Firebase cloud fallback is not configured. Add your Firebase App Check site key and check Chrome desktop 139+ for local inference.';
  }
  if (lower.includes('app check') || lower.includes('appcheck') || lower.includes('attest')) {
    return 'Firebase App Check blocked the request. In local development, enable the debug provider and safelist its token in Firebase Console. For production, register a supported App Check provider.';
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('offline')) {
    return 'The request could not reach Firebase. Check your connection and Firebase AI Logic setup, then retry.';
  }
  if (lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('429')) {
    return 'The model service is temporarily rate-limited. Wait before retrying, or check your Firebase AI Logic quota and billing settings.';
  }
  return `Analysis could not be completed. ${detail.slice(0, 260)}`;
}
