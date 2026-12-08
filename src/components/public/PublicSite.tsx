import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  X,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Check,
  MapPin,
  Phone,
  Mail,
  Clock,
  Dumbbell,
  ExternalLink,
  Volume2,
  VolumeX,
  Play,
  Film,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import type {
  AuthUser,
  CommunityVideo,
  FacilityItem,
  PublicHomeData,
} from '../../types.ts';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import {
  AnimatedNumber,
  CinematicZoomImage,
  FG_EASE,
  RevealBlock,
  RippleButton,
  ScrollIndicator,
  ScrollProgressBar,
  ScrollTiltCard,
  SpotlightCard,
  StackingCardDeck,
  StaggerGrid,
  StaggerItem,
  StickyStackCard,
  StickyStackSection,
  WordReveal,
} from '../ui/MotionPrimitives.tsx';

export type PublicPage = 'home' | 'about' | 'plans' | 'trainers' | 'contact';

interface PublicSiteProps {
  page: PublicPage;
  data: PublicHomeData | null;
  loading: boolean;
  authUser: AuthUser | null;
  onNavigate: (target: PublicPage | 'login' | 'register' | 'dashboard') => void;
  onSelectPlanForJoin: (planId: number) => void;
}

const HERO_IMG = '/src/assets/images/fg_hero_legpress_1796738595131.jpg';
const FACILITY_IMG = '/src/assets/images/fg_dumbbell_mirror_1796738597023.jpg';
const POWER_RACK_IMG = '/src/assets/images/fg_power_rack_1796738617694.jpg';
const BENCH_ZONE_IMG = '/src/assets/images/fg_bench_zone_1796738618309.jpg';
const SQUAT_MACHINES_IMG = '/src/assets/images/fg_squat_machines_1796738616906.jpg';
const CABLE_FLOOR_IMG = '/src/assets/images/fg_cable_floor_1796738594984.jpg';
const PULLDOWN_STACK_IMG = '/src/assets/images/fg_pulldown_stack_1796738643304.jpg';
const TBAR_ROW_IMG = '/src/assets/images/fg_tbar_row_1796738620470.jpg';
const CARDIO_ZONE_IMG = '/src/assets/images/fg_cardio_zone_1796738596453.jpg';

const TRAINING_ZONES = [
  {
    code: '01',
    title: 'Free Weight & Power Area',
    subtitle: 'Barbells, Olympic Racks & Heavy Iron',
    detail:
      'Dedicated power racks, competition-style flat and incline benches, and calibrated Olympic plates built for compound strength progression.',
    metric: 'Squat · Bench · Deadlift',
    image: POWER_RACK_IMG,
    alt: 'Fit Garage power rack, barbell, and olympic weight plates',
  },
  {
    code: '02',
    title: 'Cable & Hypertrophy Area',
    subtitle: 'Precision Tension & Controlled Pulldowns',
    detail:
      'Dual-pulley cable columns, heavy lat pulldown stacks, and seated row rigs tuned for clean hypertrophy work across every muscle group.',
    metric: 'Smooth Stack Resistance',
    image: CABLE_FLOOR_IMG,
    alt: 'Fit Garage dual cable tower and strength training area',
  },
  {
    code: '03',
    title: 'Lower Body & Leg Press Area',
    subtitle: 'Leg Press, Hack Squat & Compound Drive',
    detail:
      '45-degree leg press sleds, squat platforms, and plate-loaded lower-body stations anchored in a dedicated shock-absorbent area.',
    metric: 'Heavy Lower-Body Progression',
    image: SQUAT_MACHINES_IMG,
    alt: 'Fit Garage plate-loaded squat and leg press machines',
  },
  {
    code: '04',
    title: 'Cardio Area',
    subtitle: 'Treadmills, Spin Bikes & Mirror Wall',
    detail:
      'Dedicated cardio conditioning stations paired with our progressive dumbbell line and LED studio mirror for warm-ups and finishers.',
    metric: 'Cardio · Endurance · Recovery',
    image: CARDIO_ZONE_IMG,
    alt: 'Fit Garage cardio area equipment and conditioning stations',
  },
];

const ABOUT_DECK_CARDS = [
  {
    code: '01',
    tag: 'Chhaygaon Strength Area',
    title: 'Built Around Heavy Iron, Not Gimmicks',
    summary:
      'Every station inside Fit Garage serves compound progression—from Olympic barbells and power racks to heavy plate-loaded lower-body rigs.',
    statLabel: 'Area Focus',
    statValue: '9 Dedicated Training Areas',
    image: POWER_RACK_IMG,
    alt: 'Power rack and barbell station inside Fit Garage',
  },
  {
    code: '02',
    tag: 'Organized Environment',
    title: 'Arranged Racks & Clean Form Mirrors',
    summary:
      'Color-corrected lighting, full-length LED mirrors, and clearly racked dumbbells keep every session focused and clutter-free.',
    statLabel: 'Operating Hours',
    statValue: 'Morning & Evening Shifts',
    image: FACILITY_IMG,
    alt: 'LED illuminated mirror and organized dumbbell rack at Fit Garage',
  },
  {
    code: '03',
    tag: 'Upper & Back Mechanics',
    title: 'Plate-Loaded Row & Pulldown Area',
    summary:
      'T-bar rows, lat pulldown stacks, and chest-supported stations allow safe progressive overload for beginners and experienced lifters alike.',
    statLabel: 'Coaching Support',
    statValue: 'In-Person Form Guidance',
    image: TBAR_ROW_IMG,
    alt: 'T-bar row and heavy iron plate station inside Fit Garage',
  },
  {
    code: '04',
    tag: 'Transparent Membership',
    title: 'Simple Pricing & Instant Digital Receipts',
    summary:
      'Start with a single ₹1,500 registration plus ₹500 month one, then renew cleanly via UPI QR with immediate member portal verification.',
    statLabel: 'Monthly Renewal',
    statValue: '₹500 / Month',
    image: BENCH_ZONE_IMG,
    alt: 'Bench press stations inside Fit Garage Chhaygaon',
  },
];

const PLAN_JOURNEY_CARDS = [
  {
    code: '01',
    step: 'Day One',
    title: 'One-Time Registration + Month One',
    priceNote: '₹2,000 Total First Visit',
    detail:
      'Your ₹1,500 lifetime registration sets up your Fit Garage member code, area onboarding, and first 30 days of open iron access (₹500).',
    image: BENCH_ZONE_IMG,
    alt: 'Fit Garage bench press and free weight area',
  },
  {
    code: '02',
    step: 'Ongoing Access',
    title: 'Monthly Gym Area Renewal',
    priceNote: '₹500 / 30 Days',
    detail:
      'Keep full access to free weights, power racks, leg press sleds, cable stations, and the cardio area at Chhaygaon’s straightforward monthly rate.',
    image: SQUAT_MACHINES_IMG,
    alt: 'Fit Garage lower body machine area',
  },
  {
    code: '03',
    step: '1-on-1 Coaching',
    title: 'Personal Training — Niranjan Barman',
    priceNote: '₹3,000 / Month',
    detail:
      'Structured strength programming, live technique cues, and progressive weekly check-ins built around consistency and form.',
    image: PULLDOWN_STACK_IMG,
    alt: 'Lat pulldown stack and strength area at Fit Garage',
  },
  {
    code: '04',
    step: 'Intensive Track',
    title: 'Athletic Transformation PT — Mridul Singha',
    priceNote: '₹5,000 / Month',
    detail:
      'High-accountability body recomposition, hypertrophy split design, and conditioning guidance tailored to aggressive strength milestones.',
    image: TBAR_ROW_IMG,
    alt: 'T-bar row heavy plate area inside Fit Garage',
  },
];

