import { Database, Monitor, Server, Zap } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { api, type Excuse } from './api';
import { ErrorNote } from './components';

interface Hit { n: number; cache: string; ms: number }
const STORY: Record<string, string> = {
  HIT: 'Redis had the answer. The cached copy went straight back and PostgreSQL was never asked.',
  MISS: 'Redis was empty, so the API queried PostgreSQL and stored the result in Redis.',
  BYPASS: 'Redis is unavailable, so the API answered directly from PostgreSQL.',
};

export function UnderTheHood({ ttl, role }: { ttl: number; role: string }) {
  const [health, setHealth] = useState('checking');
  const [history, setHistory] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/health').then((r) => setHealth(r.ok ? 'healthy' : 'degraded'), () => setHealth('unreachable'));
  }, []);

  async function request() {
    setBusy(true);
    const t0 = performance.now();
    try {
      const { headers } = await api<Excuse[]>('/leaderboard');
      const hit = { cache: headers.get('X-Cache') ?? 'unknown', ms: Math.round(performance.now() - t0) };
      setHistory((h) => [{ ...hit, n: (h[0]?.n ?? 0) + 1 }, ...h].slice(0, 5));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const last = history[0];
  const db = last?.cache === 'MISS' || last?.cache === 'BYPASS';
  const nodes = [
    { name: 'Client', icon: Monitor, on: Boolean(last), note: last ? `${last.ms} ms round trip` : '' },
    { name: 'API', icon: Server, on: Boolean(last), note: '' },
    { name: 'Redis', icon: Zap, on: last?.cache === 'HIT' || last?.cache === 'MISS', note: { HIT: 'returned copy', MISS: `stored for ${ttl}s`, BYPASS: 'unavailable' }[last?.cache ?? ''] ?? '' },
    { name: 'PostgreSQL', icon: Database, on: db, note: last ? (db ? 'queried' : 'not needed') : '' },
  ];
  const fact = (k: string, v: string) => <div><dt>{k}</dt><dd>{v}</dd></div>;

  return (
    <section className="hood" aria-labelledby="hood">
      <h2 id="hood" className="text-3xl font-extrabold">Under the Hood</h2>
      <dl className="hood-facts">
        {fact('Backend', health)}{fact('Your role', role)}{fact('Cache TTL', `${ttl}s`)}{fact('Last request', last?.cache ?? 'none yet')}
      </dl>
      <div className="flow" key={last?.n ?? 0} data-cache={last?.cache}>
        {nodes.map(({ name, icon: Icon, on, note }, i) => (
          <Fragment key={name}>
            {i > 0 && <span className={`wire ${on ? 'on' : ''}`} style={{ animationDelay: `${i * 0.22 - 0.11}s` }} aria-hidden />}
            <div className={`node ${on ? 'on' : ''}`} style={{ animationDelay: `${i * 0.22}s` }}>
              <Icon aria-hidden /><strong>{name}</strong><small>{note || '\u00a0'}</small>
            </div>
          </Fragment>
        ))}
      </div>
      <p className="min-h-12" aria-live="polite">{last ? (STORY[last.cache] ?? 'No cache status was returned.') : 'Send a request to see which path it takes.'}</p>
      {error && <ErrorNote message={error} />}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn-lime" onClick={request} disabled={busy}>{busy ? 'Requesting…' : 'Request leaderboard'}</button>
        {history.length > 0 && (
          <ol className="flex flex-wrap gap-2 text-sm" aria-label="Recent requests, newest first">
            {history.map((h) => <li key={h.n} className="rounded-md border border-white/40 px-2 py-1 font-mono">{h.cache} {h.ms}ms</li>)}
          </ol>
        )}
      </div>
    </section>
  );
}
