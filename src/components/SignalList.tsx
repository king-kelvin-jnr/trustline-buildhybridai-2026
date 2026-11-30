import { Check, ShieldAlert } from 'lucide-react';
import type { Signal } from '../lib/report';

type SignalListProps = {
  title: string;
  description: string;
  signals: Signal[];
  tone: 'warning' | 'positive';
};

export function SignalList({ title, description, signals, tone }: SignalListProps) {
  const Icon = tone === 'warning' ? ShieldAlert : Check;

  return (
    <section className={`signal-panel signal-panel--${tone}`} aria-label={title}>
      <div className="section-heading">
        <div className="section-heading__icon"><Icon size={17} aria-hidden="true" /></div>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <span className="section-count">{signals.length}</span>
      </div>
      {signals.length === 0 ? (
        <p className="empty-signal">No clear {tone === 'warning' ? 'warning' : 'reassuring'} signals were identified in the supplied text.</p>
      ) : (
        <div className="signal-items">
          {signals.map((signal, index) => (
            <article className="signal-item" key={`${signal.title}-${index}`}>
              <h4>{signal.title}</h4>
              <p>{signal.detail}</p>
              {signal.evidenceExcerpt ? (
                <blockquote className="evidence-quote">“{signal.evidenceExcerpt}”</blockquote>
              ) : (
                <span className="evidence-missing">No verified verbatim excerpt</span>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