const COACHING_PROTOCOL = [
  {
    code: '01',
    phase: 'Week 01',
    title: 'Movement Screen & Baseline Strength',
    detail:
      'Every personal training track opens with posture, mobility, and barbell mechanics checks so load matches your current joint readiness.',
    image: POWER_RACK_IMG,
    alt: 'Squat and barbell movement assessment area',
  },
  {
    code: '02',
    phase: 'Weeks 02–04',
    title: 'Progressive Overload Split',
    detail:
      'Coaches program primary compound lifts alongside targeted cable and dumbbell accessories—tracking working weights week after week.',
    image: BENCH_ZONE_IMG,
    alt: 'Bench press and hypertrophy area inside Fit Garage',
  },
  {
    code: '03',
    phase: 'Every Session',
    title: 'Live Form & Tempo Corrections',
    detail:
      'No guesswork or ego lifting. Coaches spot heavy working sets, dial in bar path, and manage rest intervals in real time.',
    image: TBAR_ROW_IMG,
    alt: 'Back and row training equipment at Fit Garage',
  },
  {
    code: '04',
    phase: 'Monthly Review',
    title: 'Conditioning & Body Recomposition',
    detail:
      'Combine strength sessions with calibrated cardio area intervals and clear nutrition habits reviewed right inside your member dashboard.',
    image: CARDIO_ZONE_IMG,
    alt: 'Cardio area and conditioning stations inside Fit Garage',
  },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function getSafeExternalUrl(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  if (val.startsWith('https://') || val.startsWith('http://')) {
    return val;
  }
  return fallback;
}

function TestimonialMediaCard({
  beforeUrl,
  afterUrl,
  authorName,
  onInteract,
}: {
  beforeUrl?: string;
  afterUrl?: string;
  authorName: string;
  onInteract?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setSplit(50);
  }, [beforeUrl, afterUrl]);

  const hasBoth = Boolean(beforeUrl && afterUrl);
  const singleUrl = afterUrl || beforeUrl || '';
  const singleLabel = afterUrl ? 'Current Progress' : 'Progress Check';

  function updateFromClientX(clientX: number) {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.min(95, Math.max(5, Math.round(pct))));
  }

  if (!hasBoth && !singleUrl) return null;

  if (!hasBoth) {
    return (
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#101314] border border-[#2A3134]">
        <img
          src={singleUrl}
          alt={`${authorName} — ${singleLabel}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/80 via-transparent to-transparent pointer-events-none" />
        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-[#101314]/85 border border-[#2A3134] text-[11px] font-semibold text-[#C7F36B] backdrop-blur-sm">
          {singleLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        onInteract?.();
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (dragging) {
          setDragging(false);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => setDragging(false)}
      className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#101314] border border-[#2A3134] select-none touch-none cursor-ew-resize"
    >
      {/* After (full base layer) */}
      <img
        src={afterUrl}
        alt={`${authorName} after transformation`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Before (clipped left layer) */}
      <img
        src={beforeUrl}
        alt={`${authorName} before transformation`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/75 via-transparent to-transparent pointer-events-none" />

      {/* Divider line + handle */}
      <div
        aria-hidden="true"
        style={{ left: `${split}%` }}
        className="absolute inset-y-0 -translate-x-1/2 w-[2px] bg-[#C7F36B]/90 pointer-events-none"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#F2F2EC] text-[#101314] shadow-[0_6px_20px_rgba(0,0,0,0.65)] border border-[#101314]/20 flex items-center justify-center">
          <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" />
          <ChevronRight className="w-3.5 h-3.5 -ml-0.5" />
        </div>
      </div>

      {/* Labels */}
      <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-[#101314]/85 border border-[#2A3134] text-[11px] font-semibold text-[#F2F2EC] pointer-events-none">
        Before
      </span>
      <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-[#101314]/85 border border-[#2A3134] text-[11px] font-semibold text-[#C7F36B] pointer-events-none">
        After
      </span>

      {/* Keyboard-accessible range control */}
      <input
        type="range"
        min={5}
        max={95}
        value={split}
        aria-label={`Compare ${authorName} before and after photos`}
        onChange={(e) => {
          onInteract?.();
          setSplit(Number(e.target.value));
        }}
        className="sr-only"
      />
    </div>
  );
}

export function PublicSite({
  page,
  data,
  loading,
  authUser,
  onNavigate,
  onSelectPlanForJoin,
}: PublicSiteProps) {
  const { showSuccess, showError } = useToast();
  const prefersReduced = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeReelVideo, setActiveReelVideo] = useState<CommunityVideo | null>(null);
  const [unmutedVideoId, setUnmutedVideoId] = useState<number | null>(null);
  const reelStripRef = useRef<HTMLDivElement | null>(null);
  const [hoveredPlanId, setHoveredPlanId] = useState<number | null>(null);
  const [aboutDeckIdx, setAboutDeckIdx] = useState(0);
  const [plansDeckIdx, setPlansDeckIdx] = useState(0);
  const [trainersDeckIdx, setTrainersDeckIdx] = useState(0);

  const videos = data?.videos ?? [];

  function scrollReels(dir: number) {
    reelStripRef.current?.scrollBy({
      left: dir * 308,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }

  // Hero scroll parallax & cinematic zoom
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallaxY = useTransform(heroScrollProgress, [0, 1], ['0%', '18%']);
  const heroZoomScale = useTransform(heroScrollProgress, [0, 1], [1.05, 1.2]);

  // Interactive testimonial carousel state
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const [testimonialDir, setTestimonialDir] = useState(1);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const testimonials = data?.testimonials ?? [];

  useEffect(() => {
    if (page !== 'home' || prefersReduced || carouselPaused || testimonials.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setTestimonialDir(1);
      setTestimonialIdx((prev) => (prev + 1) % testimonials.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [page, prefersReduced, carouselPaused, testimonials.length]);

  const safeTestimonialIdx =
    testimonials.length > 0 ? ((testimonialIdx % testimonials.length) + testimonials.length) % testimonials.length : 0;
  const activeTestimonial = testimonials[safeTestimonialIdx] ?? null;

  function stepTestimonial(dir: number) {
    if (testimonials.length <= 1) return;
    setTestimonialDir(dir);
    setTestimonialIdx((prev) => (prev + dir + testimonials.length) % testimonials.length);
  }

  function jumpTestimonial(idx: number) {
    if (idx === safeTestimonialIdx) return;
    setTestimonialDir(idx > safeTestimonialIdx ? 1 : -1);
    setTestimonialIdx(idx);
  }

  // Contact form state
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: 'Membership Enquiry',
    message: '',
  });
  const [submittingContact, setSubmittingContact] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);

  const settings = data?.settings ?? {};
  const currency = settings.currency_symbol || '₹';
  const gymName = settings.gym_name || 'Fit Garage';
  const addressText =
    settings.address || '29WM+8V4, Ukiam Rd, Ratanpur, Chhaygaon, Assam 781124';
  const mapsUrl = getSafeExternalUrl(
    settings.maps_url,
    'https://maps.app.goo.gl/nRrFPdoMvHNzBbcX7'
  );
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    addressText
  )}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  const facilities = useMemo<FacilityItem[]>(() => {
    try {
      const parsed = JSON.parse(settings.facilities_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settings.facilities_json]);

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingContact(true);
    try {
      await apiRequest('/api/public/enquiries', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactSuccess(true);
      setContactForm({
        name: '',
        email: '',
        phone: '',
        subject: 'Membership Enquiry',
        message: '',
      });
      showSuccess('Enquiry sent. Our team will respond within one business day.');
    } catch (err: any) {
      showError(err.message || 'Unable to send enquiry.');
    } finally {
      setSubmittingContact(false);
    }
  }

  function handleNav(target: PublicPage | 'login' | 'register' | 'dashboard') {
    setMobileMenuOpen(false);
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const navItems: Array<{ id: PublicPage; label: string }> = [
    { id: 'about', label: 'About' },
    { id: 'plans', label: 'Plans' },
    { id: 'trainers', label: 'Trainers' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <div className="min-h-screen bg-[#101314] text-[#F2F2EC] flex flex-col relative overflow-x-clip">
      <ScrollProgressBar />

      {/* Subtle fixed graphite & lime ambient glow */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="fg-ambient-orb-primary absolute -top-48 -left-36 w-[520px] h-[520px] rounded-full blur-3xl" />
        <div className="fg-ambient-orb-ember absolute top-[45%] -right-48 w-[480px] h-[480px] rounded-full blur-3xl" />
      </div>

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#101314]/90 backdrop-blur-md border-b border-[#2A3134]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-2xl font-bold uppercase tracking-wider text-[#F2F2EC] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          >
            {gymName}
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9DA5A8]">
            {navItems.map((item) => {
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors cursor-pointer ${
                    isActive ? 'text-[#F2F2EC]' : 'hover:text-[#F2F2EC]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="public-nav-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#C7F36B] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <RippleButton
              type="button"
              onClick={() => handleNav(authUser ? 'dashboard' : 'login')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#F2F2EC] bg-[#191E20] border border-[#2E363A] hover:border-[#C7F36B]/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authUser ? 'Open Dashboard' : 'Member Login'}
            </RippleButton>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-[#9DA5A8] hover:text-[#F2F2EC] rounded-lg hover:bg-[#191E20] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: FG_EASE }}
              className="md:hidden border-t border-[#2A3134] bg-[#191E20] px-6 py-4 space-y-2"
            >
              <button
                type="button"
                onClick={() => handleNav('home')}
                className="block w-full text-left py-2.5 text-sm font-medium text-[#F2F2EC] hover:text-[#C7F36B]"
              >
                Home
              </button>
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className="block w-full text-left py-2.5 text-sm font-medium text-[#F2F2EC] hover:text-[#C7F36B]"
                >
                  {item.label}
                </button>
              ))}
              <div className="pt-2 border-t border-[#2A3134] flex gap-3">
                <RippleButton
                  type="button"
                  onClick={() => handleNav('register')}
                  className="flex-1 fg-crimson-gradient-hover px-4 py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                >
                  JOIN NOW →
                </RippleButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Public Content */}
      <main className="flex-1 relative z-10">
        {loading && !data && page !== 'home' ? (
          <div className="max-w-[1280px] mx-auto px-6 py-24 space-y-6">
            <div className="h-10 w-64 rounded-lg bg-[#191E20] animate-pulse" />
            <div className="h-64 w-full rounded-xl bg-[#191E20] animate-pulse" />
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page}
              initial={{ opacity: 0.01 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: FG_EASE }}
            >
              {/* HOME PAGE */}
              {page === 'home' && (
                <>
                  {/* Hero Section */}
                  <section
                    ref={heroRef}
                    className="relative min-h-[600px] lg:min-h-[680px] flex items-center overflow-hidden border-b border-[#2A3134]"
                  >
                    <motion.img
                      initial={
                        prefersReduced
                          ? undefined
                          : { scale: 1.12, opacity: 0.82 }
                      }
                      animate={{ scale: 1.05, opacity: 1 }}
                      transition={{ duration: 1.05, ease: FG_EASE }}
                      style={
                        prefersReduced
                          ? undefined
                          : { y: heroParallaxY, scale: heroZoomScale }
                      }
                      src={HERO_IMG}
                      alt="Heavy leg press training inside Fit Garage Chhaygaon"
                      fetchPriority="high"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover object-center brightness-[0.60] saturate-[0.35] contrast-[1.12] will-change-transform"
                    />
                    {/* Graphite directional scrims + subtle Electric Lime ambient glow */}
                    <div className="absolute inset-0 bg-gradient-to-r from-[#101314] via-[#101314]/82 to-[#101314]/45" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#101314] via-transparent to-[#101314]/50" />
                    <div
                      aria-hidden="true"
                      className="fg-ambient-orb-primary absolute -bottom-24 left-8 w-[440px] h-[440px] rounded-full blur-3xl pointer-events-none"
                    />
                    <div aria-hidden="true" className="fg-mesh-grid absolute inset-0 pointer-events-none" />

                    <div className="relative z-10 max-w-[1280px] w-full mx-auto px-6 py-20 lg:py-28">
                      <div className="max-w-2xl">
                        <motion.p
                          initial={prefersReduced ? false : { opacity: 0.01, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: 0.04, ease: FG_EASE }}
                          className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C7F36B] mb-3"
                        >
                          STRENGTH • FITNESS • PROGRESS
                        </motion.p>

                        <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold uppercase tracking-tight leading-[0.95] text-[#F2F2EC] text-balance">
                          <WordReveal
                            text={
                              settings.hero_headline ||
                              'Built for Heavy Iron and Measurable Progress.'
                            }
                            delay={0.08}
                          />
                        </h1>

                        <motion.p
                          initial={prefersReduced ? false : { opacity: 0.01, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.4, delay: 0.18, ease: FG_EASE }}
                          className="mt-5 text-base sm:text-lg text-[#C4CBC9] leading-relaxed max-w-xl"
                        >
                          {settings.hero_subtitle ||
                            'Precision strength training, dedicated personal coaching, and disciplined conditioning in Chhaygaon.'}
                        </motion.p>

                        <motion.div
                          initial={prefersReduced ? false : { opacity: 0.01, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.45, delay: 0.32, ease: FG_EASE }}
                          className="mt-8 flex flex-wrap items-center gap-4"
                        >
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('register')}
                            className="fg-crimson-gradient-hover inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>JOIN NOW</span>
                            <ArrowRight className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('plans')}
                            className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#F2F2EC] bg-[#191E20]/90 border border-[#2E363A] rounded-lg hover:border-[#4B5559] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
                          >
                            Explore Plans
                          </RippleButton>
                        </motion.div>

                        <motion.div
                          initial={prefersReduced ? false : { opacity: 0.01 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.5, delay: 0.4, ease: FG_EASE }}
                          className="mt-10 pt-6 border-t border-[#2A3134] flex flex-wrap items-center justify-between gap-x-8 gap-y-4 text-sm text-[#C4CBC9] tabular-nums"
                        >
                          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                            <div>
                              <span className="font-mono text-lg font-bold text-[#C7F36B]">
                                {currency}
                                <AnimatedNumber value={Number(settings.registration_fee || 1500)} />
                              </span>
                              <span className="text-[#9DA5A8] ml-2">One-Time Registration</span>
                            </div>
                            <span aria-hidden="true" className="text-[#3A4347]">
                              /
                            </span>
                            <div>
                              <span className="font-mono text-lg font-bold text-[#C7F36B]">
                                {currency}
                                <AnimatedNumber value={Number(settings.monthly_fee || 500)} />
                              </span>
                              <span className="text-[#9DA5A8] ml-2">Monthly Access</span>
                            </div>
                            <span aria-hidden="true" className="text-[#3A4347]">
                              /
                            </span>
                            <div>
                              <span className="font-mono text-lg font-bold text-[#C7F36B]">
                                <AnimatedNumber value={data?.stats.trainersCount ?? 2} />
                              </span>
                              <span className="text-[#9DA5A8] ml-2">Personal Trainers</span>
                            </div>
                          </div>

                          <ScrollIndicator targetId="training-reels" />
                        </motion.div>
                      </div>
                    </div>
                  </section>

                  {/* Announcement Strip */}
                  {settings.announcement_text && (
                    <div className="bg-[#191E20] border-b border-[#2A3134]">
                      <div className="max-w-[1280px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-sm">
                        <p className="text-[#D6DCD9]">{settings.announcement_text}</p>
                        <button
                          type="button"
                          onClick={() => handleNav('contact')}
                          className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#C7F36B] hover:text-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Reserve Trial Assessment
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Autoplay Portrait Video Reels (Owner Uploads) — 2nd Section on Homepage */}
                  <section
                    id="training-reels"
                    className="max-w-[1280px] mx-auto px-6 py-20 border-b border-[#2A3134]"
                  >
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                          Training Reels
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                          Inside the Training Area
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {authUser?.role === 'Admin' && (
                          <button
                            type="button"
                            onClick={() => handleNav('dashboard')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#C7F36B] bg-[#191E20] border border-[#2A3134] rounded-lg hover:border-[#C7F36B]/50 cursor-pointer transition-colors"
                          >
                            <Film className="w-3.5 h-3.5" />
                            Manage Videos
                          </button>
                        )}
                        <RippleButton
                          type="button"
                          aria-label="Scroll reels left"
                          onClick={() => scrollReels(-1)}
                          className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </RippleButton>
                        <RippleButton
                          type="button"
                          aria-label="Scroll reels right"
                          onClick={() => scrollReels(1)}
                          className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </RippleButton>
                      </div>
                    </RevealBlock>

                    {videos.length > 0 ? (
                      <div
                        ref={reelStripRef}
                        className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      >
                        {videos.map((v) => {
                          const isUnmuted = unmutedVideoId === v.id;
                          return (
                            <div
                              key={v.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => setActiveReelVideo(v)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveReelVideo(v);
                                }
                              }}
                              className="group relative w-[240px] sm:w-[270px] lg:w-[285px] shrink-0 snap-start aspect-[9/16] rounded-xl overflow-hidden border border-[#2A3134] hover:border-[#C7F36B]/50 bg-[#191E20] cursor-pointer transition-colors"
                            >
                              <video
                                src={v.video_url}
                                poster={v.poster_url || undefined}
                                autoPlay={!prefersReduced}
                                muted={!isUnmuted}
                                loop
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                              />

                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101314] via-[#101314]/30 to-transparent" />

                              <button
                                type="button"
                                aria-label={isUnmuted ? `Mute ${v.title}` : `Unmute ${v.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUnmutedVideoId((prev) => (prev === v.id ? null : v.id));
                                }}
                                className={`absolute top-3 right-3 z-10 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                                  isUnmuted
                                    ? 'bg-[#C7F36B] text-[#101314] border-[#C7F36B]'
                                    : 'bg-[#101314]/70 text-[#F2F2EC] border-[#2A3134] hover:border-[#C7F36B]/60'
                                }`}
                              >
                                {isUnmuted ? (
                                  <Volume2 className="w-3.5 h-3.5" />
                                ) : (
                                  <VolumeX className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <div className="absolute inset-x-0 bottom-0 p-4 backdrop-blur-[2px] bg-gradient-to-t from-[#101314]/95 via-[#101314]/75 to-transparent">
                                <div className="text-sm sm:text-base font-semibold text-[#F2F2EC] leading-snug line-clamp-2">
                                  {v.title}
                                </div>
                                {v.subtitle && (
                                  <div className="text-xs text-[#C4CBC9] mt-0.5 line-clamp-1">
                                    {v.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                        <div
                          ref={reelStripRef}
                          className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                        >
                          {[
                            {
                              title: 'Heavy Leg Press & Lower Body',
                              subtitle: 'Daily strength sessions in the main area',
                              image: HERO_IMG,
                            },
                            {
                              title: 'Olympic Racks & Free Weights',
                              subtitle: 'Squat, bench & deadlift progression',
                              image: POWER_RACK_IMG,
                            },
                            {
                              title: 'Dual Cable & Hypertrophy Work',
                              subtitle: 'Precision stacks built for control',
                              image: CABLE_FLOOR_IMG,
                            },
                            {
                              title: 'Flat & Incline Bench Stations',
                              subtitle: 'Coached form in every session',
                              image: BENCH_ZONE_IMG,
                            },
                          ].map((preview) => (
                            <div
                              key={preview.title}
                              className="group relative w-[240px] sm:w-[270px] lg:w-[285px] shrink-0 snap-start aspect-[9/16] rounded-xl overflow-hidden border border-[#2A3134] bg-[#191E20]"
                            >
                              <img
                                src={preview.image}
                                alt={preview.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover brightness-[0.82] transition-transform duration-500 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#101314] via-[#101314]/30 to-transparent" />
                              <div className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center bg-[#101314]/75 border border-[#2A3134] text-[#9DA5A8]">
                                <Play className="w-3.5 h-3.5" />
                              </div>
                              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#101314]/95 via-[#101314]/75 to-transparent">
                                <div className="text-sm sm:text-base font-semibold text-[#F2F2EC] leading-snug line-clamp-2">
                                  {preview.title}
                                </div>
                                <div className="text-xs text-[#C4CBC9] mt-0.5 line-clamp-1">
                                  {preview.subtitle}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                    )}
                  </section>

                  {/* Training Areas — Sticky Stacking Panels */}
                  <section className="max-w-[1280px] mx-auto px-6 py-20 border-b border-[#2A3134]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-12">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                          Training Areas
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                          Four Dedicated Training Areas
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('about')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#C4CBC9] hover:text-[#C7F36B] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Explore Facility Story
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </RevealBlock>

                    <StickyStackSection>
                      {(progress) =>
                        TRAINING_ZONES.map((zone, idx) => (
                          <StickyStackCard
                            key={zone.code}
                            index={idx}
                            total={TRAINING_ZONES.length}
                            progress={progress}
                            topBase={84}
                            topStep={14}
                            className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#2A3134]">
                                    <span className="font-mono text-xs font-semibold text-[#C7F36B] tabular-nums">
                                      AREA {zone.code} / 0{TRAINING_ZONES.length}
                                    </span>
                                    <span className="text-xs font-medium text-[#9DA5A8]">
                                      {zone.metric}
                                    </span>
                                  </div>
                                  <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight mt-5">
                                    {zone.title}
                                  </h3>
                                  <p className="text-sm font-medium text-[#C7F36B] mt-1">
                                    {zone.subtitle}
                                  </p>
                                  <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed mt-4 max-w-lg">
                                    {zone.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between gap-4">
                                  <button
                                    type="button"
                                    onClick={() => handleNav('about')}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#F2F2EC] hover:text-[#C7F36B] transition-colors cursor-pointer"
                                  >
                                    <span>Explore Facility</span>
                                    <ArrowRight className="w-3.5 h-3.5 text-[#C7F36B]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="text-xs font-semibold text-[#9DA5A8] hover:text-[#F2F2EC] transition-colors cursor-pointer"
                                  >
                                    Join Now →
                                  </button>
                                </div>
                              </div>
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[300px] lg:min-h-[340px] border-t lg:border-t-0 lg:border-l border-[#2A3134]">
                                <CinematicZoomImage
                                  src={zone.image}
                                  alt={zone.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[300px] lg:min-h-[340px] bg-[#14181A]"
                                  imgClassName="brightness-[0.82] contrast-[1.08]"
                                >
                                  <div className="absolute inset-0 bg-gradient-to-r from-[#191E20]/50 via-transparent to-transparent pointer-events-none" />
                                </CinematicZoomImage>
                              </div>
                            </div>
                          </StickyStackCard>
                        ))
                      }
                    </StickyStackSection>
                  </section>

                  {/* Membership Plans Preview */}
                  <section className="max-w-[1280px] mx-auto px-6 py-20 border-b border-[#2A3134]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-10">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                          Membership Tiers
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                          Registration{' '}
                          {formatCurrency(Number(settings.registration_fee || 1500), currency)} ·
                          Monthly {formatCurrency(Number(settings.monthly_fee || 500), currency)} ·
                          Dedicated PT
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('plans')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#C4CBC9] hover:text-[#C7F36B] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Explore Plans
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </RevealBlock>

                    <StaggerGrid
                      onMouseLeave={() => setHoveredPlanId(null)}
                      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
                    >
                      {(data?.plans ?? []).map((plan, idx) => {
                        const isFeatured = idx === 0;
                        const isActiveAccent =
                          hoveredPlanId !== null ? hoveredPlanId === plan.id : isFeatured;
                        return (
                          <StaggerItem key={plan.id} className="flex">
                            <SpotlightCard
                              featured={isFeatured}
                              onMouseEnter={() => setHoveredPlanId(plan.id)}
                              className={`w-full p-6 rounded-xl border flex flex-col justify-between transition-colors ${
                                isActiveAccent
                                  ? 'border-[#C7F36B]/55'
                                  : 'border-[#2A3134] hover:border-[#424B4F]'
                              }`}
                            >
                              {isActiveAccent && (
                                <motion.div
                                  layoutId="home-plan-accent"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  aria-hidden="true"
                                  className="absolute inset-x-0 top-0 h-[2px] bg-[#C7F36B]"
                                />
                              )}
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h3 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                                    {plan.name}
                                  </h3>
                                  <span className="font-mono text-xs text-[#9DA5A8] tabular-nums shrink-0">
                                    {plan.duration_days} Days
                                  </span>
                                </div>
                                <p className="text-sm text-[#9DA5A8] mt-1">{plan.tagline}</p>

                                <div className="mt-6 pb-6 border-b border-[#2A3134]">
                                  <span
                                    className={`font-mono text-4xl font-bold tabular-nums ${
                                      isFeatured ? 'text-[#C7F36B]' : 'text-[#F2F2EC]'
                                    }`}
                                  >
                                    {formatCurrency(plan.price, currency)}
                                  </span>
                                </div>

                                <ul className="mt-6 space-y-3">
                                  {plan.features.map((feat) => (
                                    <li
                                      key={feat}
                                      className="flex items-start gap-2.5 text-sm text-[#D6DCD9]"
                                    >
                                      <Check className="w-4 h-4 text-[#C7F36B] shrink-0 mt-0.5" />
                                      <span>{feat}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <RippleButton
                                type="button"
                                onClick={() => onSelectPlanForJoin(plan.id)}
                                className={`mt-8 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isFeatured
                                    ? 'fg-crimson-gradient-hover font-bold uppercase tracking-wide'
                                    : 'bg-[#101314] text-[#F2F2EC] border border-[#2E363A] hover:border-[#C7F36B]/60'
                                }`}
                              >
                                {isFeatured ? 'JOIN NOW →' : 'Select Plan'}
                              </RippleButton>
                            </SpotlightCard>
                          </StaggerItem>
                        );
                      })}
                    </StaggerGrid>
                  </section>

                  {/* Featured Trainers */}
                  <section className="max-w-[1280px] mx-auto px-6 py-20 border-b border-[#2A3134]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-10">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                          Coaching Roster
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                          Personal Trainers at Fit Garage
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('trainers')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#C4CBC9] hover:text-[#C7F36B] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        View Trainer Profiles
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </RevealBlock>

                    <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {(data?.trainers ?? []).map((tr) => (
                        <StaggerItem key={tr.id}>
                          <SpotlightCard className="border border-[#2A3134] hover:border-[#424B4F] rounded-xl overflow-hidden flex flex-col sm:flex-row h-full transition-colors">
                            <div className="sm:w-52 aspect-square sm:aspect-auto bg-[#14181A] relative overflow-hidden shrink-0 border-b sm:border-b-0 sm:border-r border-[#2A3134]">
                              {tr.photo_url ? (
                                <img
                                  src={tr.photo_url}
                                  alt={tr.full_name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full min-h-[200px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1E2426] via-[#191E20] to-[#101314] text-[#F2F2EC] p-6 relative overflow-hidden">
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(199,243,107,0.10),transparent_65%)]"
                                  />
                                  <span className="relative font-display text-5xl font-bold tracking-tight text-[#F2F2EC]">
                                    {getInitials(tr.full_name)}
                                  </span>
                                  <span className="relative mt-2 inline-flex items-center gap-1.5 text-xs text-[#9DA5A8]">
                                    <Dumbbell className="w-3.5 h-3.5 text-[#C7F36B]" />
                                    Personal Trainer
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="p-6 flex-1 flex flex-col justify-between">
                              <div>
                                <h3 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                                  {tr.full_name}
                                </h3>
                                <p className="text-sm text-[#C7F36B] font-medium mt-0.5">
                                  {tr.specialization}
                                </p>
                                <p className="text-xs text-[#9DA5A8] mt-2">
                                  {tr.experience_years} yrs experience · {tr.qualifications}
                                </p>
                                <p className="text-sm text-[#D6DCD9] mt-3 leading-relaxed">
                                  {tr.bio}
                                </p>
                              </div>
                              <p className="text-xs text-[#9DA5A8] mt-4 pt-3 border-t border-[#2A3134]">
                                {tr.availability_schedule}
                              </p>
                            </div>
                          </SpotlightCard>
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </section>

                  {/* Testimonials */}
                  <section className="max-w-[1280px] mx-auto px-6 py-20 border-b border-[#2A3134]">
                    {/* Testimonials Carousel */}
                    <div
                      onMouseEnter={() => setCarouselPaused(true)}
                      onMouseLeave={() => setCarouselPaused(false)}
                    >
                      <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                            Member Outcomes
                          </p>
                          <h2 className="font-display text-3xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                            Verified Progress From Regular Lifters
                          </h2>
                        </div>
                        {testimonials.length > 1 && (
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs text-[#C7F36B] font-semibold tabular-nums">
                              0{safeTestimonialIdx + 1} / 0{testimonials.length}
                            </span>
                            <div className="flex items-center gap-2">
                              <RippleButton
                                type="button"
                                aria-label="Previous testimonial"
                                onClick={() => stepTestimonial(-1)}
                                className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </RippleButton>
                              <RippleButton
                                type="button"
                                aria-label="Next testimonial"
                                onClick={() => stepTestimonial(1)}
                                className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </RippleButton>
                            </div>
                          </div>
                        )}
                      </RevealBlock>

                      {activeTestimonial && (
                        <div style={{ perspective: 1200 }} className="space-y-4">
                          <ScrollTiltCard intensity="subtle" index={1}>
                            <SpotlightCard
                              className="bg-[#191E20] border border-[#2A3134] rounded-xl p-6 sm:p-8 overflow-hidden relative"
                            >
                              <AnimatePresence mode="wait" custom={testimonialDir}>
                                {(() => {
                                  const hasMedia = Boolean(
                                    activeTestimonial.before_image_url ||
                                      activeTestimonial.after_image_url
                                  );
                                  return (
                                    <motion.div
                                      key={activeTestimonial.id}
                                      initial={
                                        prefersReduced
                                          ? false
                                          : { opacity: 0.01, x: testimonialDir * 24 }
                                      }
                                      animate={{ opacity: 1, x: 0 }}
                                      exit={
                                        prefersReduced
                                          ? undefined
                                          : { opacity: 0, x: -testimonialDir * 24 }
                                      }
                                      transition={{ duration: 0.28, ease: FG_EASE }}
                                      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
                                    >
                                      {hasMedia ? (
                                        <>
                                          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
                                            <div>
                                              {activeTestimonial.metric_highlight && (
                                                <div className="font-mono text-xs text-[#C7F36B] font-semibold mb-3">
                                                  {activeTestimonial.metric_highlight}
                                                </div>
                                              )}
                                              <p className="font-display text-2xl sm:text-3xl font-semibold text-[#F2F2EC] leading-snug">
                                                "{activeTestimonial.quote}"
                                              </p>
                                            </div>
                                            <div className="pt-4 border-t border-[#2A3134]">
                                              <div className="text-base font-semibold text-[#F2F2EC]">
                                                {activeTestimonial.author_name}
                                              </div>
                                              <div className="text-xs text-[#9DA5A8] mt-0.5">
                                                {activeTestimonial.author_role}
                                              </div>
                                            </div>
                                          </div>
                                          <div className="lg:col-span-5">
                                            <TestimonialMediaCard
                                              beforeUrl={activeTestimonial.before_image_url}
                                              afterUrl={activeTestimonial.after_image_url}
                                              authorName={activeTestimonial.author_name}
                                              onInteract={() => setCarouselPaused(true)}
                                            />
                                          </div>
                                        </>
                                      ) : (
                                        <>
                                          <div className="lg:col-span-9">
                                            {activeTestimonial.metric_highlight && (
                                              <div className="font-mono text-xs text-[#C7F36B] font-semibold mb-3">
                                                {activeTestimonial.metric_highlight}
                                              </div>
                                            )}
                                            <p className="font-display text-2xl sm:text-3xl font-semibold text-[#F2F2EC] leading-snug">
                                              "{activeTestimonial.quote}"
                                            </p>
                                          </div>
                                          <div className="lg:col-span-3 lg:border-l lg:border-[#2A3134] lg:pl-6">
                                            <div className="text-base font-semibold text-[#F2F2EC]">
                                              {activeTestimonial.author_name}
                                            </div>
                                            <div className="text-xs text-[#9DA5A8] mt-0.5">
                                              {activeTestimonial.author_role}
                                            </div>
                                          </div>
                                        </>
                                      )}
                                    </motion.div>
                                  );
                                })()}
                              </AnimatePresence>
                            </SpotlightCard>
                          </ScrollTiltCard>

                          {testimonials.length > 1 && (
                            <div
                              style={{ perspective: 1200 }}
                              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                            >
                              {testimonials.map((t, idx) => {
                                const isActive = idx === safeTestimonialIdx;
                                const thumbUrl = t.after_image_url || t.before_image_url;
                                return (
                                  <ScrollTiltCard key={t.id} index={idx} intensity="subtle">
                                    <button
                                      type="button"
                                      onClick={() => jumpTestimonial(idx)}
                                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer relative overflow-hidden flex items-center gap-3 ${
                                        isActive
                                          ? 'bg-[#1F2528] border-[#424B4F]'
                                          : 'bg-[#191E20] border-[#2A3134] hover:border-[#3A4347]'
                                      }`}
                                    >
                                      {isActive && (
                                        <motion.span
                                          layoutId="testimonial-active-bar"
                                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                          className="absolute inset-x-0 top-0 h-[2px] bg-[#C7F36B]"
                                        />
                                      )}
                                      {thumbUrl && (
                                        <img
                                          src={thumbUrl}
                                          alt={t.author_name}
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                          className="w-10 h-10 rounded-lg object-cover border border-[#2A3134] shrink-0"
                                        />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-mono text-[#C7F36B] truncate">
                                          {t.metric_highlight || 'Member Story'}
                                        </div>
                                        <div className="text-sm font-semibold text-[#F2F2EC] mt-0.5 truncate">
                                          {t.author_name}
                                        </div>
                                        <div className="text-xs text-[#9DA5A8] truncate">
                                          {t.author_role}
                                        </div>
                                      </div>
                                    </button>
                                  </ScrollTiltCard>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Home Contact Strip */}
                  <section className="max-w-[1280px] mx-auto px-6 py-20">
                    <RevealBlock>
                      <div className="relative overflow-hidden bg-[#191E20] border border-[#2A3134] rounded-xl p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                        <div className="lg:col-span-7">
                          <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                            Ready to Train at Fit Garage?
                          </h2>
                          <p className="mt-3 text-[#C4CBC9] leading-relaxed max-w-xl">
                            Register your member account in under two minutes or visit us on Ukiam
                            Rd, Ratanpur, Chhaygaon.
                          </p>
                          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[#D6DCD9]">
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 hover:text-[#C7F36B] transition-colors"
                            >
                              <MapPin className="w-4 h-4 text-[#C7F36B] shrink-0" />
                              <span>{addressText}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-[#9DA5A8]" />
                            </a>
                            <span className="inline-flex items-center gap-2 font-mono">
                              <Phone className="w-4 h-4 text-[#C7F36B] shrink-0" />
                              {settings.phone}
                            </span>
                          </div>
                        </div>
                        <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('register')}
                            className="fg-crimson-gradient-hover px-5 py-3 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>JOIN NOW</span>
                            <ArrowRight className="w-4 h-4" />
                          </RippleButton>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#F2F2EC] bg-[#101314] border border-[#2E363A] rounded-lg hover:border-[#4B5559] transition-colors whitespace-nowrap shrink-0"
                          >
                            Directions
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleNav('contact')}
                            className="px-5 py-3 text-sm font-semibold text-[#F2F2EC] bg-[#101314] border border-[#2E363A] rounded-lg hover:border-[#4B5559] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Contact Desk
                          </button>
                        </div>
                      </div>
                    </RevealBlock>
                  </section>
                </>
              )}

              {/* ABOUT PAGE */}
              {page === 'about' && (
                <section className="max-w-[1280px] mx-auto px-6 py-16 space-y-20">
                  <div className="space-y-12">
                    <RevealBlock className="max-w-3xl">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        About Fit Garage
                      </p>
                      <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#F2F2EC] text-balance">
                        {settings.about_title}
                      </h1>
                      <p className="mt-5 text-base sm:text-lg text-[#C4CBC9] leading-relaxed">
                        {settings.about_description}
                      </p>
                    </RevealBlock>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                      <RevealBlock className="lg:col-span-7">
                        <CinematicZoomImage
                          src={settings.about_image_url || FACILITY_IMG}
                          alt={settings.about_title || 'Fit Garage free weights, LED mirror, and strength training equipment'}
                          zoomDirection="out"
                          parallax={14}
                          className="group h-full min-h-[340px] rounded-xl border border-[#2A3134] bg-[#191E20]"
                          imgClassName="brightness-[0.88] contrast-[1.06]"
                        />
                      </RevealBlock>
                      <RevealBlock
                        delay={0.08}
                        className="lg:col-span-5 fg-surface-card border border-[#2A3134] rounded-xl p-6 flex flex-col justify-between space-y-6"
                      >
                        <div>
                          <h2 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                            Facility Standards
                          </h2>
                          <div className="mt-4 space-y-4">
                            {facilities.map((f, idx) => (
                              <div
                                key={f.title}
                                className="pb-3 border-b border-[#2A3134] last:border-b-0"
                              >
                                <div className="text-sm font-semibold text-[#F2F2EC]">
                                  <span className="font-mono text-[#C7F36B] mr-1.5">0{idx + 1}.</span>
                                  {f.title}
                                </div>
                                <div className="text-sm text-[#9DA5A8] mt-1">{f.detail}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <RippleButton
                          type="button"
                          onClick={() => handleNav('plans')}
                          className="fg-crimson-gradient-hover w-full py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                        >
                          Explore Plans
                        </RippleButton>
                      </RevealBlock>
                    </div>
                  </div>

                  {/* Interactive Stacking Card Deck — Why Fit Garage */}
                  <div className="pt-12 border-t border-[#2A3134] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B]">
                        Training Area Deck
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                        Engineered for Everyday Consistency
                      </h2>
                      <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed">
                        Step through each Fit Garage pillar—from heavy Olympic stations to organized
                        mirror walls and direct UPI receipt onboarding.
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {ABOUT_DECK_CARDS.map((card, idx) => {
                          const active = idx === aboutDeckIdx;
                          return (
                            <button
                              key={card.code}
                              type="button"
                              onClick={() => setAboutDeckIdx(idx)}
                              className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#C7F36B] text-[#101314] border-[#C7F36B]'
                                  : 'bg-[#191E20] text-[#9DA5A8] border-[#2A3134] hover:text-[#F2F2EC]'
                              }`}
                            >
                              {card.code}
                            </button>
                          );
                        })}
                        <div className="ml-auto flex items-center gap-2">
                          <RippleButton
                            type="button"
                            aria-label="Previous facility card"
                            onClick={() =>
                              setAboutDeckIdx(
                                (prev) => (prev - 1 + ABOUT_DECK_CARDS.length) % ABOUT_DECK_CARDS.length
                              )
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next facility card"
                            onClick={() =>
                              setAboutDeckIdx((prev) => (prev + 1) % ABOUT_DECK_CARDS.length)
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </RippleButton>
                        </div>
                      </div>
                    </RevealBlock>

                    <div className="lg:col-span-7">
                      <StackingCardDeck
                        items={ABOUT_DECK_CARDS}
                        activeIndex={aboutDeckIdx}
                        onChangeIndex={setAboutDeckIdx}
                        getKey={(item) => item.code}
                        deckHeightClass="min-h-[475px] sm:min-h-[380px]"
                        renderCard={(card) => (
                          <div className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                            <div className="sm:col-span-5 h-44 sm:h-[340px] bg-[#14181A] relative overflow-hidden">
                              <img
                                src={card.image}
                                alt={card.alt}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover brightness-[0.85] contrast-[1.06]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/80 via-transparent to-transparent" />
                              <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#C7F36B]">
                                {card.code} / 0{ABOUT_DECK_CARDS.length}
                              </span>
                            </div>
                            <div className="sm:col-span-7 p-6 flex flex-col justify-between">
                              <div>
                                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#C7F36B]">
                                  {card.tag}
                                </div>
                                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F2F2EC] mt-2">
                                  {card.title}
                                </h3>
                                <p className="text-sm text-[#C4CBC9] leading-relaxed mt-3">
                                  {card.summary}
                                </p>
                              </div>
                              <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between gap-4">
                                <div>
                                  <div className="text-[11px] uppercase tracking-wider text-[#9DA5A8]">
                                    {card.statLabel}
                                  </div>
                                  <div className="font-mono text-sm font-bold text-[#C7F36B] mt-0.5">
                                    {card.statValue}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAboutDeckIdx((prev) => (prev + 1) % ABOUT_DECK_CARDS.length)
                                  }
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F2F2EC] hover:text-[#C7F36B] transition-colors cursor-pointer"
                                >
                                  <span>Next Standard</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#C7F36B]" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      />
                    </div>
                  </div>

                  {/* About Sticky Stacking Panels */}
                  <div className="pt-12 border-t border-[#2A3134]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        Facility Walkthrough
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                        Scroll Through Every Training Area
                      </h2>
                    </RevealBlock>

                    <StickyStackSection>
                      {(progress) =>
                        TRAINING_ZONES.map((zone, idx) => (
                          <StickyStackCard
                            key={zone.code}
                            index={idx}
                            total={TRAINING_ZONES.length}
                            progress={progress}
                            topBase={84}
                            topStep={14}
                            className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[300px] border-b lg:border-b-0 lg:border-r border-[#2A3134]">
                                <CinematicZoomImage
                                  src={zone.image}
                                  alt={zone.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[300px] bg-[#14181A]"
                                  imgClassName="brightness-[0.84] contrast-[1.06]"
                                />
                              </div>
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <span className="font-mono text-xs font-semibold text-[#C7F36B]">
                                    AREA {zone.code}
                                  </span>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F2F2EC] mt-2">
                                    {zone.title}
                                  </h3>
                                  <p className="text-sm text-[#9DA5A8] mt-1">{zone.subtitle}</p>
                                  <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed mt-4">
                                    {zone.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between text-xs text-[#9DA5A8]">
                                  <span className="font-mono text-[#C7F36B]">{zone.metric}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="font-semibold text-[#F2F2EC] hover:text-[#C7F36B] cursor-pointer"
                                  >
                                    JOIN NOW →
                                  </button>
                                </div>
                              </div>
                            </div>
                          </StickyStackCard>
                        ))
                      }
                    </StickyStackSection>
                  </div>
                </section>
              )}

              {/* MEMBERSHIP PLANS PAGE */}
              {page === 'plans' && (
                <section className="max-w-[1280px] mx-auto px-6 py-16 space-y-20">
                  <div>
                    <RevealBlock className="max-w-3xl mb-12">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        Membership Plans
                      </p>
                      <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                        Registration {formatCurrency(Number(settings.registration_fee || 1500), currency)}{' '}
                        · Monthly {formatCurrency(Number(settings.monthly_fee || 500), currency)}
                      </h1>
                      <p className="mt-4 text-[#C4CBC9] leading-relaxed">
                        New members start with a one-time ₹1,500 registration fee plus ₹500 for month
                        one (₹2,000 total), then renew monthly at ₹500. Dedicated 1-on-1 Personal
                        Training packages are available with Niranjan Barman (₹3,000/mo) and Mridul
                        Singha (₹5,000/mo).
                      </p>
                    </RevealBlock>

                    <StaggerGrid
                      onMouseLeave={() => setHoveredPlanId(null)}
                      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
                    >
                      {(data?.plans ?? []).map((plan, idx) => {
                        const isFeatured = idx === 0;
                        const isActiveAccent =
                          hoveredPlanId !== null ? hoveredPlanId === plan.id : isFeatured;
                        return (
                          <StaggerItem key={plan.id} className="flex">
                            <SpotlightCard
                              featured={isFeatured}
                              onMouseEnter={() => setHoveredPlanId(plan.id)}
                              className={`w-full p-6 rounded-xl border flex flex-col justify-between transition-colors ${
                                isActiveAccent
                                  ? 'border-[#C7F36B]/55'
                                  : 'border-[#2A3134] hover:border-[#424B4F]'
                              }`}
                            >
                              {isActiveAccent && (
                                <motion.div
                                  layoutId="plans-page-accent"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  aria-hidden="true"
                                  className="absolute inset-x-0 top-0 h-[2px] bg-[#C7F36B]"
                                />
                              )}
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h2 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                                    {plan.name}
                                  </h2>
                                  <span className="font-mono text-xs text-[#9DA5A8] tabular-nums shrink-0">
                                    {plan.duration_days} Days
                                  </span>
                                </div>
                                <p className="text-sm text-[#9DA5A8] mt-1">{plan.tagline}</p>
                                <div className="mt-6 pb-6 border-b border-[#2A3134]">
                                  <span
                                    className={`font-mono text-4xl font-bold tabular-nums ${
                                      isFeatured ? 'text-[#C7F36B]' : 'text-[#F2F2EC]'
                                    }`}
                                  >
                                    {formatCurrency(plan.price, currency)}
                                  </span>
                                </div>
                                <ul className="mt-6 space-y-3">
                                  {plan.features.map((feat) => (
                                    <li
                                      key={feat}
                                      className="flex items-start gap-2.5 text-sm text-[#D6DCD9]"
                                    >
                                      <Check className="w-4 h-4 text-[#C7F36B] shrink-0 mt-0.5" />
                                      <span>{feat}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <RippleButton
                                type="button"
                                onClick={() => onSelectPlanForJoin(plan.id)}
                                className={`mt-8 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isFeatured
                                    ? 'fg-crimson-gradient-hover font-bold uppercase tracking-wide'
                                    : 'bg-[#101314] text-[#F2F2EC] border border-[#2E363A] hover:border-[#C7F36B]/60'
                                }`}
                              >
                                {isFeatured ? 'JOIN NOW →' : 'Select Plan'}
                              </RippleButton>
                            </SpotlightCard>
                          </StaggerItem>
                        );
                      })}
                    </StaggerGrid>
                  </div>

                  {/* Interactive Membership Stack Deck */}
                  <div className="pt-12 border-t border-[#2A3134] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B]">
                        Membership Breakdown
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                        Choose Your Track, Start Today
                      </h2>
                      <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed">
                        Browse each membership stage—from Day One registration to dedicated coach
                        programming—with direct UPI payment and instant portal receipts.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {PLAN_JOURNEY_CARDS.map((card, idx) => (
                          <button
                            key={card.code}
                            type="button"
                            onClick={() => setPlansDeckIdx(idx)}
                            className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                              idx === plansDeckIdx
                                ? 'bg-[#C7F36B] text-[#101314] border-[#C7F36B]'
                                : 'bg-[#191E20] text-[#9DA5A8] border-[#2A3134] hover:text-[#F2F2EC]'
                            }`}
                          >
                            {card.code}
                          </button>
                        ))}
                        <div className="ml-auto flex items-center gap-2">
                          <RippleButton
                            type="button"
                            aria-label="Previous plan card"
                            onClick={() =>
                              setPlansDeckIdx(
                                (prev) =>
                                  (prev - 1 + PLAN_JOURNEY_CARDS.length) % PLAN_JOURNEY_CARDS.length
                              )
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next plan card"
                            onClick={() =>
                              setPlansDeckIdx((prev) => (prev + 1) % PLAN_JOURNEY_CARDS.length)
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </RippleButton>
                        </div>
                      </div>
                    </RevealBlock>

                    <div className="lg:col-span-7">
                      <StackingCardDeck
                        items={PLAN_JOURNEY_CARDS}
                        activeIndex={plansDeckIdx}
                        onChangeIndex={setPlansDeckIdx}
                        getKey={(item) => item.code}
                        deckHeightClass="min-h-[475px] sm:min-h-[360px]"
                        renderCard={(card, idx) => {
                          const linkedPlan = data?.plans?.[idx] ?? data?.plans?.[0];
                          return (
                            <div className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                              <div className="sm:col-span-5 h-44 sm:h-[320px] bg-[#14181A] relative overflow-hidden">
                                <img
                                  src={card.image}
                                  alt={card.alt}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover brightness-[0.84] contrast-[1.08]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/80 via-transparent to-transparent" />
                                <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#C7F36B]">
                                  {card.priceNote}
                                </span>
                              </div>
                              <div className="sm:col-span-7 p-6 flex flex-col justify-between">
                                <div>
                                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#C7F36B]">
                                    {card.step}
                                  </div>
                                  <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F2F2EC] mt-2">
                                    {card.title}
                                  </h3>
                                  <p className="text-sm text-[#C4CBC9] leading-relaxed mt-3">
                                    {card.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      linkedPlan
                                        ? onSelectPlanForJoin(linkedPlan.id)
                                        : handleNav('register')
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
                                  >
                                    <span>Select This Track</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPlansDeckIdx((prev) => (prev + 1) % PLAN_JOURNEY_CARDS.length)
                                    }
                                    className="text-xs font-medium text-[#9DA5A8] hover:text-[#F2F2EC] cursor-pointer"
                                  >
                                    Next Card →
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                    </div>
                  </div>

                  {/* Sticky Stacking Panels — Membership Progression */}
                  <div className="pt-12 border-t border-[#2A3134]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        Step-By-Step Onboarding
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                        How Your Membership Progresses
                      </h2>
                    </RevealBlock>

                    <StickyStackSection>
                      {(progress) =>
                        PLAN_JOURNEY_CARDS.map((card, idx) => (
                          <StickyStackCard
                            key={card.code}
                            index={idx}
                            total={PLAN_JOURNEY_CARDS.length}
                            progress={progress}
                            topBase={84}
                            topStep={14}
                            className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#2A3134]">
                                    <span className="font-mono text-xs font-semibold text-[#C7F36B]">
                                      STAGE {card.code} · {card.step}
                                    </span>
                                    <span className="font-mono text-xs text-[#F2F2EC]">
                                      {card.priceNote}
                                    </span>
                                  </div>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F2F2EC] mt-5">
                                    {card.title}
                                  </h3>
                                  <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed mt-3">
                                    {card.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#2A3134]">
                                  <RippleButton
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="fg-crimson-gradient-hover px-5 py-2.5 text-xs font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                                  >
                                    <span>JOIN NOW →</span>
                                  </RippleButton>
                                </div>
                              </div>
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[280px] border-t lg:border-t-0 lg:border-l border-[#2A3134]">
                                <CinematicZoomImage
                                  src={card.image}
                                  alt={card.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[280px] bg-[#14181A]"
                                  imgClassName="brightness-[0.84] contrast-[1.08]"
                                />
                              </div>
                            </div>
                          </StickyStackCard>
                        ))
                      }
                    </StickyStackSection>
                  </div>
                </section>
              )}

              {/* TRAINERS PAGE */}
              {page === 'trainers' && (
                <section className="max-w-[1280px] mx-auto px-6 py-16 space-y-20">
                  <div>
                    <RevealBlock className="max-w-2xl mb-12">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        Trainers
                      </p>
                      <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                        Fit Garage Coaching Team
                      </h1>
                      <p className="mt-4 text-[#C4CBC9] leading-relaxed">
                        Train 1-on-1 with our certified Fit Garage personal trainers in Chhaygaon.
                      </p>
                    </RevealBlock>

                    <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {(data?.trainers ?? []).map((tr) => (
                        <StaggerItem key={tr.id}>
                          <SpotlightCard className="border border-[#2A3134] hover:border-[#424B4F] rounded-xl overflow-hidden flex flex-col sm:flex-row h-full">
                            <div className="sm:w-56 aspect-square sm:aspect-auto bg-[#14181A] overflow-hidden shrink-0 border-b sm:border-b-0 sm:border-r border-[#2A3134]">
                              {tr.photo_url ? (
                                <CinematicZoomImage
                                  src={tr.photo_url}
                                  alt={tr.full_name}
                                  parallax={8}
                                  className="w-full h-full min-h-[220px]"
                                />
                              ) : (
                                <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1E2426] via-[#191E20] to-[#101314] text-[#F2F2EC] p-6 relative overflow-hidden">
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(199,243,107,0.10),transparent_65%)]"
                                  />
                                  <span className="relative font-display text-5xl font-bold tracking-tight text-[#F2F2EC]">
                                    {getInitials(tr.full_name)}
                                  </span>
                                  <span className="relative mt-2 inline-flex items-center gap-1.5 text-xs text-[#9DA5A8]">
                                    <Dumbbell className="w-3.5 h-3.5 text-[#C7F36B]" />
                                    Personal Trainer
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="p-6 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h2 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                                    {tr.full_name}
                                  </h2>
                                  <span className="text-xs font-medium text-[#9DA5A8]">
                                    {tr.is_available ? 'Available' : 'Full Roster'}
                                  </span>
                                </div>
                                <p className="text-sm text-[#C7F36B] font-medium mt-0.5">
                                  {tr.specialization}
                                </p>
                                <p className="text-xs text-[#9DA5A8] mt-2">
                                  {tr.experience_years} yrs experience · {tr.qualifications}
                                </p>
                                <p className="text-sm text-[#D6DCD9] mt-3 leading-relaxed">
                                  {tr.bio}
                                </p>
                              </div>
                              <div className="mt-5 pt-4 border-t border-[#2A3134] text-xs text-[#9DA5A8]">
                                Schedule: {tr.availability_schedule}
                              </div>
                            </div>
                          </SpotlightCard>
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </div>

                  {/* Interactive Coaching Deck */}
                  <div className="pt-12 border-t border-[#2A3134] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B]">
                        1-on-1 Coaching Deck
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                        How Personal Training Sessions Run
                      </h2>
                      <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed">
                        Flip through our 4-phase coaching structure—built around clean form checks,
                        measurable barbell tracking, and sustainable progress.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {COACHING_PROTOCOL.map((step, idx) => (
                          <button
                            key={step.code}
                            type="button"
                            onClick={() => setTrainersDeckIdx(idx)}
                            className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                              idx === trainersDeckIdx
                                ? 'bg-[#C7F36B] text-[#101314] border-[#C7F36B]'
                                : 'bg-[#191E20] text-[#9DA5A8] border-[#2A3134] hover:text-[#F2F2EC]'
                            }`}
                          >
                            {step.code}
                          </button>
                        ))}
                        <div className="ml-auto flex items-center gap-2">
                          <RippleButton
                            type="button"
                            aria-label="Previous coaching step"
                            onClick={() =>
                              setTrainersDeckIdx(
                                (prev) =>
                                  (prev - 1 + COACHING_PROTOCOL.length) % COACHING_PROTOCOL.length
                              )
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next coaching step"
                            onClick={() =>
                              setTrainersDeckIdx((prev) => (prev + 1) % COACHING_PROTOCOL.length)
                            }
                            className="p-2 rounded-lg bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] hover:border-[#C7F36B]/60 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </RippleButton>
                        </div>
                      </div>
                    </RevealBlock>

                    <div className="lg:col-span-7">
                      <StackingCardDeck
                        items={COACHING_PROTOCOL}
                        activeIndex={trainersDeckIdx}
                        onChangeIndex={setTrainersDeckIdx}
                        getKey={(item) => item.code}
                        deckHeightClass="min-h-[465px] sm:min-h-[360px]"
                        renderCard={(step) => (
                          <div className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                            <div className="sm:col-span-5 h-44 sm:h-[320px] bg-[#14181A] relative overflow-hidden">
                              <img
                                src={step.image}
                                alt={step.alt}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover brightness-[0.84] contrast-[1.06]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/80 via-transparent to-transparent" />
                              <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#C7F36B]">
                                {step.phase}
                              </span>
                            </div>
                            <div className="sm:col-span-7 p-6 flex flex-col justify-between">
                              <div>
                                <div className="font-mono text-xs text-[#C7F36B]">
                                  PHASE {step.code}
                                </div>
                                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F2F2EC] mt-2">
                                  {step.title}
                                </h3>
                                <p className="text-sm text-[#C4CBC9] leading-relaxed mt-3">
                                  {step.detail}
                                </p>
                              </div>
                              <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between">
                                <button
                                  type="button"
                                  onClick={() => handleNav('plans')}
                                  className="text-xs font-bold uppercase tracking-wide text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
                                >
                                  View PT Plans →
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTrainersDeckIdx(
                                      (prev) => (prev + 1) % COACHING_PROTOCOL.length
                                    )
                                  }
                                  className="text-xs font-medium text-[#9DA5A8] hover:text-[#F2F2EC] cursor-pointer"
                                >
                                  Next Phase →
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      />
                    </div>
                  </div>

                  {/* Trainers Sticky Stacking Panels */}
                  <div className="pt-12 border-t border-[#2A3134]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                        Training Blueprint
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F2F2EC] tracking-tight">
                        Four Phases From Day One to Peak Lift
                      </h2>
                    </RevealBlock>

                    <StickyStackSection>
                      {(progress) =>
                        COACHING_PROTOCOL.map((step, idx) => (
                          <StickyStackCard
                            key={step.code}
                            index={idx}
                            total={COACHING_PROTOCOL.length}
                            progress={progress}
                            topBase={84}
                            topStep={14}
                            className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[280px] border-b lg:border-b-0 lg:border-r border-[#2A3134]">
                                <CinematicZoomImage
                                  src={step.image}
                                  alt={step.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[280px] bg-[#14181A]"
                                  imgClassName="brightness-[0.84] contrast-[1.06]"
                                />
                              </div>
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <span className="font-mono text-xs font-semibold text-[#C7F36B]">
                                    PHASE {step.code} · {step.phase}
                                  </span>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F2F2EC] mt-2">
                                    {step.title}
                                  </h3>
                                  <p className="text-sm sm:text-base text-[#C4CBC9] leading-relaxed mt-3">
                                    {step.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#2A3134] flex items-center justify-between text-xs">
                                  <span className="text-[#9DA5A8]">
                                    Niranjan Barman · Mridul Singha
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="font-bold uppercase text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
                                  >
                                    Book PT →
                                  </button>
                                </div>
                              </div>
                            </div>
                          </StickyStackCard>
                        ))
                      }
                    </StickyStackSection>
                  </div>
                </section>
              )}

              {/* CONTACT PAGE */}
              {page === 'contact' && (
                <section className="max-w-[1280px] mx-auto px-6 py-16">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                    <RevealBlock className="lg:col-span-5 space-y-6">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C7F36B] mb-2">
                          Contact Us
                        </p>
                        <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#F2F2EC]">
                          Visit or Message Fit Garage
                        </h1>
                        <p className="mt-4 text-[#C4CBC9] leading-relaxed">
                          Have questions about membership tiers, personal training, or corporate
                          passes? Send us a note directly.
                        </p>
                      </div>

                      <SpotlightCard className="border border-[#2A3134] rounded-xl p-6 space-y-4 text-sm">
                        <div className="flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-[#C7F36B] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F2F2EC]">Location</div>
                            <div className="text-[#9DA5A8] mt-0.5">{addressText}</div>
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C7F36B] hover:text-[#D5F883] mt-2"
                            >
                              Open in Google Maps
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Phone className="w-4 h-4 text-[#C7F36B] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F2F2EC]">Phone</div>
                            <a
                              href={`tel:${(settings.phone || '+91 88118 99433').replace(
                                /\s+/g,
                                ''
                              )}`}
                              className="text-[#9DA5A8] hover:text-[#F2F2EC] mt-0.5 font-mono block"
                            >
                              {settings.phone}
                            </a>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Mail className="w-4 h-4 text-[#C7F36B] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F2F2EC]">Email</div>
                            <div className="text-[#9DA5A8] mt-0.5">{settings.email}</div>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Clock className="w-4 h-4 text-[#C7F36B] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F2F2EC]">Hours</div>
                            <div className="text-[#9DA5A8] mt-0.5">{settings.opening_hours}</div>
                          </div>
                        </div>
                      </SpotlightCard>

                      <div className="fg-surface-card border border-[#2A3134] rounded-xl overflow-hidden">
                        <CinematicZoomImage
                          src={BENCH_ZONE_IMG}
                          alt="Fit Garage Chhaygaon free weight bench area"
                          zoomDirection="in"
                          parallax={10}
                          className="h-44 bg-[#14181A] border-b border-[#2A3134]"
                          imgClassName="brightness-[0.82] contrast-[1.06]"
                        >
                          <div className="absolute inset-0 bg-gradient-to-t from-[#101314]/80 via-transparent to-transparent" />
                          <div className="absolute bottom-3 left-4 font-mono text-xs font-semibold text-[#C7F36B]">
                            Ukiam Rd, Ratanpur, Chhaygaon
                          </div>
                        </CinematicZoomImage>
                        <iframe
                          title="Fit Garage Location Map"
                          src={mapEmbedUrl}
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                          className="w-full h-56 border-0"
                        />
                        <div className="px-4 py-3 border-t border-[#2A3134] flex items-center justify-between text-xs text-[#9DA5A8]">
                          <span className="truncate">{addressText}</span>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#C7F36B] font-semibold hover:text-[#D5F883] whitespace-nowrap shrink-0 ml-3"
                          >
                            Directions
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </RevealBlock>

                    <RevealBlock
                      delay={0.08}
                      className="lg:col-span-7 fg-surface-card border border-[#2A3134] rounded-xl p-6 sm:p-8 relative overflow-hidden"
                    >
                      <div
                        aria-hidden="true"
                        className="h-[2px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#C7F36B]/80 via-[#C7F36B]/40 to-transparent"
                      />
                      <h2 className="font-display text-2xl font-bold uppercase text-[#F2F2EC] mb-6">
                        Send an Enquiry
                      </h2>
                      <AnimatePresence>
                        {contactSuccess && (
                          <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="mb-6 p-4 rounded-lg bg-gradient-to-r from-emerald-950/70 to-emerald-900/30 border border-emerald-800 text-sm text-emerald-200"
                          >
                            Thank you. Your enquiry has been recorded and our front desk will follow
                            up shortly.
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <form onSubmit={handleContactSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
                              Full Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={contactForm.name}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, name: e.target.value })
                              }
                              placeholder="Aarav Mehta"
                              className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
                              Email Address *
                            </label>
                            <input
                              type="email"
                              required
                              value={contactForm.email}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, email: e.target.value })
                              }
                              placeholder="aarav@example.com"
                              className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B] transition-colors"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
                              Phone Number
                            </label>
                            <input
                              type="tel"
                              value={contactForm.phone}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, phone: e.target.value })
                              }
                              placeholder="+91 98450 00000"
                              className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
                              Topic
                            </label>
                            <select
                              value={contactForm.subject}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, subject: e.target.value })
                              }
                              className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B] transition-colors"
                            >
                              <option value="Membership Enquiry">Membership Enquiry</option>
                              <option value="Personal Training">Personal Training</option>
                              <option value="Day Pass / Trial">Day Pass / Trial</option>
                              <option value="General Support">General Support</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
                            Message *
                          </label>
                          <textarea
                            required
                            rows={4}
                            minLength={10}
                            value={contactForm.message}
                            onChange={(e) =>
                              setContactForm({ ...contactForm, message: e.target.value })
                            }
                            placeholder="Tell us about your training goals or preferred schedule..."
                            className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B] transition-colors"
                          />
                        </div>
                        <RippleButton
                          type="submit"
                          disabled={submittingContact}
                          className="fg-crimson-gradient-hover px-6 py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg disabled:opacity-60 cursor-pointer"
                        >
                          {submittingContact ? 'Sending...' : 'Submit Enquiry'}
                        </RippleButton>
                      </form>
                    </RevealBlock>
                  </div>
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-[#2A3134] bg-[#101314]">
        <div className="max-w-[1280px] mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="font-display text-xl font-bold uppercase tracking-wider text-[#F2F2EC]">
              {gymName}
            </div>
            <p className="text-xs text-[#9DA5A8] mt-1">
              {settings.address} · {settings.opening_hours}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#9DA5A8]">
            <button
              type="button"
              onClick={() => handleNav('about')}
              className="hover:text-[#F2F2EC] cursor-pointer transition-colors"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleNav('plans')}
              className="hover:text-[#F2F2EC] cursor-pointer transition-colors"
            >
              Membership Plans
            </button>
            <button
              type="button"
              onClick={() => handleNav('trainers')}
              className="hover:text-[#F2F2EC] cursor-pointer transition-colors"
            >
              Trainers
            </button>
            <button
              type="button"
              onClick={() => handleNav('contact')}
              className="hover:text-[#F2F2EC] cursor-pointer transition-colors"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => handleNav('login')}
              className="hover:text-[#F2F2EC] cursor-pointer transition-colors"
            >
              Portal Login
            </button>
          </div>
        </div>
      </footer>

      {/* Reel Video Player Modal */}
      <Modal
        open={Boolean(activeReelVideo)}
        onClose={() => setActiveReelVideo(null)}
        title={activeReelVideo?.title || 'Training Reel'}
        subtitle={activeReelVideo?.subtitle || undefined}
        maxWidth="md"
      >
        {activeReelVideo && (
          <div className="rounded-xl overflow-hidden bg-[#101314] border border-[#2A3134] aspect-[9/16] max-h-[75vh] mx-auto">
            <video
              src={activeReelVideo.video_url}
              poster={activeReelVideo.poster_url || undefined}
              autoPlay
              controls
              loop
              playsInline
              className="w-full h-full object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
