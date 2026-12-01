import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Platform quota & auth failure tap
let lastGmpIssueReason: 'quota' | 'referrer' | 'auth' | null = null;

const emitGmpIssue = (reason: 'quota' | 'referrer' | 'auth') => {
  lastGmpIssueReason = reason;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason } }));
};

(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.setTimeout(() => {
    emitGmpIssue(lastGmpIssueReason || 'quota');
  }, 0);
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('RefererNotAllowedMapError')) {
    emitGmpIssue('referrer');
  } else if (
    msg.includes('InvalidKeyMapError') ||
    msg.includes('ApiNotActivatedMapError')
  ) {
    emitGmpIssue('auth');
  } else if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('BillingNotEnabledMapError')
  ) {
    emitGmpIssue('quota');
  }
};

createRoot(document.getElementById('root')!).render(<App />);
