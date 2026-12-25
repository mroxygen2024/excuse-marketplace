import { Coffee, Flame, Ghost, LogIn, LogOut, Menu, Plus, ShieldCheck, X } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { CATEGORIES, categoryKeys, type CategoryKey } from '../../shared';
import { Hero } from './Hero';
import { Leaderboard } from './Leaderboard';
import { api, refreshSession, type Excuse, type Me } from './api';
import { Logo } from './art';
import { LOOK } from './categories';
import { ExcuseCard, ReportDialog, Skeleton, StateCard, SubmitDialog } from './components';
import { MOTION_OK, allows, useScrollRefresh } from './motion';

const Admin = lazy(() => import('./Admin').then((m) => ({ default: m.Admin })));

const VIEWS = {
  trending: { label: 'Trending now', title: 'Trending excuses', query: 'sort=trending' },
  week: { label: 'This week', title: 'Trending excuses', query: 'sort=top&period=week' },
  today: { label: 'Today', title: 'Trending excuses', query: 'sort=top&period=today' },
  top: { label: 'All time', title: 'Top excuses', query: 'sort=top' },
  latest: { label: 'Latest', title: 'Latest excuses', query: 'sort=latest' },
} as const;
type View = keyof typeof VIEWS;

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const go = useCallback((to: string) => {
    window.history.pushState(null, '', to);
    setPath(to);
    window.scrollTo(0, 0);
  }, []);
  return [path, go] as const;
}

