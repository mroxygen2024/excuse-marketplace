import { ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CATEGORIES } from '../../shared';
import { api, type Excuse } from './api';
import { CategoryArt, Trophy } from './art';
import { StateCard } from './components';
import { Reveal, Ticker } from './motion';

export function Leaderboard({ version, heading: H = 'h2' }: { version: number; heading?: 'h1' | 'h2' }) {
  const [items, setItems] = useState<Excuse[] | null>(null);
  const [climbed, setClimbed] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const ranks = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    let live = true;
    api<Excuse[]>('/leaderboard')
      .then(({ data }) => {
        if (!live) return;
        const before = ranks.current;
        // Celebrate only genuine moves between two real responses.
        setClimbed(new Set(before ? data.filter((e, i) => i < (before.get(e.id) ?? 10)).map((e) => e.id) : []));
        ranks.current = new Map(data.map((e, i) => [e.id, i]));
        setItems(data);
        setError('');
      })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [version, retry]);

  const up = (e: Excuse) => climbed.has(e.id) && <span className="climbed"><ChevronUp size={14} aria-hidden />Up</span>;
  return (
    <section aria-labelledby="board" className="shame">
      <div className="wrap py-14 sm:py-20">
        <Reveal>
          <div className="flex flex-wrap-reverse items-center justify-between gap-x-10">
            <H id="board" className="display">The Hall<br />of Shame</H><Trophy />
          </div>
        </Reveal>
        {error && <StateCard art="error" title="The scoreboard tripped over a cable" text={error} action="Try again" onAction={() => setRetry((n) => n + 1)} />}
        {!items && !error && <p className="mt-6" role="status">Loading the leaderboard…</p>}
        {items?.length === 0 && <StateCard art="empty" title="No champions yet" text="The bar is on the floor. Step over it." />}
        {items && items.length > 0 && (
          <>
            <Reveal className="mt-10">
              <ol className="podium">
                {items.slice(0, 3).map((e, i) => (
                  <li key={e.id} className={`ticket-shadow place-${i + 1}`}>
                    <div className="ticket" style={{ '--bg': ['#ffd23f', '#d9c2ff', '#d6f8d7'][i], '--cut': '4.6rem' } as CSSProperties}>
                      <p className="flex items-center justify-between px-5 pt-3 font-bold"><span className="rank"><span className="sr-only">Rank </span>{i + 1}</span>{CATEGORIES[e.category]}</p>
                      <CategoryArt category={e.category} />
                      <h3 className="px-5 pb-4 text-2xl leading-[1.05] font-extrabold break-words">{e.title}</h3>
                      <p className="ticket-foot justify-between px-6 text-lg font-extrabold tabular-nums"><span><Ticker value={e.votes} /> votes</span>{up(e)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Reveal>
            <ol start={4} className="mt-8 grid gap-3">
              {items.slice(3).map((e, i) => (
                <li key={e.id} className="row-ticket">
                  <span className="font-display w-14 text-center text-3xl font-extrabold">{i + 4}</span>
                  <span className="min-w-0 flex-1"><strong className="font-display text-lg leading-tight break-words">{e.title}</strong> {up(e)}<span className="text-muted block text-sm">{CATEGORIES[e.category]}</span></span>
                  <span className="font-display px-4 text-xl font-extrabold tabular-nums"><Ticker value={e.votes} /><span className="sr-only"> votes</span></span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
