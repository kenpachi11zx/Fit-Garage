import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from 'motion/react';
import { formatCurrency } from '../../lib/api.ts';

export const FG_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2px] z-50 origin-left bg-[#E50914] pointer-events-none"
    />
  );
}

interface RevealBlockProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  delay?: number;
  y?: number;
}

export function RevealBlock({
  children,
  delay = 0,
  y = 18,
  className = '',
  ...rest
}: RevealBlockProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0.01, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.48, delay, ease: FG_EASE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface StaggerGridProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  stagger?: number;
}

export function StaggerGrid({
  children,
  stagger = 0.06,
  className = '',
  ...rest
}: StaggerGridProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.06 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
  ...rest
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0.01, y: 18 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.42, ease: FG_EASE },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface SpotlightCardProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  featured?: boolean;
}

export function SpotlightCard({
  children,
  featured = false,
  className = '',
  onMouseMove,
  ...rest
}: SpotlightCardProps) {
  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
    onMouseMove?.(e);
  }

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18, ease: FG_EASE }}
      className={`fg-spotlight-card ${
        featured ? 'fg-surface-featured' : 'fg-surface-card'
      } ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface RippleButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
}

export function RippleButton({
  children,
  className = '',
  onPointerDown,
  ...rest
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const prefersReduced = useReducedMotion();

  function handlePointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (!prefersReduced) {
      const rect = e.currentTarget.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const id = Date.now() + Math.random();
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 550);
    }
    onPointerDown?.(e);
  }

  return (
    <motion.button
      whileHover={prefersReduced ? undefined : { scale: 1.015, y: -1 }}
      whileTap={prefersReduced ? undefined : { scale: 0.975 }}
      transition={{ duration: 0.16, ease: FG_EASE }}
      onPointerDown={handlePointerDown}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
          className="fg-ripple-circle"
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 w-full">
        {children}
      </span>
    </motion.button>
  );
}

export function WordReveal({
  text,
  className = '',
  delay = 0.08,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  const lines = text.split('\n');

  if (prefersReduced) {
    return (
      <span className={className}>
        {lines.map((line, lineIdx) => (
          <span key={lineIdx} className="block">
            {line}
          </span>
        ))}
      </span>
    );
  }

  let wordCounter = 0;

  return (
    <span className={className}>
      {lines.map((line, lineIdx) => {
        const words = line.split(' ').filter(Boolean);
        return (
          <span key={`line-${lineIdx}`} className="block">
            {words.map((word, idx) => {
              const currentIdx = wordCounter++;
              return (
                <span
                  key={`${word}-${lineIdx}-${idx}`}
                  className="inline-block overflow-hidden align-bottom mr-[0.24em] last:mr-0"
                >
                  <motion.span
                    initial={{ y: '105%', opacity: 0.01 }}
                    animate={{ y: '0%', opacity: 1 }}
                    transition={{
                      duration: 0.55,
                      delay: delay + currentIdx * 0.045,
                      ease: FG_EASE,
                    }}
                    className="inline-block text-[#F5F5F5]"
                  >
                    {word}
                  </motion.span>
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
}

export function ImageMaskReveal({
  src,
  alt,
  className = '',
  imgClassName = '',
  children,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const parallaxY = useTransform(scrollYProgress, [0, 1], [-18, 18]);

  return (
    <motion.div
      ref={ref}
      initial={
        prefersReduced
          ? undefined
          : { clipPath: 'inset(7% 0% 7% 0%)', opacity: 0.85 }
      }
      whileInView={
        prefersReduced
          ? undefined
          : { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }
      }
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.72, ease: FG_EASE }}
      className={`relative overflow-hidden ${className}`}
    >
      <motion.img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        style={prefersReduced ? undefined : { y: parallaxY, scale: 1.07 }}
        className={`w-full h-full object-cover will-change-transform ${imgClassName}`}
      />
      {children}
    </motion.div>
  );
}

export function ScrollIndicator({ targetId }: { targetId: string }) {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [0, 140], [1, 0]);

  function handleScrollDown() {
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  }

  return (
    <motion.button
      type="button"
      onClick={handleScrollDown}
      style={prefersReduced ? undefined : { opacity }}
      aria-label="Scroll down to explore Fit Garage"
      className="hidden sm:inline-flex items-center gap-3 text-xs tracking-wide text-[#A1A1AA] hover:text-[#F5F5F5] transition-colors cursor-pointer group"
    >
      <span className="relative w-[1px] h-9 bg-[#292929] overflow-hidden block">
        <span className="fg-scroll-bead absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-transparent via-[#E50914] to-[#E50914]" />
      </span>
      <span className="font-medium">Scroll to explore</span>
    </motion.button>
  );
}

export function AnimatedNumber({
  value,
  duration = 900,
}: {
  value: number;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView || prefersReduced || value <= 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    function step(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(Math.round(eased * value));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    }

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [inView, value, duration, prefersReduced]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
    </span>
  );
}

export function AnimatedCurrency({
  value,
  currency,
  duration = 950,
}: {
  value: number;
  currency: string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView || prefersReduced || value <= 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    function step(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(Math.round(eased * value));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    }

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [inView, value, duration, prefersReduced]);

  return (
    <span ref={ref} className="tabular-nums">
      {formatCurrency(display, currency)}
    </span>
  );
}

/* ============================================================================
   CINEMATIC IMAGE ZOOM (Scroll-scrubbed Ken Burns + clip-path + hover zoom)
   ============================================================================ */

interface CinematicZoomImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  zoomDirection?: 'in' | 'out';
  zoomRange?: [number, number];
  parallax?: number;
  revealMask?: boolean;
  priority?: boolean;
  children?: React.ReactNode;
}

export function CinematicZoomImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  zoomDirection = 'in',
  zoomRange,
  parallax = 16,
  revealMask = true,
  priority = false,
  children,
}: CinematicZoomImageProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const [startScale, endScale] =
    zoomRange ?? (zoomDirection === 'in' ? [1.06, 1.22] : [1.22, 1.06]);
  const scale = useTransform(scrollYProgress, [0, 1], [startScale, endScale]);
  const y = useTransform(scrollYProgress, [0, 1], [-parallax, parallax]);

  return (
    <motion.div
      ref={ref}
      initial={
        prefersReduced || !revealMask
          ? false
          : { clipPath: 'inset(6% 0% 6% 0%)', opacity: 0.85 }
      }
      whileInView={
        prefersReduced || !revealMask
          ? undefined
          : { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }
      }
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.72, ease: FG_EASE }}
      className={`relative overflow-hidden ${className}`}
    >
      <motion.img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        referrerPolicy="no-referrer"
        style={prefersReduced ? undefined : { scale, y }}
        className={`w-full h-full object-cover will-change-transform transition-[filter] duration-500 ${imgClassName}`}
      />
      {children}
    </motion.div>
  );
}

/* ============================================================================
   STICKY STACKING PANELS (Scroll-driven layered depth stack)
   IMPORTANT: Never wrap StickyStackSection in overflow-hidden or CSS transform.
   ============================================================================ */

interface StickyStackSectionProps {
  children: (scrollYProgress: ReturnType<typeof useScroll>['scrollYProgress']) => React.ReactNode;
  className?: string;
}

export function StickyStackSection({
  children,
  className = '',
}: StickyStackSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {children(scrollYProgress)}
    </div>
  );
}

interface StickyStackCardProps {
  index: number;
  total: number;
  progress: ReturnType<typeof useScroll>['scrollYProgress'];
  topBase?: number;
  topStep?: number;
  className?: string;
  children: React.ReactNode;
}

export function StickyStackCard({
  index,
  total,
  progress,
  topBase = 84,
  topStep = 14,
  className = '',
  children,
}: StickyStackCardProps) {
  const prefersReduced = useReducedMotion();
  const safeTotal = Math.max(total, 1);
  const rangeStart = Math.min(index / safeTotal, 0.92);
  const targetScale = 1 - Math.max(0, total - 1 - index) * 0.03;
  const targetDim = index === total - 1 ? 0 : Math.min(0.28, (total - 1 - index) * 0.09);

  const scale = useTransform(progress, [rangeStart, 1], [1, targetScale]);
  const dimOpacity = useTransform(progress, [rangeStart, 1], [0, targetDim]);

  return (
    <div
      style={
        prefersReduced
          ? undefined
          : {
              top: `${topBase + index * topStep}px`,
              zIndex: index + 1,
            }
      }
      className={`${prefersReduced ? '' : 'sticky'} mb-8 sm:mb-10 last:mb-0`}
    >
      <motion.div
        style={
          prefersReduced
            ? undefined
            : {
                scale,
                transformOrigin: '50% 0%',
              }
        }
        className={`relative will-change-transform ${className}`}
      >
        {children}
        {!prefersReduced && index < total - 1 && (
          <motion.div
            aria-hidden="true"
            style={{ opacity: dimOpacity }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[#090909]"
          />
        )}
      </motion.div>
    </div>
  );
}

/* ============================================================================
   STACKING CARD DECK (Interactive + Layered Card Stack Shuffle)
   ============================================================================ */

export interface StackingCardDeckProps<T> {
  items: T[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  getKey: (item: T, index: number) => string | number;
  renderCard: (item: T, index: number, isFront: boolean) => React.ReactNode;
  className?: string;
  deckHeightClass?: string;
}

export function StackingCardDeck<T>({
  items,
  activeIndex,
  onChangeIndex,
  getKey,
  renderCard,
  className = '',
  deckHeightClass = 'min-h-[380px] sm:min-h-[420px]',
}: StackingCardDeckProps<T>) {
  const prefersReduced = useReducedMotion();
  const count = items.length;

  if (count === 0) return null;

  const normalizedActive = ((activeIndex % count) + count) % count;

  // Render up to 4 visible layers from back to front so DOM z-order is natural
  const maxVisible = Math.min(count, 4);
  const visibleLayers = Array.from({ length: maxVisible }, (_, offset) => {
    const idx = (normalizedActive + offset) % count;
    return { item: items[idx], idx, offset };
  }).reverse();

  return (
    <div className={`relative select-none ${deckHeightClass} ${className}`}>
      {visibleLayers.map(({ item, idx, offset }) => {
        const isFront = offset === 0;
        const translateY = offset * 14;
        const scale = 1 - offset * 0.042;
        const rotate = offset === 0 ? 0 : offset % 2 === 1 ? 1.15 : -1.15;
        const opacity = isFront ? 1 : Math.max(0.45, 1 - offset * 0.2);

        return (
          <motion.div
            key={getKey(item, idx)}
            layout={!prefersReduced}
            initial={
              prefersReduced
                ? false
                : {
                    scale: 0.92,
                    y: 28,
                    opacity: 0.01,
                  }
            }
            animate={
              prefersReduced
                ? { opacity: isFront ? 1 : 0, zIndex: maxVisible - offset }
                : {
                    y: translateY,
                    scale,
                    rotate,
                    opacity,
                    zIndex: maxVisible - offset,
                  }
            }
            transition={{
              type: 'spring',
              stiffness: 310,
              damping: 28,
              mass: 0.85,
            }}
            onClick={() => {
              if (!isFront) {
                onChangeIndex(idx);
              }
            }}
            style={{
              transformOrigin: '50% 0%',
              pointerEvents: isFront ? 'auto' : 'none',
            }}
            className={`absolute inset-x-0 top-0 ${isFront ? 'shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]' : ''}`}
          >
            {renderCard(item, idx, isFront)}
          </motion.div>
        );
      })}
    </div>
  );
}

/* ============================================================================
   SCROLL TILT CARD (3D scroll-driven rotate, tilt, and move-forward card)
   ============================================================================ */

interface ScrollTiltCardProps {
  children: React.ReactNode;
  index?: number;
  className?: string;
  intensity?: 'normal' | 'subtle';
}

export function ScrollTiltCard({
  children,
  index = 0,
  className = '',
  intensity = 'normal',
}: ScrollTiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 170,
    damping: 26,
    mass: 0.45,
  });

  const mult = intensity === 'subtle' ? 0.55 : 1;
  // Asymmetric fan angles across columns so adjacent cards counter-rotate into alignment
  const lane = index % 4;
  const yawStart = (lane === 0 ? -10 : lane === 1 ? -4.5 : lane === 2 ? 4.5 : 10) * mult;
  const yawEnd = -yawStart * 0.4;
  const rollStart = (lane === 0 ? -2.8 : lane === 1 ? -1.2 : lane === 2 ? 1.2 : 2.8) * mult;
  const rollEnd = -rollStart * 0.45;

  const rotateX = useTransform(
    smoothProgress,
    [0, 0.42, 0.62, 1],
    [13 * mult, 0, -2 * mult, -9 * mult]
  );
  const rotateY = useTransform(
    smoothProgress,
    [0, 0.44, 0.62, 1],
    [yawStart, 0, 0, yawEnd]
  );
  const rotateZ = useTransform(
    smoothProgress,
    [0, 0.44, 0.62, 1],
    [rollStart, 0, 0, rollEnd]
  );
  const scale = useTransform(
    smoothProgress,
    [0, 0.44, 0.64, 1],
    [0.88, 1.03, 1.0, 0.94]
  );
  const z = useTransform(
    smoothProgress,
    [0, 0.44, 0.64, 1],
    [-44 * mult, 22 * mult, 10 * mult, -22 * mult]
  );
  const y = useTransform(
    smoothProgress,
    [0, 0.44, 1],
    [28 * mult, 0, -14 * mult]
  );
  const opacity = useTransform(smoothProgress, [0, 0.2, 0.85, 1], [0.78, 1, 1, 0.9]);

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      style={{
        rotateX,
        rotateY,
        rotateZ,
        scale,
        z,
        y,
        opacity,
        transformStyle: 'preserve-3d',
      }}
      className={`will-change-transform ${className}`}
    >
      {children}
    </motion.div>
  );
}