export function App() {
  const [path, go] = usePath();
  const [me, setMe] = useState<Me | null>(null);
  const [view, setView] = useState<View>('trending');
  const [category, setCategory] = useState<CategoryKey | ''>('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Excuse[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [batch, setBatch] = useState('');
  const [freshId, setFreshId] = useState('');
  const [version, setVersion] = useState(0);
  // Separate from the feed, so voting updates the board without reshuffling cards being read.
  const [boardVersion, setBoardVersion] = useState(0);
  const [notice, setNotice] = useState<ReactNode>(
    window.location.search.includes('auth=failed') ? 'Sign-in did not complete. Please try again.' : null,
  );
  const [composing, setComposing] = useState(false);
  const [reporting, setReporting] = useState<Excuse | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const feedRef = useRef<HTMLElement>(null);
  useScrollRefresh(mainRef, path);
  const user = me?.user ?? null;
  const saved = path === '/saved';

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

  useEffect(() => {
    const next = query.trim();
    if (next === search) return;
    const t = setTimeout(() => { setLoading(true); setPage(1); setSearch(next); }, 300);
    return () => clearTimeout(t);
  }, [query, search]);

  const ready = me !== null;
  const userId = user?.id;
  const feedKey = saved ? `saved:${userId ?? ''}` : `${view}:${category}:${search}`;
  const showsFeed = path !== '/admin' && path !== '/leaderboard';
  useEffect(() => {
    if (!ready || !showsFeed) return;
    if (saved && !userId) return;
    let live = true;
    const filters = saved ? 'sort=latest&saved=1'
      : `${VIEWS[view].query}${category && `&category=${category}`}${search && `&q=${encodeURIComponent(search)}`}`;
    api<{ items: Excuse[]; hasMore: boolean }>(`/excuses?${filters}&page=${page}`)
      .then(({ data }) => {
        if (!live) return;
        setItems((old) => (page === 1 || !old ? data.items : [...old, ...data.items.filter((n) => !old.some((o) => o.id === n.id))]));
        setHasMore(data.hasMore);
        setBatch(feedKey);
        setError('');
      })
      .catch((e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [ready, showsFeed, saved, userId, view, category, search, page, version, feedKey]);

  const navigate = (to: string) => {
    setMenuOpen(false);
    if (to === path) return window.scrollTo({ top: 0, behavior: allows(MOTION_OK) ? 'smooth' : 'auto' });
    setItems(null);
    setLoading(true);
    setPage(1);
    go(to);
  };
  // Browser back and forward change the page without going through navigate().
  const lastPath = useRef(path);
  useEffect(() => {
    if (lastPath.current !== path) { lastPath.current = path; setPage(1); }
  }, [path]);

  const reload = () => { setLoading(true); setPage(1); setVersion((v) => v + 1); };
  // Current cards stay on screen, dimmed, until the new ones arrive.
  const filter = (next: () => void) => { setLoading(true); setPage(1); next(); };
  const toFeed = () => feedRef.current?.scrollIntoView({ behavior: allows(MOTION_OK) ? 'smooth' : 'auto' });

  function created(excuse: Excuse) {
    setComposing(false);
    setFreshId(excuse.id);
    setBoardVersion((v) => v + 1);
    setQuery('');
    setSearch('');
    setCategory('');
    setView('latest');
    if (path !== '/') navigate('/');
    else setItems((l) => [excuse, ...(l ?? []).filter((e) => e.id !== excuse.id)]);
    reload();
    setTimeout(toFeed, 60);
  }

  const canSignIn = !me || me.authConfigured;
  const signIn = canSignIn
    ? <a className="btn-white" href="/api/auth/google"><LogIn size={18} aria-hidden />Sign in</a>
    : <button className="btn-white" onClick={() => setNotice('Google sign-in is not configured on this server yet.')}><LogIn size={18} aria-hidden />Sign in</button>;
  const needSignIn = (what: string) =>
    setNotice(<>Sign in with Google to {what}. {me?.authConfigured && <a className="text-lime font-bold underline" href="/api/auth/google">Sign in</a>}</>);

  const patch = (id: string, next: Partial<Excuse>) => setItems((l) => l?.map((e) => (e.id === id ? { ...e, ...next } : e)) ?? l);

  async function vote(t: Excuse) {
    if (!user) return needSignIn('vote');
    patch(t.id, { voted: !t.voted, votes: t.votes + (t.voted ? -1 : 1) });
    try {
      const { data } = await api<Excuse>(`/excuses/${t.id}/vote`, t.voted ? 'DELETE' : 'PUT');
      patch(t.id, { voted: data.voted, votes: data.votes });
      setBoardVersion((v) => v + 1);
    } catch (e) {
      patch(t.id, { voted: t.voted, votes: t.votes });
      setNotice(`Vote not saved: ${(e as Error).message}`);
    }
  }

  async function save(t: Excuse) {
    if (!user) return needSignIn('save excuses');
    patch(t.id, { saved: !t.saved });
    try {
      await api<Excuse>(`/excuses/${t.id}/save`, t.saved ? 'DELETE' : 'PUT');
      if (saved && t.saved) setItems((l) => l?.filter((e) => e.id !== t.id) ?? l);
    } catch (e) {
      patch(t.id, { saved: t.saved });
      setNotice(`Bookmark not saved: ${(e as Error).message}`);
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

  const compose = () => { setMenuOpen(false); if (user) setComposing(true); else needSignIn('post an excuse'); };
  const link = (to: string, label: string) => (
    <a href={to} onClick={(e: MouseEvent) => { e.preventDefault(); navigate(to); }} aria-current={path === to ? 'page' : undefined} className="nav-link">{label}</a>
  );

  const cards = (
    <>
      <div key={batch} className={`mt-6 grid gap-x-6 gap-y-8 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3 ${loading && items ? 'opacity-50' : ''}`}>
        {!items && !error && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} />)}
        {!error && items?.map((e, i) => (
          <div key={e.id} className={e.id === freshId ? 'enter-new' : 'enter'} style={{ animationDelay: e.id === freshId ? '0ms' : `${(i % 24) * 45}ms` }}>
            <ExcuseCard excuse={e} onVote={() => vote(e)} onSave={() => save(e)} onReport={() => (user ? setReporting(e) : needSignIn('report'))}
              onCopied={(ok) => setNotice(ok ? 'Excuse copied. Use it only for laughs.' : 'Your browser blocked copying.')} />
          </div>
        ))}
      </div>
      {error && <StateCard art="error" title="We got tangled up" text={error} action="Try again" onAction={reload} />}
      {!error && hasMore && <button className="btn-white mx-auto mt-10 flex" onClick={() => setPage(page + 1)}>Load more</button>}
    </>
  );
  const empty = !error && !loading && items?.length === 0;

  return (
    <>
      <a href="#main" className="btn-black sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">Skip to content</a>
      <header className="nav" onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false); }}>
        <div className="wrap relative flex items-center gap-2 py-3">
          <a href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }} className="font-display mr-auto flex min-h-11 items-center gap-2.5 text-xl leading-none font-extrabold tracking-tight min-[900px]:mr-6 sm:text-2xl">
            <Logo />Excuse Market
          </a>
          <nav id="menu" aria-label="Main" className="nav-menu" data-open={menuOpen ? '' : undefined}>
            {link('/', 'Explore')}
            {link('/leaderboard', 'Leaderboard')}
            {link('/saved', 'Saved')}
            {user?.role === 'ADMIN' && link('/admin', 'Admin')}
            <div className="nav-account flex items-center gap-2">
              {user ? (
                <>
                  <span className="avatar" role="img" aria-label={`Signed in as ${user.displayName}`}>{user.displayName.slice(0, 1).toUpperCase()}</span>
                  <button className="btn px-3" onClick={signOut}><LogOut size={18} aria-hidden />Sign out</button>
                </>
              ) : signIn}
            </div>
          </nav>
          <button className="btn-black px-4" onClick={compose}><Plus size={19} strokeWidth={3} className="text-lime" aria-hidden /><span>Post<span className="max-sm:sr-only"> Excuse</span></span></button>
          <button className="icon-btn menu-btn" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="menu" aria-label="Menu">{menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}</button>
        </div>
      </header>

      <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-4 z-40 mx-auto w-fit max-w-[calc(100%-2rem)]">
        {notice && (
          <div className="route bg-ink flex items-center gap-3 rounded-full border-[3px] border-white py-1 pr-1 pl-5 text-white">
            <span>{notice}</span>
            <button className="icon-btn shrink-0 hover:bg-white/20" onClick={() => setNotice(null)} aria-label="Dismiss"><X size={20} aria-hidden /></button>
          </div>
        )}
      </div>

      <main id="main" ref={mainRef} key={path} className="route min-h-[70vh]">
        {path === '/admin' ? (
          <div className="wrap">
            {!ready ? <p className="py-10">Checking access…</p>
              : user?.role === 'ADMIN' ? <Suspense fallback={<p className="py-10">Loading…</p>}><Admin role={user.role} /></Suspense>
                : <div className="py-24 text-center"><ShieldCheck className="mx-auto" size={48} aria-hidden /><h1 className="mt-3 text-3xl font-extrabold">Admins only</h1></div>}
          </div>
        ) : path === '/leaderboard' ? (
          <Leaderboard version={boardVersion} heading="h1" />
        ) : saved ? (
          <div className="wrap py-10">
            <h1 className="display">Saved excuses</h1>
            {ready && !user ? <StateCard art="saved" title="Your ticket is blank" text="Sign in to keep excuses for a rainy deadline." action="Sign in" onAction={() => (canSignIn ? window.location.assign('/api/auth/google') : setNotice('Google sign-in is not configured on this server yet.'))} />
              : empty ? <StateCard art="saved" title="Nothing saved yet" text="Tap the bookmark on any excuse to keep it here." action="Find some excuses" onAction={() => navigate('/')} />
                : cards}
          </div>
        ) : (
          <>
            <div className="wrap"><Hero query={query} onQuery={setQuery} onSubmit={toFeed} /></div>
            <section ref={feedRef} aria-labelledby="feed" aria-busy={loading} className="wrap scroll-mt-16 pt-6 pb-14">
              <div role="group" aria-label="Category" className="pills">
                <button className="pill" aria-pressed={!category} onClick={() => category && filter(() => setCategory(''))}><Ghost size={19} aria-hidden />All</button>
                {categoryKeys.map((k) => {
                  const Icon = LOOK[k].icon;
                  return <button key={k} className="pill" aria-pressed={category === k} onClick={() => category !== k && filter(() => setCategory(k))}>{k !== 'GENERAL' && <Icon size={19} aria-hidden />}{CATEGORIES[k]}</button>;
                })}
              </div>
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                <h2 id="feed" className="flex min-w-0 items-center gap-2 text-4xl font-extrabold break-words sm:text-5xl">
                  {search ? <span className="min-w-0">Results for “{search}”</span> : <>{VIEWS[view].title}<Flame className="shrink-0" size={40} fill="#ff8a3d" aria-hidden /></>}
                </h2>
                <label className="flex items-center gap-2 font-bold">
                  Show
                  <select className="border-ink min-h-11 cursor-pointer rounded-full border-[3px] bg-white px-4 font-bold" value={view} onChange={(e) => filter(() => setView(e.target.value as View))}>
                    {(Object.keys(VIEWS) as View[]).map((k) => <option key={k} value={k}>{VIEWS[k].label}</option>)}
                  </select>
                </label>
              </div>
              {!empty ? cards
                : search ? <StateCard art="search" title="No trace of that excuse" text="Try fewer words, or check another category." action="Clear search" onAction={() => setQuery('')} />
                  : <StateCard art="empty" title="Suspiciously honest in here" text="Nobody has posted an excuse that fits." action="Post the first one" onAction={compose} />}
            </section>
            <Leaderboard version={boardVersion} />
          </>
        )}
      </main>

      <footer className="border-ink mt-6 border-t-[3px]">
        <div className="wrap flex flex-wrap items-center justify-between gap-4 py-7">
          <strong>Bad excuses. Great creativity.</strong>
          <a className="pill" href="https://buymeacoffee.com/fuadsano" target="_blank" rel="noopener noreferrer">
            <Coffee size={19} aria-hidden />Buy me a coffee
          </a>
          <span>Entertainment only. Please do your homework.</span>
        </div>
      </footer>

      {composing && <SubmitDialog onClose={() => setComposing(false)} onCreated={created} />}
      {reporting && (
        <ReportDialog excuse={reporting} onClose={() => setReporting(null)}
          onDone={() => { setReporting(null); setNotice('Report sent. A moderator will take a look.'); }} />
      )}
    </>
  );
}
