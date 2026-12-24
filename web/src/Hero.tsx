import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Search, X } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { HeroArt } from './art';
import { MOTION_OK, POINTER_OK, useRestingLoops } from './motion';

export function Hero({ query, onQuery, onSubmit }: { query: string; onQuery: (q: string) => void; onSubmit: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useRestingLoops(ref);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      gsap.from('.word', { y: 60, rotation: 6, opacity: 0, duration: 0.5, stagger: 0.08, ease: 'back.out(1.6)' });
      gsap.from('.search', { y: 24, opacity: 0, duration: 0.45, delay: 0.25, ease: 'power3.out' });
      gsap.from('.hero-pic', { x: 90, opacity: 0, duration: 0.6, delay: 0.1, ease: 'back.out(1.2)' });
    });
    mm.add(POINTER_OK, () => {
      const layers = gsap.utils.toArray<HTMLElement>('[data-depth]').map((l) => ({
        d: Number(l.dataset.depth),
        x: gsap.quickTo(l, 'x', { duration: 0.5, ease: 'power3.out' }),
        y: gsap.quickTo(l, 'y', { duration: 0.5, ease: 'power3.out' }),
      }));
      const el = ref.current!;
      const move = (e: PointerEvent) => layers.forEach((l) => {
        l.x((0.5 - e.clientX / window.innerWidth) * l.d);
        l.y((0.5 - e.clientY / window.innerHeight) * l.d);
      });
      el.addEventListener('pointermove', move);
      return () => el.removeEventListener('pointermove', move);
    });
  }, { scope: ref });

  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(); };
  return (
    <section ref={ref} className="hero">
      <div className="hero-copy">
        <h1 className="hero-title">
          <span className="word">What’s</span> <span className="word">your</span> <br /><span className="word">excuse?</span>
        </h1>
        <form role="search" className="search" onSubmit={submit}>
          <Search aria-hidden />
          <input type="text" inputMode="search" enterKeyHint="search" aria-label="Search excuses" placeholder="Search excuses" maxLength={80} value={query} onChange={(e) => onQuery(e.target.value)} />
          {query && <button type="button" onClick={() => onQuery('')} aria-label="Clear search"><X aria-hidden /></button>}
        </form>
      </div>
      <div className="hero-pic"><HeroArt /></div>
    </section>
  );
}
