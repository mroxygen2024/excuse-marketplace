import { ChevronUp, Flag, RefreshCw, Trophy, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CATEGORIES, categoryKeys, excuseSchema, reportSchema, type CategoryKey } from '../../shared';
import { ApiError, api, type Excuse } from './api';

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function ago(iso: string) {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  if (Math.abs(s) < 60) return 'just now';
  if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 border-red-300 p-4 text-red-800">
      <span>{message}</span>
      {onRetry && <button className="btn-quiet" onClick={onRetry}><RefreshCw size={16} aria-hidden />Try again</button>}
    </div>
  );
}

export const Skeleton = () => (
  <div className="card animate-pulse space-y-3 p-5" aria-hidden>
    <div className="bg-line h-4 w-24 rounded" />
    <div className="bg-line h-6 w-3/4 rounded" />
    <div className="bg-line h-16 rounded" />
    <div className="bg-line h-11 w-24 rounded-full" />
  </div>
);

export function ExcuseCard({ excuse, onVote, onReport }: { excuse: Excuse; onVote: () => void; onReport: () => void }) {
  return (
    <article className="card flex flex-col p-5">
      <span className="bg-brand-soft text-brand-dark self-start rounded-md px-2 py-1 text-xs font-bold tracking-wide uppercase">
        {CATEGORIES[excuse.category]}
      </span>
      <h3 className="mt-3 text-xl leading-snug font-bold break-words">{excuse.title}</h3>
      <p className="text-muted mt-2 flex-1 leading-relaxed break-words whitespace-pre-line">{excuse.description}</p>
      <p className="text-muted mt-4 text-xs">Anonymous · <time dateTime={excuse.createdAt}>{ago(excuse.createdAt)}</time></p>
      <div className="border-line mt-3 flex items-center justify-between border-t border-dashed pt-3">
        <button
          onClick={onVote}
          aria-pressed={excuse.voted}
          aria-label={`${excuse.voted ? 'Remove upvote from' : 'Upvote'} ${excuse.title}, ${excuse.votes} votes`}
          className={`btn border tabular-nums ${excuse.voted ? 'border-brand bg-brand text-white' : 'border-line hover:border-brand bg-white'}`}
        >
          <ChevronUp size={18} aria-hidden />{excuse.votes}
        </button>
        <button onClick={onReport} className="btn text-muted hover:text-ink px-3" aria-label={`Report ${excuse.title}`}>
          <Flag size={15} aria-hidden />Report
        </button>
      </div>
    </article>
  );
}

const medals = ['bg-amber-300', 'bg-slate-300', 'bg-orange-300'];

export function Leaderboard({ version }: { version: number }) {
  const [items, setItems] = useState<Excuse[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    api<Excuse[]>('/leaderboard')
      .then((r) => { if (live) { setItems(r.data); setError(''); } })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [version, retry]);

  return (
    <section aria-labelledby="board" id="leaderboard" className="card p-5">
      <h2 id="board" className="flex items-center gap-2 text-2xl font-extrabold"><Trophy className="text-pop" aria-hidden />Top excuses</h2>
      {error && <div className="mt-3"><ErrorNote message={error} onRetry={() => setRetry((n) => n + 1)} /></div>}
      {!items && !error && <p className="text-muted mt-3" role="status">Loading the leaderboard…</p>}
      {items?.length === 0 && <p className="text-muted mt-3">No champions yet.</p>}
      <ol className="mt-3">
        {items?.map((e, i) => (
          <li key={e.id} className={`flex items-center gap-3 py-2.5 ${i ? 'border-line border-t' : ''}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${medals[i] ?? 'bg-paper'}`}>{i + 1}</span>
            <span className={`flex-1 break-words ${i < 3 ? 'font-semibold' : ''}`}>{e.title}</span>
            <span className="text-muted text-sm tabular-nums">{e.votes}<span className="sr-only"> votes</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="modal-title">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="modal-title" className="text-2xl font-extrabold">{title}</h2>
        <button type="button" className="btn hover:bg-paper size-11 px-0" onClick={onClose} aria-label="Close"><X aria-hidden /></button>
      </div>
      {children}
    </dialog>
  );
}

const DRAFT = 'em-draft';
interface Draft { title: string; description: string; category: CategoryKey | '' }
const emptyDraft: Draft = { title: '', description: '', category: '' };
function loadDraft(): Draft {
  try { return { ...emptyDraft, ...JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') }; } catch { return emptyDraft; }
}

export function SubmitDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<Draft>(loadDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { sessionStorage.setItem(DRAFT, JSON.stringify(form)); }, [form]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const parsed = excuseSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await api('/excuses', 'POST', parsed.data);
      setForm(emptyDraft);
      sessionStorage.removeItem(DRAFT);
      onCreated();
    } catch (e) {
      const err = e as ApiError;
      setErrors({ ...err.fields, form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const note = (k: string) => errors[k] && <span id={`${k}-err`} className="mt-1 block text-sm text-red-700">{errors[k]}</span>;
  const aria = (k: string) => ({ 'aria-invalid': Boolean(errors[k]), 'aria-describedby': errors[k] ? `${k}-err` : undefined });

  return (
    <Modal title="Drop an excuse" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <label className="block text-sm font-semibold">
          Title <span className="text-muted font-normal">{form.title.length}/80</span>
          <input className="field" maxLength={80} value={form.title} onChange={(e) => set('title', e.target.value)} {...aria('title')} />
          {note('title')}
        </label>
        <label className="block text-sm font-semibold">
          Description <span className="text-muted font-normal">{form.description.length}/300</span>
          <textarea className="field" rows={4} maxLength={300} value={form.description} onChange={(e) => set('description', e.target.value)} {...aria('description')} />
          {note('description')}
        </label>
        <label className="block text-sm font-semibold">
          Category
          <select className="field" value={form.category} onChange={(e) => set('category', e.target.value as CategoryKey)} {...aria('category')}>
            <option value="" disabled>Choose one</option>
            {categoryKeys.map((k) => <option key={k} value={k}>{CATEGORIES[k]}</option>)}
          </select>
          {note('category')}
        </label>
        {errors.form && <ErrorNote message={errors.form} />}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Posting…' : 'Post anonymously'}</button>
      </form>
    </Modal>
  );
}

export function ReportDialog({ excuse, onClose, onDone }: { excuse: Excuse; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const parsed = reportSchema.safeParse({ reason });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setBusy(true);
    try {
      await api(`/excuses/${excuse.id}/report`, 'POST', parsed.data);
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Report excuse" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted break-words">“{excuse.title}”</p>
        <label className="block text-sm font-semibold">
          Reason
          <textarea className="field" rows={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {error && <ErrorNote message={error} />}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
      </form>
    </Modal>
  );
}
