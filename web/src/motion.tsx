import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export const MOTION_OK = '(prefers-reduced-motion: no-preference)';
export const POINTER_OK = `${MOTION_OK} and (hover: hover) and (pointer: fine)`;
export const allows = (query: string) => window.matchMedia(query).matches;

/** Section entrance. Markup is visible by default; GSAP hides it only once it is running. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION_OK, () => {
      gsap.from(ref.current!.firstElementChild, {
        y: 40, opacity: 0, duration: 0.5, ease: 'power3.out',
        scrollTrigger: { trigger: ref.current, start: 'top 90%', once: true },
      });
    });
  }, { scope: ref });
  return <div ref={ref} className={className}><div>{children}</div></div>;
}

/** Trigger positions go stale when loaded data changes the page height. */
export function useScrollRefresh(ref: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    let timer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    if (ref.current) ro.observe(ref.current);
    return () => { window.clearTimeout(timer); ro.disconnect(); };
  }, [ref, key]);
}

const REST_AFTER = 5000;

/** Runs the CSS loops inside an element for five seconds, then rests. Hovering wakes them; leaving the screen stops them. */
export function useRestingLoops(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    const rest = () => { window.clearTimeout(timer); el.setAttribute('data-paused', ''); };
    const wake = () => { window.clearTimeout(timer); el.removeAttribute('data-paused'); timer = window.setTimeout(rest, REST_AFTER); };
    const io = new IntersectionObserver(([e]) => (e!.isIntersecting ? wake() : rest()));
    io.observe(el);
    el.addEventListener('pointerenter', wake);
    return () => { window.clearTimeout(timer); io.disconnect(); el.removeEventListener('pointerenter', wake); };
  }, [ref]);
}

/** A number that rolls when it changes. */
export function Ticker({ value }: { value: number }) {
  return <span className="ticker"><span key={value}>{value}</span></span>;
}

export function confetti() {
  if (!allows(MOTION_OK)) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  const colors = ['#bd96f5', '#c6fa43', '#fff0a0', '#d6f8d7', '#f8c8e4'];
  const bits = Array.from({ length: 40 }, (_, i) => {
    const b = document.createElement('i');
    b.style.background = colors[i % colors.length]!;
    layer.append(b);
    return b;
  });
  // A modal dialog is in the top layer, so the pieces must be inside it to be seen.
  (document.querySelector('dialog[open]') ?? document.body).append(layer);
  gsap.to(bits, {
    x: () => gsap.utils.random(-0.45, 0.45) * window.innerWidth, y: () => gsap.utils.random(-320, -80),
    rotation: () => gsap.utils.random(-360, 360), duration: 0.6, ease: 'power3.out',
  });
  gsap.to(bits, { y: '+=700', opacity: 0, delay: 0.55, duration: 1.1, ease: 'power1.in', onComplete: () => layer.remove() });
}
