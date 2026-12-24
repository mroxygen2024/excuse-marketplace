import { Database, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES } from '../../shared';
import { api, type Excuse } from './api';
import { ErrorNote, ago } from './components';

interface Stats { users: number; excuses: number; votes: number; openReports: number; cacheTtlSeconds: number }
interface Report {
  id: string;
  reason: string;
  createdAt: string;
  excuse: Pick<Excuse, 'id' | 'title' | 'description' | 'category'>;
}

function CachePanel({ ttl }: { ttl: number }) {
  const [last, setLast] = useState<{ status: string; at: string; count: number } | null>(null);
  const [error, setError] = useState('');
  async function request() {
    try {
      const r = await api<Excuse[]>('/leaderboard');
      setLast({ status: r.headers.get('X-Cache') ?? '?', at: new Date().toLocaleTimeString(), count: r.data.length });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="card p-5" aria-labelledby="cache">
      <h2 id="cache" className="flex items-center gap-2 text-xl font-bold"><Database size={20} aria-hidden />Leaderboard cache</h2>
      <dl className="mt-3 flex flex-wrap gap-8" aria-live="polite">
        <div><dt className="text-muted text-sm">Last request</dt><dd className="font-mono text-2xl font-bold">{last?.status ?? '—'}</dd></div>
        <div><dt className="text-muted text-sm">TTL</dt><dd className="font-mono text-2xl font-bold">{ttl}s</dd></div>
        {last && <div><dt className="text-muted text-sm">Received</dt><dd className="mt-1">{last.count} entries at {last.at}</dd></div>}
      </dl>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <button className="btn-quiet mt-4" onClick={request}>Request leaderboard</button>
    </section>
  );
}

export function Admin() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [excuses, setExcuses] = useState<Excuse[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, r, e] = await Promise.all([
        api<Stats>('/admin/stats'),
        api<Report[]>('/admin/reports'),
        api<{ items: Excuse[]; hasMore: boolean }>(`/excuses?sort=latest&page=${page}`),
      ]);
      setStats(s.data);
      setReports(r.data);
      setExcuses(e.data.items);
      setHasMore(e.data.hasMore);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  async function act(path: string, method: 'DELETE' | 'PATCH', confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await api(path, method, method === 'PATCH' ? { status: 'DISMISSED' } : undefined);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const remove = (id: string, title: string) =>
    act(`/admin/excuses/${id}`, 'DELETE', `Permanently remove “${title}”, with its votes and reports?`);

  return (
    <div className="space-y-6 py-8">
      <h1 className="text-4xl font-extrabold">Moderation</h1>
      {error && <ErrorNote message={error} onRetry={load} />}
      {stats && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([['Users', stats.users], ['Excuses', stats.excuses], ['Votes', stats.votes], ['Open reports', stats.openReports]] as const).map(([k, v]) => (
            <div key={k} className="card p-4"><dt className="text-muted text-sm">{k}</dt><dd className="font-display text-3xl font-extrabold">{v}</dd></div>
          ))}
        </dl>
      )}
      {stats && <CachePanel ttl={stats.cacheTtlSeconds} />}
      <section className="card p-5">
        <h2 className="text-xl font-bold">Reports</h2>
        {reports.length === 0 && <p className="text-muted mt-2">Nothing to review.</p>}
        {reports.map((r) => (
          <div key={r.id} className="border-line flex flex-wrap items-center gap-3 border-t py-3 first-of-type:mt-2">
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-semibold break-words">{r.excuse.title}</p>
              <p className="text-muted text-sm break-words">{r.excuse.description}</p>
              <p className="mt-1 text-sm break-words"><strong>Reason:</strong> {r.reason} · {ago(r.createdAt)}</p>
            </div>
            <button className="btn-quiet" onClick={() => act(`/admin/reports/${r.id}`, 'PATCH')}>Dismiss</button>
            <button className="btn-quiet text-red-700" onClick={() => remove(r.excuse.id, r.excuse.title)}><Trash2 size={16} aria-hidden />Remove</button>
          </div>
        ))}
      </section>
      <section className="card p-5">
        <h2 className="text-xl font-bold">All excuses</h2>
        {excuses.map((e) => (
          <div key={e.id} className="border-line flex items-center gap-3 border-t py-2 first-of-type:mt-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{e.title}</p>
              <p className="text-muted text-sm">{CATEGORIES[e.category]} · {e.votes} votes · {ago(e.createdAt)}</p>
            </div>
            <button className="btn-quiet text-red-700" onClick={() => remove(e.id, e.title)} aria-label={`Remove ${e.title}`}><Trash2 size={16} aria-hidden /></button>
          </div>
        ))}
        <div className="mt-3 flex gap-2">
          <button className="btn-quiet" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn-quiet" disabled={!hasMore} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </section>
    </div>
  );
}
