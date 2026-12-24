import { LogIn, LogOut, Megaphone, PenLine, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { CATEGORIES, categoryKeys, type CategoryKey } from '../../shared';
import { Admin } from './Admin';
import { api, refreshSession, type Excuse, type Me } from './api';
import { ErrorNote, ExcuseCard, Leaderboard, ReportDialog, Skeleton, SubmitDialog } from './components';

const SORTS = [['trending', 'Trending'], ['top', 'Most voted'], ['latest', 'Latest']] as const;
type Sort = (typeof SORTS)[number][0];

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const go = (to: string) => (e: MouseEvent) => {
    e.preventDefault();
    window.history.pushState(null, '', to);
    setPath(to);
    window.scrollTo(0, 0);
  };
  return [path, go] as const;
}

export function App() {
  const [path, go] = usePath();
  const [me, setMe] = useState<Me | null>(null);
  const [sort, setSort] = useState<Sort>('trending');
  const [category, setCategory] = useState<CategoryKey | ''>('');
  const [items, setItems] = useState<Excuse[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<ReactNode>(
    window.location.search.includes('auth=failed') ? 'Sign-in did not complete. Please try again.' : null,
  );
  const [composing, setComposing] = useState(false);
  const [reporting, setReporting] = useState<Excuse | null>(null);
  const [version, setVersion] = useState(0);
  const user = me?.user ?? null;

  const loadMe = useCallback(async () => {
    try {
      let { data } = await api<Me>('/auth/me');
      if (!data.user && data.canRefresh && (await refreshSession())) ({ data } = await api<Me>('/auth/me'));
      setMe(data);
    } catch {
      setMe({ user: null, accessExpiresAt: null, canRefresh: false, authConfigured: true });
    }
  }, []);
  useEffect(() => { void loadMe(); }, [loadMe]);

  // Renew a minute before the access token expires.
  useEffect(() => {
    if (!me?.user || !me.accessExpiresAt) return;
    const t = setTimeout(() => void refreshSession().then(loadMe), Math.max(me.accessExpiresAt - Date.now() - 60_000, 5_000));
    return () => clearTimeout(t);
  }, [me, loadMe]);

  const ready = me !== null;
  const userId = user?.id;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const q = new URLSearchParams({ sort, page: String(page), ...(category && { category }) });
    api<{ items: Excuse[]; hasMore: boolean }>(`/excuses?${q}`)
      .then(({ data }) => {
        if (!live) return;
        setItems((old) => (page === 1 || !old ? data.items : [...old, ...data.items.filter((n) => !old.some((o) => o.id === n.id))]));
        setHasMore(data.hasMore);
        setError('');
      })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [ready, userId, sort, category, page, version]);

  const reload = () => { setPage(1); setVersion((v) => v + 1); };
  const filter = (next: () => void) => { setItems(null); setPage(1); next(); };

  const signIn = me && !me.authConfigured ? (
    <button className="btn-quiet" onClick={() => setNotice('Google sign-in is not configured on this server yet.')}><LogIn size={16} aria-hidden />Sign in</button>
  ) : (
    <a className="btn-quiet" href="/api/auth/google"><LogIn size={16} aria-hidden />Sign in</a>
  );
  const needSignIn = (what: string) =>
    setNotice(<>Sign in with Google to {what}. {me?.authConfigured && <a className="font-semibold underline" href="/api/auth/google">Sign in</a>}</>);

  async function vote(target: Excuse) {
    if (!user) return needSignIn('vote');
    const patch = (next: Partial<Excuse>) => setItems((l) => l?.map((e) => (e.id === target.id ? { ...e, ...next } : e)) ?? l);
    patch({ voted: !target.voted, votes: target.votes + (target.voted ? -1 : 1) });
    try {
      const { data } = await api<Excuse>(`/excuses/${target.id}/vote`, target.voted ? 'DELETE' : 'PUT');
      patch(data);
      setVersion((v) => v + 1);
    } catch (e) {
      patch({ voted: target.voted, votes: target.votes });
      setNotice(`Vote not saved: ${(e as Error).message}`);
    }
  }

  async function signOut() {
    try {
      await api('/auth/logout', 'POST');
      window.location.assign('/');
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  const compose = () => (user ? setComposing(true) : needSignIn('drop an excuse'));
  const link = (to: string, label: string) => (
    <a href={to} onClick={go(to)} aria-current={path === to ? 'page' : undefined}
      className="hover:text-brand aria-[current=page]:text-brand inline-flex min-h-11 items-center px-2 text-sm font-semibold">{label}</a>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <a href="#main" className="btn-primary sr-only focus:not-sr-only focus:absolute focus:top-2">Skip to content</a>
      <header className="border-line flex flex-wrap items-center justify-between gap-2 border-b py-3">
        <a href="/" onClick={go('/')} className="font-display flex items-center gap-2 text-lg font-extrabold">
          <span className="bg-brand grid size-9 -rotate-6 place-items-center rounded-xl text-white"><Megaphone size={20} aria-hidden /></span>
          Excuse Marketplace
        </a>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          {link('/', 'Explore')}
          {link('/leaderboard', 'Leaderboard')}
          {user?.role === 'ADMIN' && link('/admin', 'Admin')}
          {user ? (
            <>
              <span className="text-muted hidden px-2 text-sm sm:inline">{user.displayName}</span>
              <button className="btn-quiet" onClick={signOut}><LogOut size={16} aria-hidden />Sign out</button>
            </>
          ) : signIn}
        </nav>
      </header>

      <div role="status" aria-live="polite">
        {notice && (
          <div className="bg-ink mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-2 text-white">
            <span>{notice}</span>
            <button className="btn px-3" onClick={() => setNotice(null)}>Dismiss</button>
          </div>
        )}
      </div>

      <main id="main">
        {path === '/admin' ? (
          !ready ? <p className="py-10">Checking access…</p>
            : user?.role === 'ADMIN' ? <Admin />
              : <div className="py-16 text-center"><ShieldCheck className="text-muted mx-auto" size={40} aria-hidden /><h1 className="mt-3 text-2xl font-bold">Admins only</h1></div>
        ) : path === '/leaderboard' ? (
          <div className="mx-auto max-w-2xl py-10"><Leaderboard version={version} /></div>
        ) : (
          <>
            <section className="py-12 sm:py-20">
              <h1 className="max-w-3xl text-5xl leading-[1.02] font-extrabold sm:text-7xl">
                Bad excuses. <span className="text-brand sm:block decoration-pop underline decoration-wavy decoration-4 underline-offset-8">Great creativity.</span>
              </h1>
              <p className="text-muted mt-6 text-lg">For laughs, not for your lecturer.</p>
              <button className="btn-primary mt-6 min-h-13 px-7 text-base" onClick={compose}><PenLine size={18} aria-hidden />Drop an Excuse</button>
            </section>

            <div className="flex flex-wrap items-center gap-3 pb-5">
              <div role="group" aria-label="Sort" className="border-line flex rounded-full border bg-white p-1">
                {SORTS.map(([key, label]) => (
                  <button key={key} aria-pressed={sort === key} onClick={() => sort !== key && filter(() => setSort(key))}
                    className={`btn px-4 ${sort === key ? 'bg-ink text-white' : ''}`}>{label}</button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                Category
                <select className="field mt-0 w-auto rounded-full" value={category} onChange={(e) => filter(() => setCategory(e.target.value as CategoryKey | ''))}>
                  <option value="">All</option>
                  {categoryKeys.map((k) => <option key={k} value={k}>{CATEGORIES[k]}</option>)}
                </select>
              </label>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section aria-label="Excuses" aria-busy={!items && !error}>
                {error && <ErrorNote message={error} onRetry={reload} />}
                <div className="grid gap-4 sm:grid-cols-2">
                  {!items && !error && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} />)}
                  {items?.map((e) => (
                    <ExcuseCard key={e.id} excuse={e} onVote={() => vote(e)} onReport={() => (user ? setReporting(e) : needSignIn('report'))} />
                  ))}
                </div>
                {items?.length === 0 && (
                  <div className="card p-10 text-center">
                    <p className="font-display text-xl font-bold">Suspiciously honest in here.</p>
                    <button className="btn-primary mt-4" onClick={compose}>Drop the first excuse</button>
                  </div>
                )}
                {hasMore && <button className="btn-quiet mx-auto mt-5 flex" onClick={() => setPage(page + 1)}>Load more</button>}
              </section>
              <Leaderboard version={version} />
            </div>
          </>
        )}
      </main>

      <footer className="border-line text-muted mt-16 border-t py-6 text-sm">Excuse Marketplace · Entertainment only.</footer>

      {composing && (
        <SubmitDialog
          onClose={() => setComposing(false)}
          onCreated={() => { setComposing(false); setNotice('Your excuse is live.'); setSort('latest'); setCategory(''); reload(); }}
        />
      )}
      {reporting && (
        <ReportDialog excuse={reporting} onClose={() => setReporting(null)}
          onDone={() => { setReporting(null); setNotice('Report sent. A moderator will take a look.'); }} />
      )}
    </div>
  );
}
