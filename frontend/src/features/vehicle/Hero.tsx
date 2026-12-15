import { Suspense, useState } from 'react';
import { Scene, SceneBoundary } from './Scene';
import { imageUrl } from '../../data/imageUrl';
import { ArrowRight, Play, Pause, Rotate3d } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { Category } from '../../types/catalog';
export function Hero({ onSelect }: { onSelect: (c: Category) => void }) {
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(!reduced);
  const fallback = (
    <div className="hero-photo">
      <img
        src={imageUrl('/images/hero.webp')}
        alt="Dark graphite SUV in an automotive studio"
      />
    </div>
  );
  return (
    <section id="home" className="hero">
      <div className="shell hero-layout">
        <motion.div
          className="hero-copy"
          initial={reduced ? false : { opacity: 0, x: -25 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduced ? 0 : 0.65 }}
        >
          <div className="eyebrow">
            <span /> Precision meets performance
          </div>
          <h1>
            Find the right part.
            <br /> <em>Own the road.</em>
          </h1>
          <p>
            Discover spare parts, explore your vehicle and get intelligent
            support — all in one place.
          </p>
          <div className="hero-actions">
            <a className="button primary" href="#catalog">
              Shop parts <ArrowRight size={19} />
            </a>
            <button
              className="button secondary"
              onClick={() => setPlaying((v) => !v)}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
              {playing ? 'Pause rotation' : 'Rotate car'}
            </button>
          </div>
          <div className="hero-note">
            <span />{' '}
            <a href="/models/credits.txt" target="_blank" rel="noreferrer">
              Ferrari 458 Italia · 3D model credits
            </a>
          </div>
        </motion.div>
        <motion.div
          className="hero-visual"
          initial={reduced ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.8 }}
        >
          <SceneBoundary fallback={fallback}>
            <Suspense
              fallback={
                <div className="scene-fallback">Loading vehicle explorer…</div>
              }
            >
              <Scene
                onSelect={onSelect}
                playing={playing}
                stop={() => setPlaying(false)}
              />
            </Suspense>
          </SceneBoundary>
          <div className="scene-label">
            <Rotate3d size={15} />
            Drag to rotate · Select a part to shop
          </div>
        </motion.div>
      </div>
    </section>
  );
}
