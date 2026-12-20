'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SemanticBloom } from '@designcodeio/threeui/components/SemanticBloom';

const NORMAL_HOLD_MS = 3100;
const REDUCED_HOLD_MS = 1800;
const HARD_TIMEOUT_MS = 4000;
const EXIT_MS = 420;
const REDUCED_EXIT_MS = 200;

type Phase = 'hidden' | 'intro' | 'exit';

/**
 * Local TV-off exit: the whole overlay collapses into a thin bright scanline,
 * then winks out. Kept here (rather than in globals.css) so it works even if
 * the shared stylesheet has not picked up the global variant yet.
 */
const TV_OFF_STYLES = `
@keyframes jl-tv-off-frame {
  0%   { transform: scaleY(1); opacity: 1; background-color: #06080a; box-shadow: none; }
  30%  { transform: scaleY(0.58); opacity: 1; background-color: #06080a; box-shadow: none; }
  56%  { transform: scaleY(0.02); opacity: 1; background-color: #ffffff; box-shadow: 0 0 28px 10px rgba(255,255,255,0.55); }
  70%  { transform: scaleY(0.012); opacity: 1; background-color: #ffffff; box-shadow: 0 0 48px 18px rgba(255,255,255,0.75); }
  100% { transform: scaleY(0); opacity: 0; background-color: #ffffff; box-shadow: none; }
}
@keyframes jl-tv-off-content {
  0%   { transform: scaleY(1); opacity: 1; }
  42%  { transform: scaleY(0.55); opacity: 0.9; }
  56%  { transform: scaleY(0.01); opacity: 0; }
  100% { transform: scaleY(0); opacity: 0; }
}
@keyframes jl-tv-off-reduced {
  from { opacity: 1; }
  to   { opacity: 0; }
}
.jl-intro.jl-tv-off {
  transform-origin: 50% 50%;
  animation: jl-tv-off-frame 420ms cubic-bezier(0.7, 0, 0.84, 0.2) forwards;
}
.jl-intro .jl-tv-off-inner.jl-tv-off {
  transform-origin: 50% 50%;
  animation: jl-tv-off-content 420ms cubic-bezier(0.7, 0, 0.84, 0.2) forwards;
}
.jl-intro.jl-tv-off.jl-tv-off--reduced,
.jl-intro .jl-tv-off-inner.jl-tv-off.jl-tv-off--reduced {
  animation: jl-tv-off-reduced 200ms linear forwards;
}
`;

/**
 * Cinematic opening — plays on every full page load, with a Skip button.
 * Rendered as a sibling in the root layout so it sits above the whole app.
 */
export function IntroSplash() {
  const [phase, setPhase] = useState<Phase>('hidden');
  const [reduced, setReduced] = useState(false);
  const phaseRef = useRef<Phase>('hidden');

  const changePhase = useCallback((next: Phase) => {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const finish = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    changePhase('exit');
  }, [changePhase]);

  // Always play on a fresh page load. The trader asked for the cinematic
  // opening to be visible every time the site is opened; the Skip button
  // remains available for repeat visits.
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    changePhase('intro');
  }, [changePhase]);

  // Natural end + unconditional hard timeout, so interaction is never blocked.
  useEffect(() => {
    if (phase !== 'intro') return;
    const natural = window.setTimeout(finish, reduced ? REDUCED_HOLD_MS : NORMAL_HOLD_MS);
    const hard = window.setTimeout(finish, HARD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(natural);
      window.clearTimeout(hard);
    };
  }, [phase, reduced, finish]);

  // Remove the overlay from the DOM after its TV-off animation.
  useEffect(() => {
    if (phase !== 'exit') return;
    const timer = window.setTimeout(() => changePhase('hidden'), reduced ? REDUCED_EXIT_MS : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduced, changePhase]);

  if (phase === 'hidden') return null;

  const exiting = phase === 'exit';
  const tvOffClass = exiting ? `jl-tv-off${reduced ? ' jl-tv-off--reduced' : ''}` : '';

  return (
    <div
      className={`jl-intro fixed inset-0 z-[200] overflow-hidden bg-[#06080A] text-white ${tvOffClass} ${exiting ? 'pointer-events-none' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="LE JURNAL TRADING"
    >
      <style>{TV_OFF_STYLES}</style>

      {/* SemanticBloom carries the entire cinematic scene. */}
      <div className="absolute inset-0" aria-hidden>
        <SemanticBloom
          mode="dark"
          text="LE JURNAL TRADING"
          size={1.00}
          opacity={1.00}
        />
      </div>

      {/* Text and progress sit above the shader. */}
      <div className={`jl-intro-content relative z-10 flex h-full flex-col items-center justify-center px-6 text-center jl-tv-off-inner ${tvOffClass}`}>
        <p className="jl-intro-tagline mt-4 max-w-xl text-sm text-[#9FB2C0] sm:text-base">
          Trade Smart. Track Everything. Improve Consistently.
        </p>

        <div className="jl-intro-progress-track mt-10" aria-hidden>
          <div className="jl-intro-progress-fill" />
        </div>
      </div>

      <button
        type="button"
        onClick={finish}
        className="focus-ring absolute right-6 z-30 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium tracking-wide text-white/75 backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
        style={{ bottom: 'calc(11vh + 16px)' }}
      >
        Lewati
      </button>
    </div>
  );
}
