import { ArrowBigUp, Bookmark, Check, Copy, Flag, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { CATEGORIES, categoryKeys, excuseSchema, reportSchema, type CategoryKey } from '../../shared';
import { ApiError, api, type Excuse } from './api';
import { CategoryArt, StateArt, type StateName } from './art';
import { LOOK } from './categories';
import { Ticker, confetti } from './motion';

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
      {onRetry && <button className="btn-white" onClick={onRetry}><RefreshCw size={16} aria-hidden />Try again</button>}
    </div>
  );
}

export function StateCard({ art, title, text, action, onAction }: { art: StateName; title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="mx-auto max-w-md py-8 text-center" role={art === 'error' ? 'alert' : 'status'}>
      <StateArt name={art} className="mx-auto w-64" />
      <p className="font-display mt-4 text-2xl font-extrabold">{title}</p>
      {text && <p className="mt-1">{text}</p>}
      {action && <button className="btn-black mt-5" onClick={onAction}>{action}</button>}
    </div>
  );
}

export const Skeleton = () => (
  <div className="ticket-shadow" aria-hidden>
    <div className="ticket" style={{ '--bg': '#fff' } as CSSProperties}>
      <div className="bg-line m-5 h-5 w-28 animate-pulse rounded" /><div className="bg-line mx-5 h-40 animate-pulse rounded-xl" /><div className="bg-line m-5 h-16 animate-pulse rounded" /><div className="ticket-foot" />
    </div>
  </div>
);

export interface CardActions { onVote: () => void; onSave: () => void; onReport: () => void; onCopied: (ok: boolean) => void }

export function ExcuseCard({ excuse, onVote, onSave, onReport, onCopied }: { excuse: Excuse } & CardActions) {
  const { icon: Icon, color } = LOOK[excuse.category];
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${excuse.title}\n${excuse.description}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      onCopied(true);
    } catch {
      onCopied(false);
    }
  }
  const size = excuse.title.length > 44 ? 'text-2xl' : excuse.title.length > 24 ? 'text-3xl' : 'text-4xl';
  return (
    <article className="ticket-shadow lift h-full">
      <div className="ticket h-full" style={{ '--bg': color } as CSSProperties}>
        <div className="flex items-center justify-between pt-3 pr-3 pl-5">
          <p className="flex items-center gap-2 font-bold"><Icon size={20} aria-hidden />{CATEGORIES[excuse.category]}</p>
          <button className="icon-btn" onClick={onSave} aria-pressed={excuse.saved} aria-label={`${excuse.saved ? 'Unsave' : 'Save'} ${excuse.title}`}>
            <Bookmark size={24} strokeWidth={2.4} fill={excuse.saved ? 'currentColor' : 'none'} aria-hidden />
          </button>
        </div>
        <CategoryArt category={excuse.category} />
        <div className="flex flex-1 flex-col px-5 pb-4">
          <h3 className={`${size} leading-[1.02] font-extrabold break-words`}>{excuse.title}</h3>
          <p className="mt-2 leading-snug break-words whitespace-pre-line">{excuse.description}</p>
          <p className="mt-auto pt-3 text-sm">Anonymous · <time dateTime={excuse.createdAt}>{ago(excuse.createdAt)}</time></p>
        </div>
        <div className="ticket-foot justify-between px-5">
          <button className="vote" onClick={onVote} aria-pressed={excuse.voted}
            aria-label={`${excuse.voted ? 'Remove upvote from' : 'Upvote'} ${excuse.title}, ${excuse.votes} votes`}>
            <ArrowBigUp size={24} fill={excuse.voted ? 'currentColor' : 'none'} aria-hidden /><Ticker value={excuse.votes} />
          </button>
          <span className="flex">
            <button className="icon-btn" onClick={copy} aria-label={copied ? 'Copied' : `Copy ${excuse.title}`}>{copied ? <Check size={22} aria-hidden /> : <Copy size={21} aria-hidden />}</button>
            <button className="icon-btn" onClick={onReport} aria-label={`Report ${excuse.title}`}><Flag size={21} aria-hidden /></button>
          </span>
        </div>
      </div>
    </article>
  );
}

function Modal({ title, art, onClose, children }: { title: string; art?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="modal-title">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="modal-title" className="flex items-center gap-3 text-3xl leading-none font-extrabold sm:text-4xl">{art && <StateArt name="sly" className="-my-2 w-24 shrink-0" />}{title}</h2>
        <button type="button" className="icon-btn shrink-0" onClick={onClose} aria-label="Close"><X aria-hidden /></button>
      </div>
      {children}
    </dialog>
  );
}

const DRAFT = 'em-draft';
const CELEBRATED = 'em-celebrated';
interface Draft { title: string; description: string; category: CategoryKey | '' }
const emptyDraft: Draft = { title: '', description: '', category: '' };
function loadDraft(): Draft {
  try { return { ...emptyDraft, ...JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') }; } catch { return emptyDraft; }
}

export function SubmitDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (excuse: Excuse) => void }) {
  const [form, setForm] = useState<Draft>(loadDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Excuse | null>(null);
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
      const { data } = await api<Excuse>('/excuses', 'POST', parsed.data);
      setForm(emptyDraft);
      setDone(data);
      if (!localStorage.getItem(CELEBRATED)) {
        localStorage.setItem(CELEBRATED, '1');
        confetti();
      }
    } catch (e) {
      const err = e as ApiError;
      setErrors({ ...err.fields, form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const note = (k: string) => errors[k] && <span id={`${k}-err`} className="mt-1 block text-sm text-red-700">{errors[k]}</span>;
  const aria = (k: string) => ({ 'aria-invalid': Boolean(errors[k]), 'aria-describedby': errors[k] ? `${k}-err` : undefined });

  // The excuse is already published here; this only holds the stamp on screen briefly.
  const finish = useRef(onCreated);
  useEffect(() => { finish.current = onCreated; });
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => finish.current(done), 1900);
    return () => clearTimeout(t);
  }, [done]);

  if (done) {
    return (
      <Modal title="Posted" onClose={() => onCreated(done)}>
        <div className="celebrate text-center" role="status">
          <StateArt name="success" className="mx-auto w-72" />
          <p className="font-display mt-3 text-3xl leading-tight font-extrabold">Your excuse is officially out there!</p>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Spill your excuse." art onClose={onClose}>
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
        <fieldset aria-describedby={errors.category ? 'category-err' : undefined}>
          <legend className="text-sm font-semibold">Category</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categoryKeys.map((k) => {
              const Icon = LOOK[k].icon;
              return (
                <label key={k} className="pill justify-start px-3 text-sm">
                  <input type="radio" name="category" value={k} className="sr-only" checked={form.category === k} onChange={() => set('category', k)} />
                  <Icon size={16} aria-hidden className="shrink-0" /><span className="whitespace-normal">{CATEGORIES[k]}</span>
                </label>
              );
            })}
          </div>
          {note('category')}
        </fieldset>
        {errors.form && <ErrorNote message={errors.form} />}
        <button className="btn-black w-full" disabled={busy}>{busy ? 'Preparing your alibi...' : 'Post anonymously'}</button>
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
        <button className="btn-black w-full" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
      </form>
    </Modal>
  );
}
