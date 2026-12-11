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
import { GymLogo } from '../ui/GymLogo.tsx';
import {
  AnimatedNumber,
  CinematicZoomImage,
  FG_EASE,
  RevealBlock,
  RippleButton,
  ScrollIndicator,
  ScrollProgressBar,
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
const SMITH_RACK_IMG = '/src/assets/images/fg_smith_rack_1796810133312.jpg';
const PULLDOWN_BENCH_IMG = '/src/assets/images/fg_pulldown_bench_1796810133709.jpg';
const INCLINE_PRESS_IMG = '/src/assets/images/fg_incline_press_1796810135537.jpg';

const TRAINING_ZONES = [
  {
    code: '01',
    title: 'Free Weight & Power Area',
    subtitle: 'Barbells, Olympic Racks & Heavy Iron',
    detail: 'Power racks, flat and incline benches, and Olympic plates.',
    metric: 'Squat · Bench · Deadlift',
    image: POWER_RACK_IMG,
    alt: 'Fit Garage power rack, barbell, and olympic weight plates',
  },
  {
    code: '02',
    title: 'Lat Machine & Pec Dec Fly Area',
    subtitle: 'Lat Pulldown, Pec Fly & Flat Bench',
    detail: 'Lat pulldown tower, pec dec fly, leg curl, and flat barbell press.',
    metric: 'Lat Pulldown · Pec Dec Fly',
    image: PULLDOWN_BENCH_IMG,
    alt: 'Fit Garage lat pulldown stack, pec dec fly machine, and flat barbell bench press area',
  },
  {
    code: '03',
    title: 'Lower Body & Leg Press Area',
    subtitle: 'Leg Press, Hack Squat & Platforms',
    detail: '45° leg press sleds, squat platforms, and lower-body stations.',
    metric: 'Lower-Body Progression',
    image: SQUAT_MACHINES_IMG,
    alt: 'Fit Garage plate-loaded squat and leg press machines',
  },
  {
    code: '04',
    title: 'Cardio Area',
    subtitle: 'Treadmills, Spin Bikes & Mirror Wall',
    detail: 'Treadmills, spin bikes, dumbbell racks, and LED form mirrors.',
    metric: 'Cardio · Endurance · Recovery',
    image: CARDIO_ZONE_IMG,
    alt: 'Fit Garage cardio area equipment and conditioning stations',
  },
];

const ABOUT_DECK_CARDS = [
  {
    code: '01',
    tag: 'Chhaygaon Strength Area',
    title: 'Built Around Heavy Iron',
    summary: 'Olympic barbells, power racks, and plate-loaded lower-body rigs.',
    statLabel: 'Area Focus',
    statValue: '12 Strength & Conditioning Stations',
    image: POWER_RACK_IMG,
    alt: 'Power rack and barbell station inside Fit Garage',
  },
  {
    code: '02',
    tag: 'Organized Environment',
    title: 'Clean Racks & Form Mirrors',
    summary: 'Full-length LED mirrors and organized dumbbell bays.',
    statLabel: 'Operating Hours',
    statValue: 'Morning & Evening Shifts',
    image: FACILITY_IMG,
    alt: 'LED illuminated mirror and organized dumbbell rack at Fit Garage',
  },
  {
    code: '03',
    tag: 'Upper & Back Mechanics',
    title: 'Row & Pulldown Stations',
    summary: 'T-bar rows and lat pulldown stacks for steady overload.',
    statLabel: 'Coaching Support',
    statValue: 'In-Person Form Guidance',
    image: TBAR_ROW_IMG,
    alt: 'T-bar row and heavy iron plate station inside Fit Garage',
  },
  {
    code: '04',
    tag: 'Transparent Membership',
    title: 'Simple Pricing & Instant Receipts',
    summary: '₹1,500 one-time registration, ₹500/month, and instant UPI receipts.',
    statLabel: 'Monthly Renewal',
    statValue: '₹500 / Month',
    image: BENCH_ZONE_IMG,
    alt: 'Bench press stations inside Fit Garage Chhaygaon',
  },
  {
    code: '05',
    tag: 'Guided Progression',
    title: 'Smith Machine & Calf Stack',
    summary: 'Guided Smith track with red plates and standing calf stack.',
    statLabel: 'Guided Track',
    statValue: 'Smith · Calf · Core',
    image: SMITH_RACK_IMG,
    alt: 'Fit Garage Smith machine rack with red weight plates and calf stack',
  },
  {
    code: '06',
    tag: 'Upper Body Station',
    title: 'Lat Pulldown & Flat Bench Bay',
    summary: 'Selectorized lat pulldown stack, leg curl, and flat bench.',
    statLabel: 'Upper Pull & Press',
    statValue: 'Selectorized Stack',
    image: PULLDOWN_BENCH_IMG,
    alt: 'Fit Garage lat pulldown stack and flat barbell bench press',
  },
  {
    code: '07',
    tag: 'Compound Iron',
    title: 'Incline Bench, Arm Curl & Leg Press',
    summary: 'Incline press, preacher curl, and 45° leg press in one bay.',
    statLabel: 'Full Split',
    statValue: 'Press · Arm · Leg Drive',
    image: INCLINE_PRESS_IMG,
    alt: 'Fit Garage incline bench press, arm curl, and leg press area',
  },
];

const PLAN_JOURNEY_CARDS = [
  {
    code: '01',
    step: 'Day One',
    title: 'Registration + Month One',
    priceNote: '₹2,000 First Visit',
    detail: '₹1,500 lifetime registration plus your first 30 days of floor access.',
    image: BENCH_ZONE_IMG,
    alt: 'Fit Garage bench press and free weight area',
  },
  {
    code: '02',
    step: 'Ongoing Access',
    title: 'Monthly Floor Renewal',
    priceNote: '₹500 / 30 Days',
    detail: 'Full access to free weights, racks, cables, and cardio.',
    image: SQUAT_MACHINES_IMG,
    alt: 'Fit Garage lower body machine area',
  },
  {
    code: '03',
    step: '1-on-1 Coaching',
    title: 'PT — Niranjan Barman',
    priceNote: '₹3,000 / Month',
    detail: 'Structured strength programming, form cues, and weekly check-ins.',
    image: PULLDOWN_STACK_IMG,
    alt: 'Lat pulldown stack and strength area at Fit Garage',
  },
  {
    code: '04',
    step: 'Intensive Track',
    title: 'PT — Mridul Singha',
    priceNote: '₹5,000 / Month',
    detail: 'Body recomposition, hypertrophy splits, and conditioning guidance.',
    image: TBAR_ROW_IMG,
    alt: 'T-bar row heavy plate area inside Fit Garage',
  },
];

const COACHING_PROTOCOL = [
  {
    code: '01',
    phase: 'Week 01',
    title: 'Movement & Strength Screen',
    detail: 'Baseline posture, mobility, and barbell form checks.',
    image: POWER_RACK_IMG,
    alt: 'Squat and barbell movement assessment area',
  },
  {
    code: '02',
    phase: 'Weeks 02–04',
    title: 'Progressive Overload Split',
    detail: 'Compound lifts and accessories with tracked working weights.',
    image: BENCH_ZONE_IMG,
    alt: 'Bench press and hypertrophy area inside Fit Garage',
  },
  {
    code: '03',
    phase: 'Every Session',
    title: 'Live Form Corrections',
    detail: 'Real-time spotting, bar path cues, and rest pacing.',
    image: TBAR_ROW_IMG,
    alt: 'Back and row training equipment at Fit Garage',
  },
  {
    code: '04',
    phase: 'Monthly Review',
    title: 'Conditioning & Recomposition',
    detail: 'Strength splits paired with cardio and monthly check-ins.',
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
  const [activeGalleryPhoto, setActiveGalleryPhoto] = useState<{
    title: string;
    category: string;
    image_url: string;
    caption: string;
  } | null>(null);
  const [unmutedVideoId, setUnmutedVideoId] = useState<number | null>(null);
  const reelStripRef = useRef<HTMLDivElement | null>(null);
  const [hoveredPlanId, setHoveredPlanId] = useState<number | null>(null);
  const [aboutDeckIdx, setAboutDeckIdx] = useState(0);
  const [plansDeckIdx, setPlansDeckIdx] = useState(0);
  const [trainersDeckIdx, setTrainersDeckIdx] = useState(0);

  const videos = data?.videos ?? [];
  const gallery = data?.gallery ?? [];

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
    <div className="min-h-screen bg-[#090909] text-[#F5F5F5] flex flex-col relative overflow-x-clip">
      <ScrollProgressBar />

      {/* Subtle fixed obsidian & crimson ambient glow */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="fg-ambient-orb-primary absolute -top-48 -left-36 w-[520px] h-[520px] rounded-full blur-3xl" />
        <div className="fg-ambient-orb-ember absolute top-[45%] -right-48 w-[480px] h-[480px] rounded-full blur-3xl" />
      </div>

      {/* Floating Glassmorphism Navbar */}
      <header className="fg-glass-navbar fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] sm:w-[calc(100%-32px)] max-w-[1200px] z-40 overflow-hidden">
        <div className="px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-2 sm:gap-4">
          {/* Zone 1: Brand Crest + Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="justify-self-start inline-flex items-center gap-2 sm:gap-2.5 font-display text-lg sm:text-2xl font-bold uppercase tracking-wider text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity min-h-[44px]"
          >
            <GymLogo size="md" alt={gymName} />
            <span>{gymName}</span>
          </button>

          {/* Zone 2: Centered single-line nav links */}
          <nav className="hidden md:flex justify-self-center items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#F5F5F5]'
                      : 'text-[#D4D4D8] hover:text-[#FF252F]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="public-nav-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#E50914] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Member Login + Mobile toggle */}
          <div className="justify-self-end flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <RippleButton
              type="button"
              onClick={() => handleNav(authUser ? 'dashboard' : 'login')}
              className="fg-login-glass-btn px-3 sm:px-4 py-2 min-h-[38px] sm:min-h-[40px] text-xs sm:text-sm font-semibold text-[#F5F5F5] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authUser ? 'Dashboard' : 'Member Login'}
            </RippleButton>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#D4D4D8] hover:text-[#F5F5F5] rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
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
              className="md:hidden border-t border-white/10 bg-[#101014]/95 px-4 py-3.5 space-y-1 max-h-[calc(100dvh-84px)] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => handleNav('home')}
                className={`w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  page === 'home' ? 'text-[#E50914] bg-white/5 font-semibold' : 'text-[#F5F5F5] hover:bg-white/5 hover:text-[#FF252F]'
                }`}
              >
                <span>Home</span>
              </button>
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    page === item.id ? 'text-[#E50914] bg-white/5 font-semibold' : 'text-[#F5F5F5] hover:bg-white/5 hover:text-[#FF252F]'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              ))}
              <div className="pt-3 mt-1.5 border-t border-white/10 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleNav(authUser ? 'dashboard' : 'login')}
                  className="fg-login-glass-btn min-h-[44px] px-3 py-2.5 text-xs font-semibold text-[#F5F5F5] rounded-xl cursor-pointer"
                >
                  {authUser ? 'Open Dashboard' : 'Portal Login'}
                </button>
                <RippleButton
                  type="button"
                  onClick={() => handleNav('register')}
                  className="fg-crimson-gradient-hover min-h-[44px] px-3 py-2.5 text-xs font-bold uppercase tracking-wide rounded-xl cursor-pointer"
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
          <div className="max-w-[1280px] mx-auto px-6 pt-32 pb-24 space-y-6">
            <div className="h-10 w-64 rounded-lg bg-[#171719] animate-pulse" />
            <div className="h-64 w-full rounded-xl bg-[#171719] animate-pulse" />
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
                    className="relative min-h-[580px] sm:min-h-[640px] lg:min-h-[720px] flex items-center overflow-hidden border-b border-[#292929]"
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
                    {/* Obsidian directional scrims + subtle Crimson ambient glow */}
                    <div className="absolute inset-0 bg-gradient-to-r from-[#090909] via-[#090909]/82 to-[#090909]/45" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-transparent to-[#090909]/50" />
                    <div
                      aria-hidden="true"
                      className="fg-ambient-orb-primary absolute -bottom-24 left-8 w-[440px] h-[440px] rounded-full blur-3xl pointer-events-none"
                    />
                    <div aria-hidden="true" className="fg-mesh-grid absolute inset-0 pointer-events-none" />

                    <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-24 pb-14 sm:pt-28 sm:pb-20 lg:pt-36 lg:pb-28">
                      <div className="max-w-2xl">
                        <motion.p
                          initial={prefersReduced ? false : { opacity: 0.01, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: 0.04, ease: FG_EASE }}
                          className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E50914] mb-3"
                        >
                          STRENGTH • FITNESS • PROGRESS
                        </motion.p>

                        <h1 className="font-display text-[2.65rem] sm:text-6xl lg:text-7xl font-bold uppercase tracking-tight leading-[0.95] text-[#F5F5F5]">
                          <WordReveal
                            text={
                              settings.hero_headline ||
                              'TRAIN HARD.\nGET STRONGER.'
                            }
                            delay={0.08}
                          />
                        </h1>

                        <motion.p
                          initial={prefersReduced ? false : { opacity: 0.01, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.4, delay: 0.18, ease: FG_EASE }}
                          className="mt-4 sm:mt-5 text-sm sm:text-lg text-[#D4D4D8] leading-relaxed max-w-lg"
                        >
                          {settings.hero_subtitle ||
                            'Quality equipment, expert guidance and a motivating environment to help you reach your fitness goals.'}
                        </motion.p>

                        <motion.div
                          initial={prefersReduced ? false : { opacity: 0.01, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.45, delay: 0.32, ease: FG_EASE }}
                          className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4"
                        >
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('register')}
                            className="fg-crimson-gradient-hover w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>JOIN NOW</span>
                            <ArrowRight className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('plans')}
                            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#F5F5F5] bg-[#171719]/90 border border-[#292929] rounded-lg hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
                          >
                            Explore Plans
                          </RippleButton>
                        </motion.div>

                        <motion.div
                          initial={prefersReduced ? false : { opacity: 0.01 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.5, delay: 0.4, ease: FG_EASE }}
                          className="mt-8 sm:mt-10 pt-5 sm:pt-6 border-t border-[#292929] flex flex-wrap items-center justify-between gap-x-8 gap-y-4 text-xs sm:text-sm text-[#D4D4D8] tabular-nums"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-8 sm:gap-y-3 w-full sm:w-auto">
                            <div>
                              <span className="font-mono text-base sm:text-lg font-bold text-[#E50914]">
                                {currency}
                                <AnimatedNumber value={Number(settings.registration_fee || 1500)} />
                              </span>
                              <span className="text-[#A1A1AA] ml-2">One-Time Registration</span>
                            </div>
                            <span aria-hidden="true" className="hidden sm:inline text-[#3F3F46]">
                              /
                            </span>
                            <div>
                              <span className="font-mono text-base sm:text-lg font-bold text-[#E50914]">
                                {currency}
                                <AnimatedNumber value={Number(settings.monthly_fee || 500)} />
                              </span>
                              <span className="text-[#A1A1AA] ml-2">Monthly Access</span>
                            </div>
                            <span aria-hidden="true" className="hidden sm:inline text-[#3F3F46]">
                              /
                            </span>
                            <div>
                              <span className="font-mono text-base sm:text-lg font-bold text-[#E50914]">
                                <AnimatedNumber value={data?.stats.trainersCount ?? 2} />
                              </span>
                              <span className="text-[#A1A1AA] ml-2">Personal Trainers</span>
                            </div>
                          </div>

                          <ScrollIndicator targetId="training-reels" />
                        </motion.div>
                      </div>
                    </div>
                  </section>

                  {/* Announcement Strip */}
                  {settings.announcement_text && (
                    <div className="bg-[#171719] border-b border-[#292929]">
                      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 text-xs sm:text-sm">
                        <p className="text-[#D4D4D8]">{settings.announcement_text}</p>
                        <button
                          type="button"
                          onClick={() => handleNav('contact')}
                          className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#E50914] hover:text-[#FF252F] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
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
                    className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20 border-b border-[#292929]"
                  >
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                          Training Reels
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                          Inside the Training Area
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {authUser?.role === 'Admin' && (
                          <button
                            type="button"
                            onClick={() => handleNav('dashboard')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold text-[#E50914] bg-[#171719] border border-[#292929] rounded-lg hover:border-[#E50914]/50 cursor-pointer transition-colors"
                          >
                            <Film className="w-3.5 h-3.5" />
                            Manage Videos
                          </button>
                        )}
                        <RippleButton
                          type="button"
                          aria-label="Scroll reels left"
                          onClick={() => scrollReels(-1)}
                          className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </RippleButton>
                        <RippleButton
                          type="button"
                          aria-label="Scroll reels right"
                          onClick={() => scrollReels(1)}
                          className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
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
                              className="group relative w-[240px] sm:w-[270px] lg:w-[285px] shrink-0 snap-start aspect-[9/16] rounded-xl overflow-hidden border border-[#292929] hover:border-[#E50914]/50 bg-[#171719] cursor-pointer transition-colors"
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

                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090909] via-[#090909]/30 to-transparent" />

                              <button
                                type="button"
                                aria-label={isUnmuted ? `Mute ${v.title}` : `Unmute ${v.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUnmutedVideoId((prev) => (prev === v.id ? null : v.id));
                                }}
                                className={`absolute top-3 right-3 z-10 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                                  isUnmuted
                                    ? 'bg-[#E50914] text-[#F5F5F5] border-[#E50914]'
                                    : 'bg-[#090909]/70 text-[#F5F5F5] border-[#292929] hover:border-[#E50914]/60'
                                }`}
                              >
                                {isUnmuted ? (
                                  <Volume2 className="w-3.5 h-3.5" />
                                ) : (
                                  <VolumeX className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <div className="absolute inset-x-0 bottom-0 p-4 backdrop-blur-[2px] bg-gradient-to-t from-[#090909]/95 via-[#090909]/75 to-transparent">
                                <div className="text-sm sm:text-base font-semibold text-[#F5F5F5] leading-snug line-clamp-2">
                                  {v.title}
                                </div>
                                {v.subtitle && (
                                  <div className="text-xs text-[#D4D4D8] mt-0.5 line-clamp-1">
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
                              subtitle: 'Lower body strength',
                              image: HERO_IMG,
                            },
                            {
                              title: 'Olympic Racks & Free Weights',
                              subtitle: 'Squat, bench & deadlift',
                              image: POWER_RACK_IMG,
                            },
                            {
                              title: 'Dual Cable & Hypertrophy Work',
                              subtitle: 'Cable & hypertrophy',
                              image: CABLE_FLOOR_IMG,
                            },
                            {
                              title: 'Flat & Incline Bench Stations',
                              subtitle: 'Flat & incline benches',
                              image: BENCH_ZONE_IMG,
                            },
                            {
                              title: 'Smith Machine & Calf Stack',
                              subtitle: 'Guided strength track',
                              image: SMITH_RACK_IMG,
                            },
                            {
                              title: 'Lat Pulldown & Flat Bench',
                              subtitle: 'Upper pull & press',
                              image: PULLDOWN_BENCH_IMG,
                            },
                            {
                              title: 'Incline Bench & Leg Press Bay',
                              subtitle: 'Arm curl & leg press',
                              image: INCLINE_PRESS_IMG,
                            },
                          ].map((preview) => (
                            <div
                              key={preview.title}
                              className="group relative w-[240px] sm:w-[270px] lg:w-[285px] shrink-0 snap-start aspect-[9/16] rounded-xl overflow-hidden border border-[#292929] bg-[#171719]"
                            >
                              <img
                                src={preview.image}
                                alt={preview.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover brightness-[0.82] transition-transform duration-500 group-hover:scale-[1.03]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-[#090909]/30 to-transparent" />
                              <div className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center bg-[#090909]/75 border border-[#292929] text-[#A1A1AA]">
                                <Play className="w-3.5 h-3.5" />
                              </div>
                              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#090909]/95 via-[#090909]/75 to-transparent">
                                <div className="text-sm sm:text-base font-semibold text-[#F5F5F5] leading-snug line-clamp-2">
                                  {preview.title}
                                </div>
                                <div className="text-xs text-[#D4D4D8] mt-0.5 line-clamp-1">
                                  {preview.subtitle}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                    )}
                  </section>

                  {/* Training Areas — Sticky Stacking Panels */}
                  <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20 border-b border-[#292929]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8 sm:mb-12">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                          Training Areas
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                          Four Dedicated Training Areas
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('about')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#D4D4D8] hover:text-[#E50914] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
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
                            className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 p-5 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[#292929]">
                                    <span className="font-mono text-xs font-semibold text-[#E50914] tabular-nums">
                                      AREA {zone.code} / 0{TRAINING_ZONES.length}
                                    </span>
                                    <span className="text-xs font-medium text-[#A1A1AA]">
                                      {zone.metric}
                                    </span>
                                  </div>
                                  <h3 className="font-display text-2xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight mt-4 sm:mt-5">
                                    {zone.title}
                                  </h3>
                                  <p className="text-sm font-medium text-[#E50914] mt-1">
                                    {zone.subtitle}
                                  </p>
                                  <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed mt-3 sm:mt-4 max-w-lg">
                                    {zone.detail}
                                  </p>
                                </div>
                                <div className="mt-5 sm:mt-6 pt-4 border-t border-[#292929] flex items-center justify-between gap-4">
                                  <button
                                    type="button"
                                    onClick={() => handleNav('about')}
                                    className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold uppercase tracking-wide text-[#F5F5F5] hover:text-[#E50914] transition-colors cursor-pointer"
                                  >
                                    <span>Explore Facility</span>
                                    <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="min-h-[36px] text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F5] transition-colors cursor-pointer"
                                  >
                                    Join Now →
                                  </button>
                                </div>
                              </div>
                              <div className="lg:col-span-6 min-h-[220px] sm:min-h-[300px] lg:min-h-[340px] border-t lg:border-t-0 lg:border-l border-[#292929]">
                                <CinematicZoomImage
                                  src={zone.image}
                                  alt={zone.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[220px] sm:min-h-[300px] lg:min-h-[340px] bg-[#101010]"
                                  imgClassName="brightness-[0.82] contrast-[1.08]"
                                >
                                  <div className="absolute inset-0 bg-gradient-to-r from-[#171719]/50 via-transparent to-transparent pointer-events-none" />
                                </CinematicZoomImage>
                              </div>
                            </div>
                          </StickyStackCard>
                        ))
                      }
                    </StickyStackSection>
                  </section>

                  {/* Membership Plans Preview */}
                  <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20 border-b border-[#292929]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8 sm:mb-10">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                          Membership Tiers
                        </p>
                        <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                          Registration{' '}
                          {formatCurrency(Number(settings.registration_fee || 1500), currency)} ·
                          Monthly {formatCurrency(Number(settings.monthly_fee || 500), currency)} ·
                          Dedicated PT
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('plans')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#D4D4D8] hover:text-[#E50914] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Explore Plans
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </RevealBlock>

                    <div className="flex items-center justify-between text-xs text-[#71717A] mb-3 md:hidden">
                      <span>Swipe plans</span>
                      <span className="font-mono text-[#A1A1AA]">
                        {(data?.plans ?? []).length} Tiers →
                      </span>
                    </div>

                    <StaggerGrid
                      onMouseLeave={() => setHoveredPlanId(null)}
                      className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 items-stretch -mx-4 px-4 sm:-mx-6 sm:px-6 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:px-0 md:pb-0 md:scroll-px-0 md:overflow-visible md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-5"
                    >
                      {(data?.plans ?? []).map((plan, idx) => {
                        const isFeatured = idx === 0;
                        const isActiveAccent =
                          hoveredPlanId !== null ? hoveredPlanId === plan.id : isFeatured;
                        return (
                          <StaggerItem
                            key={plan.id}
                            className="flex shrink-0 snap-start w-[82vw] max-w-[320px] md:w-auto md:max-w-none md:shrink"
                          >
                            <SpotlightCard
                              featured={isFeatured}
                              onMouseEnter={() => setHoveredPlanId(plan.id)}
                              className={`w-full p-5 sm:p-6 rounded-xl border flex flex-col justify-between transition-colors ${
                                isActiveAccent
                                  ? 'border-[#E50914]/55'
                                  : 'border-[#292929] hover:border-[#3F3F46]'
                              }`}
                            >
                              {isActiveAccent && (
                                <motion.div
                                  layoutId="home-plan-accent"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  aria-hidden="true"
                                  className="absolute inset-x-0 top-0 h-[2px] bg-[#E50914]"
                                />
                              )}
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h3 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                                    {plan.name}
                                  </h3>
                                  <span className="font-mono text-xs text-[#A1A1AA] tabular-nums shrink-0">
                                    {plan.duration_days} Days
                                  </span>
                                </div>
                                <p className="text-sm text-[#A1A1AA] mt-1">{plan.tagline}</p>

                                <div className="mt-5 sm:mt-6 pb-5 sm:pb-6 border-b border-[#292929]">
                                  <span
                                    className={`font-mono text-3xl sm:text-4xl font-bold tabular-nums ${
                                      isFeatured ? 'text-[#E50914]' : 'text-[#F5F5F5]'
                                    }`}
                                  >
                                    {formatCurrency(plan.price, currency)}
                                  </span>
                                </div>

                                <ul className="mt-5 sm:mt-6 space-y-2.5 sm:space-y-3">
                                  {plan.features.map((feat) => (
                                    <li
                                      key={feat}
                                      className="flex items-start gap-2.5 text-sm text-[#D4D4D8]"
                                    >
                                      <Check className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" />
                                      <span>{feat}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <RippleButton
                                type="button"
                                onClick={() => onSelectPlanForJoin(plan.id)}
                                className={`mt-6 sm:mt-8 w-full min-h-[44px] py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isFeatured
                                    ? 'fg-crimson-gradient-hover font-bold uppercase tracking-wide'
                                    : 'bg-[#090909] text-[#F5F5F5] border border-[#292929] hover:border-[#E50914]/60'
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
                  <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20 border-b border-[#292929]">
                    <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-10">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                          Coaching Roster
                        </p>
                        <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                          Personal Trainers at Fit Garage
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNav('trainers')}
                        className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#D4D4D8] hover:text-[#E50914] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        View Trainer Profiles
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </RevealBlock>

                    <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {(data?.trainers ?? []).map((tr) => (
                        <StaggerItem key={tr.id}>
                          <SpotlightCard className="border border-[#292929] hover:border-[#3F3F46] rounded-xl overflow-hidden flex flex-col sm:flex-row h-full transition-colors">
                            <div className="sm:w-52 aspect-square sm:aspect-auto bg-[#101010] relative overflow-hidden shrink-0 border-b sm:border-b-0 sm:border-r border-[#292929]">
                              {tr.photo_url ? (
                                <img
                                  src={tr.photo_url}
                                  alt={tr.full_name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full min-h-[200px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1F] via-[#171719] to-[#090909] text-[#F5F5F5] p-6 relative overflow-hidden">
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(229,9,20,0.12),transparent_65%)]"
                                  />
                                  <span className="relative font-display text-5xl font-bold tracking-tight text-[#F5F5F5]">
                                    {getInitials(tr.full_name)}
                                  </span>
                                  <span className="relative mt-2 inline-flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                                    <Dumbbell className="w-3.5 h-3.5 text-[#E50914]" />
                                    Personal Trainer
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="p-6 flex-1 flex flex-col justify-between">
                              <div>
                                <h3 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                                  {tr.full_name}
                                </h3>
                                <p className="text-sm text-[#E50914] font-medium mt-0.5">
                                  {tr.specialization}
                                </p>
                                <p className="text-xs text-[#A1A1AA] mt-2">
                                  {tr.experience_years} yrs experience · {tr.qualifications}
                                </p>
                                <p className="text-sm text-[#D4D4D8] mt-3 leading-relaxed">
                                  {tr.bio}
                                </p>
                              </div>
                              <p className="text-xs text-[#A1A1AA] mt-4 pt-3 border-t border-[#292929]">
                                {tr.availability_schedule}
                              </p>
                            </div>
                          </SpotlightCard>
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </section>

                  {/* Home Contact Strip */}
                  <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
                    <RevealBlock>
                      <div className="relative overflow-hidden bg-[#171719] border border-[#292929] rounded-xl p-5 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                        <div className="lg:col-span-7">
                          <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                            Ready to Train at Fit Garage?
                          </h2>
                          <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#D4D4D8] leading-relaxed max-w-xl">
                            Visit us in Chhaygaon for your invite code or activate your account online.
                          </p>
                          <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-6 gap-y-2.5 text-sm text-[#D4D4D8]">
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-start sm:items-center gap-2 hover:text-[#E50914] transition-colors"
                            >
                              <MapPin className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5 sm:mt-0" />
                              <span>{addressText}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0 mt-0.5 sm:mt-0" />
                            </a>
                            <span className="inline-flex items-center gap-2 font-mono">
                              <Phone className="w-4 h-4 text-[#E50914] shrink-0" />
                              {settings.phone}
                            </span>
                          </div>
                        </div>
                        <div className="lg:col-span-5 grid grid-cols-1 sm:flex sm:flex-wrap lg:justify-end gap-3">
                          <RippleButton
                            type="button"
                            onClick={() => handleNav('register')}
                            className="fg-crimson-gradient-hover w-full sm:w-auto min-h-[44px] px-5 py-3 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer justify-center"
                          >
                            <span>JOIN NOW</span>
                            <ArrowRight className="w-4 h-4" />
                          </RippleButton>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
                          >
                            Directions
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleNav('contact')}
                            className="w-full sm:w-auto min-h-[44px] px-5 py-3 text-sm font-semibold text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-14 sm:pb-16 space-y-14 sm:space-y-20">
                  <div className="space-y-12">
                    <RevealBlock className="max-w-3xl">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        About Fit Garage
                      </p>
                      <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#F5F5F5] text-balance">
                        {settings.about_title}
                      </h1>
                      <p className="mt-5 text-base sm:text-lg text-[#D4D4D8] leading-relaxed">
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
                          className="group h-full min-h-[340px] rounded-xl border border-[#292929] bg-[#171719]"
                          imgClassName="brightness-[0.88] contrast-[1.06]"
                        />
                      </RevealBlock>
                      <RevealBlock
                        delay={0.08}
                        className="lg:col-span-5 fg-surface-card border border-[#292929] rounded-xl p-6 flex flex-col justify-between space-y-6"
                      >
                        <div>
                          <h2 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                            Facility Standards
                          </h2>
                          <div className="mt-4 space-y-4">
                            {facilities.map((f, idx) => (
                              <div
                                key={f.title}
                                className="pb-3 border-b border-[#292929] last:border-b-0"
                              >
                                <div className="text-sm font-semibold text-[#F5F5F5]">
                                  <span className="font-mono text-[#E50914] mr-1.5">0{idx + 1}.</span>
                                  {f.title}
                                </div>
                                <div className="text-sm text-[#A1A1AA] mt-1">{f.detail}</div>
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
                  <div className="pt-12 border-t border-[#292929] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914]">
                        Training Area Deck
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                        Engineered for Everyday Consistency
                      </h2>
                      <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                        Heavy iron stations, organized racks, and direct UPI access.
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {ABOUT_DECK_CARDS.map((card, idx) => {
                          const active = idx === aboutDeckIdx;
                          return (
                            <button
                              key={card.code}
                              type="button"
                              onClick={() => setAboutDeckIdx(idx)}
                              className={`min-h-[38px] min-w-[38px] px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#E50914] text-[#F5F5F5] border-[#E50914]'
                                  : 'bg-[#171719] text-[#A1A1AA] border-[#292929] hover:text-[#F5F5F5]'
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
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next facility card"
                            onClick={() =>
                              setAboutDeckIdx((prev) => (prev + 1) % ABOUT_DECK_CARDS.length)
                            }
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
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
                        deckHeightClass="min-h-[445px] sm:min-h-[380px]"
                        renderCard={(card) => (
                          <div className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                            <div className="sm:col-span-5 h-40 sm:h-[340px] bg-[#101010] relative overflow-hidden">
                              <img
                                src={card.image}
                                alt={card.alt}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover brightness-[0.85] contrast-[1.06]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent" />
                              <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#E50914]">
                                {card.code} / 0{ABOUT_DECK_CARDS.length}
                              </span>
                            </div>
                            <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
                              <div>
                                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E50914]">
                                  {card.tag}
                                </div>
                                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F5F5] mt-1.5 sm:mt-2">
                                  {card.title}
                                </h3>
                                <p className="text-sm text-[#D4D4D8] leading-relaxed mt-2.5 sm:mt-3">
                                  {card.summary}
                                </p>
                              </div>
                              <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-[#292929] flex items-center justify-between gap-4">
                                <div>
                                  <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                                    {card.statLabel}
                                  </div>
                                  <div className="font-mono text-xs sm:text-sm font-bold text-[#E50914] mt-0.5">
                                    {card.statValue}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAboutDeckIdx((prev) => (prev + 1) % ABOUT_DECK_CARDS.length)
                                  }
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F5] hover:text-[#E50914] transition-colors cursor-pointer shrink-0"
                                >
                                  <span>Next Standard</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#E50914]" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      />
                    </div>
                  </div>

                  {/* About Sticky Stacking Panels */}
                  <div className="pt-12 border-t border-[#292929]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        Facility Walkthrough
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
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
                            className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[300px] border-b lg:border-b-0 lg:border-r border-[#292929]">
                                <CinematicZoomImage
                                  src={zone.image}
                                  alt={zone.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[300px] bg-[#101010]"
                                  imgClassName="brightness-[0.84] contrast-[1.06]"
                                />
                              </div>
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <span className="font-mono text-xs font-semibold text-[#E50914]">
                                    AREA {zone.code}
                                  </span>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F5F5F5] mt-2">
                                    {zone.title}
                                  </h3>
                                  <p className="text-sm text-[#A1A1AA] mt-1">{zone.subtitle}</p>
                                  <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed mt-4">
                                    {zone.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#292929] flex items-center justify-between text-xs text-[#A1A1AA]">
                                  <span className="font-mono text-[#E50914]">{zone.metric}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="font-semibold text-[#F5F5F5] hover:text-[#E50914] cursor-pointer"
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

                  {/* Inside Fit Garage — Complete Photo Showcase */}
                  {gallery.length > 0 && (
                    <div className="pt-12 border-t border-[#292929]">
                      <RevealBlock className="flex flex-wrap items-end justify-between gap-4 mb-8">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                            Inside Fit Garage
                          </p>
                          <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
                            Training Area Photos
                          </h2>
                        </div>
                        <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                          {gallery.length} Stations &amp; Bays
                        </span>
                      </RevealBlock>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {gallery.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setActiveGalleryPhoto(g)}
                            className="group text-left fg-surface-card border border-[#292929] rounded-xl overflow-hidden hover:border-[#E50914]/55 transition-colors cursor-pointer flex flex-col"
                          >
                            <div className="aspect-[4/3] bg-[#101010] overflow-hidden relative">
                              <img
                                src={g.image_url}
                                alt={g.title}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover brightness-[0.88] contrast-[1.06] transition-transform duration-500 group-hover:scale-[1.04]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent" />
                              <span className="absolute top-3 left-3 font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[#090909]/85 border border-[#292929] text-[#E50914]">
                                {g.category}
                              </span>
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between">
                              <div className="font-semibold text-sm text-[#F5F5F5] group-hover:text-[#E50914] transition-colors">
                                {g.title}
                              </div>
                              {g.caption && (
                                <p className="text-xs text-[#A1A1AA] mt-1 line-clamp-2">
                                  {g.caption}
                                </p>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* MEMBERSHIP PLANS PAGE */}
              {page === 'plans' && (
                <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-14 sm:pb-16 space-y-14 sm:space-y-20">
                  <div>
                    <RevealBlock className="max-w-3xl mb-8 sm:mb-12">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        Membership Plans
                      </p>
                      <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                        Registration {formatCurrency(Number(settings.registration_fee || 1500), currency)}{' '}
                        · Monthly {formatCurrency(Number(settings.monthly_fee || 500), currency)}
                      </h1>
                      <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                        ₹1,500 one-time registration + ₹500/month floor access. Optional 1-on-1 PT from ₹3,000/mo.
                      </p>
                    </RevealBlock>

                    <div className="flex items-center justify-between text-xs text-[#71717A] mb-3 md:hidden">
                      <span>Swipe plans</span>
                      <span className="font-mono text-[#A1A1AA]">
                        {(data?.plans ?? []).length} Tiers →
                      </span>
                    </div>

                    <StaggerGrid
                      onMouseLeave={() => setHoveredPlanId(null)}
                      className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 items-stretch -mx-4 px-4 sm:-mx-6 sm:px-6 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:px-0 md:pb-0 md:scroll-px-0 md:overflow-visible md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-5"
                    >
                      {(data?.plans ?? []).map((plan, idx) => {
                        const isFeatured = idx === 0;
                        const isActiveAccent =
                          hoveredPlanId !== null ? hoveredPlanId === plan.id : isFeatured;
                        return (
                          <StaggerItem
                            key={plan.id}
                            className="flex shrink-0 snap-start w-[82vw] max-w-[320px] md:w-auto md:max-w-none md:shrink"
                          >
                            <SpotlightCard
                              featured={isFeatured}
                              onMouseEnter={() => setHoveredPlanId(plan.id)}
                              className={`w-full p-5 sm:p-6 rounded-xl border flex flex-col justify-between transition-colors ${
                                isActiveAccent
                                  ? 'border-[#E50914]/55'
                                  : 'border-[#292929] hover:border-[#3F3F46]'
                              }`}
                            >
                              {isActiveAccent && (
                                <motion.div
                                  layoutId="plans-page-accent"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  aria-hidden="true"
                                  className="absolute inset-x-0 top-0 h-[2px] bg-[#E50914]"
                                />
                              )}
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h2 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                                    {plan.name}
                                  </h2>
                                  <span className="font-mono text-xs text-[#A1A1AA] tabular-nums shrink-0">
                                    {plan.duration_days} Days
                                  </span>
                                </div>
                                <p className="text-sm text-[#A1A1AA] mt-1">{plan.tagline}</p>
                                <div className="mt-5 sm:mt-6 pb-5 sm:pb-6 border-b border-[#292929]">
                                  <span
                                    className={`font-mono text-3xl sm:text-4xl font-bold tabular-nums ${
                                      isFeatured ? 'text-[#E50914]' : 'text-[#F5F5F5]'
                                    }`}
                                  >
                                    {formatCurrency(plan.price, currency)}
                                  </span>
                                </div>
                                <ul className="mt-5 sm:mt-6 space-y-2.5 sm:space-y-3">
                                  {plan.features.map((feat) => (
                                    <li
                                      key={feat}
                                      className="flex items-start gap-2.5 text-sm text-[#D4D4D8]"
                                    >
                                      <Check className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" />
                                      <span>{feat}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <RippleButton
                                type="button"
                                onClick={() => onSelectPlanForJoin(plan.id)}
                                className={`mt-6 sm:mt-8 w-full min-h-[44px] py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isFeatured
                                    ? 'fg-crimson-gradient-hover font-bold uppercase tracking-wide'
                                    : 'bg-[#090909] text-[#F5F5F5] border border-[#292929] hover:border-[#E50914]/60'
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
                  <div className="pt-10 sm:pt-12 border-t border-[#292929] grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-4 sm:space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914]">
                        Membership Breakdown
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                        Choose Your Track, Start Today
                      </h2>
                      <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                        Simple stages from Day One to dedicated coaching.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {PLAN_JOURNEY_CARDS.map((card, idx) => (
                          <button
                            key={card.code}
                            type="button"
                            onClick={() => setPlansDeckIdx(idx)}
                            className={`min-h-[38px] min-w-[38px] px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                              idx === plansDeckIdx
                                ? 'bg-[#E50914] text-[#F5F5F5] border-[#E50914]'
                                : 'bg-[#171719] text-[#A1A1AA] border-[#292929] hover:text-[#F5F5F5]'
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
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next plan card"
                            onClick={() =>
                              setPlansDeckIdx((prev) => (prev + 1) % PLAN_JOURNEY_CARDS.length)
                            }
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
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
                        deckHeightClass="min-h-[440px] sm:min-h-[360px]"
                        renderCard={(card, idx) => {
                          const linkedPlan = data?.plans?.[idx] ?? data?.plans?.[0];
                          return (
                            <div className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                              <div className="sm:col-span-5 h-40 sm:h-[320px] bg-[#101010] relative overflow-hidden">
                                <img
                                  src={card.image}
                                  alt={card.alt}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover brightness-[0.84] contrast-[1.08]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent" />
                                <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#E50914]">
                                  {card.priceNote}
                                </span>
                              </div>
                              <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
                                <div>
                                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E50914]">
                                    {card.step}
                                  </div>
                                  <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F5F5] mt-1.5 sm:mt-2">
                                    {card.title}
                                  </h3>
                                  <p className="text-sm text-[#D4D4D8] leading-relaxed mt-2.5 sm:mt-3">
                                    {card.detail}
                                  </p>
                                </div>
                                <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-[#292929] flex items-center justify-between gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      linkedPlan
                                        ? onSelectPlanForJoin(linkedPlan.id)
                                        : handleNav('register')
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#E50914] hover:text-[#FF252F] cursor-pointer"
                                  >
                                    <span>Select This Track</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPlansDeckIdx((prev) => (prev + 1) % PLAN_JOURNEY_CARDS.length)
                                    }
                                    className="text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5] cursor-pointer"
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
                  <div className="pt-12 border-t border-[#292929]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        Step-By-Step Onboarding
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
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
                            className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#292929]">
                                    <span className="font-mono text-xs font-semibold text-[#E50914]">
                                      STAGE {card.code} · {card.step}
                                    </span>
                                    <span className="font-mono text-xs text-[#F5F5F5]">
                                      {card.priceNote}
                                    </span>
                                  </div>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F5F5F5] mt-5">
                                    {card.title}
                                  </h3>
                                  <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed mt-3">
                                    {card.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#292929]">
                                  <RippleButton
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="fg-crimson-gradient-hover px-5 py-2.5 text-xs font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                                  >
                                    <span>JOIN NOW →</span>
                                  </RippleButton>
                                </div>
                              </div>
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[280px] border-t lg:border-t-0 lg:border-l border-[#292929]">
                                <CinematicZoomImage
                                  src={card.image}
                                  alt={card.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[280px] bg-[#101010]"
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
                <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-14 sm:pb-16 space-y-14 sm:space-y-20">
                  <div>
                    <RevealBlock className="max-w-2xl mb-8 sm:mb-12">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        Trainers
                      </p>
                      <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                        Fit Garage Coaching Team
                      </h1>
                      <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                        Certified 1-on-1 personal training in Chhaygaon.
                      </p>
                    </RevealBlock>

                    <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {(data?.trainers ?? []).map((tr) => (
                        <StaggerItem key={tr.id}>
                          <SpotlightCard className="border border-[#292929] hover:border-[#3F3F46] rounded-xl overflow-hidden flex flex-col sm:flex-row h-full">
                            <div className="sm:w-56 aspect-square sm:aspect-auto bg-[#101010] overflow-hidden shrink-0 border-b sm:border-b-0 sm:border-r border-[#292929]">
                              {tr.photo_url ? (
                                <CinematicZoomImage
                                  src={tr.photo_url}
                                  alt={tr.full_name}
                                  parallax={8}
                                  className="w-full h-full min-h-[220px]"
                                />
                              ) : (
                                <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1C1C1F] via-[#171719] to-[#090909] text-[#F5F5F5] p-6 relative overflow-hidden">
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(229,9,20,0.12),transparent_65%)]"
                                  />
                                  <span className="relative font-display text-5xl font-bold tracking-tight text-[#F5F5F5]">
                                    {getInitials(tr.full_name)}
                                  </span>
                                  <span className="relative mt-2 inline-flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                                    <Dumbbell className="w-3.5 h-3.5 text-[#E50914]" />
                                    Personal Trainer
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h2 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                                    {tr.full_name}
                                  </h2>
                                  <span className="text-xs font-medium text-[#A1A1AA]">
                                    {tr.is_available ? 'Available' : 'Full Roster'}
                                  </span>
                                </div>
                                <p className="text-sm text-[#E50914] font-medium mt-0.5">
                                  {tr.specialization}
                                </p>
                                <p className="text-xs text-[#A1A1AA] mt-2">
                                  {tr.experience_years} yrs experience · {tr.qualifications}
                                </p>
                                <p className="text-sm text-[#D4D4D8] mt-3 leading-relaxed">
                                  {tr.bio}
                                </p>
                              </div>
                              <div className="mt-5 pt-4 border-t border-[#292929] text-xs text-[#A1A1AA]">
                                Schedule: {tr.availability_schedule}
                              </div>
                            </div>
                          </SpotlightCard>
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </div>

                  {/* Interactive Coaching Deck */}
                  <div className="pt-10 sm:pt-12 border-t border-[#292929] grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-center">
                    <RevealBlock className="lg:col-span-5 space-y-4 sm:space-y-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914]">
                        1-on-1 Coaching Deck
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                        How Personal Training Sessions Run
                      </h2>
                      <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                        Four focused phases from assessment to steady progress.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {COACHING_PROTOCOL.map((step, idx) => (
                          <button
                            key={step.code}
                            type="button"
                            onClick={() => setTrainersDeckIdx(idx)}
                            className={`min-h-[38px] min-w-[38px] px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                              idx === trainersDeckIdx
                                ? 'bg-[#E50914] text-[#F5F5F5] border-[#E50914]'
                                : 'bg-[#171719] text-[#A1A1AA] border-[#292929] hover:text-[#F5F5F5]'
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
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </RippleButton>
                          <RippleButton
                            type="button"
                            aria-label="Next coaching step"
                            onClick={() =>
                              setTrainersDeckIdx((prev) => (prev + 1) % COACHING_PROTOCOL.length)
                            }
                            className="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#171719] border border-[#292929] text-[#F5F5F5] hover:border-[#E50914]/60 cursor-pointer flex items-center justify-center"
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
                        deckHeightClass="min-h-[440px] sm:min-h-[360px]"
                        renderCard={(step) => (
                          <div className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                            <div className="sm:col-span-5 h-40 sm:h-[320px] bg-[#101010] relative overflow-hidden">
                              <img
                                src={step.image}
                                alt={step.alt}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover brightness-[0.84] contrast-[1.06]"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent" />
                              <span className="absolute bottom-3 left-3 font-mono text-xs font-bold text-[#E50914]">
                                {step.phase}
                              </span>
                            </div>
                            <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
                              <div>
                                <div className="font-mono text-xs text-[#E50914]">
                                  PHASE {step.code}
                                </div>
                                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F5F5] mt-1.5 sm:mt-2">
                                  {step.title}
                                </h3>
                                <p className="text-sm text-[#D4D4D8] leading-relaxed mt-2.5 sm:mt-3">
                                  {step.detail}
                                </p>
                              </div>
                              <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-[#292929] flex items-center justify-between">
                                <button
                                  type="button"
                                  onClick={() => handleNav('plans')}
                                  className="text-xs font-bold uppercase tracking-wide text-[#E50914] hover:text-[#FF252F] cursor-pointer"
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
                                  className="text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F5] cursor-pointer"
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
                  <div className="pt-12 border-t border-[#292929]">
                    <RevealBlock className="mb-10">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                        Training Blueprint
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F5F5F5] tracking-tight">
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
                            className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                              <div className="lg:col-span-6 min-h-[240px] sm:min-h-[280px] border-b lg:border-b-0 lg:border-r border-[#292929]">
                                <CinematicZoomImage
                                  src={step.image}
                                  alt={step.alt}
                                  zoomDirection={idx % 2 === 0 ? 'in' : 'out'}
                                  parallax={12}
                                  revealMask={false}
                                  className="w-full h-full min-h-[240px] sm:min-h-[280px] bg-[#101010]"
                                  imgClassName="brightness-[0.84] contrast-[1.06]"
                                />
                              </div>
                              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                                <div>
                                  <span className="font-mono text-xs font-semibold text-[#E50914]">
                                    PHASE {step.code} · {step.phase}
                                  </span>
                                  <h3 className="font-display text-3xl font-bold uppercase text-[#F5F5F5] mt-2">
                                    {step.title}
                                  </h3>
                                  <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed mt-3">
                                    {step.detail}
                                  </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#292929] flex items-center justify-between text-xs">
                                  <span className="text-[#A1A1AA]">
                                    Niranjan Barman · Mridul Singha
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleNav('register')}
                                    className="font-bold uppercase text-[#E50914] hover:text-[#FF252F] cursor-pointer"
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
                <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-14 sm:pb-16">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
                    <RevealBlock className="lg:col-span-5 space-y-6">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E50914] mb-2">
                          Contact Us
                        </p>
                        <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#F5F5F5]">
                          Visit or Message Fit Garage
                        </h1>
                        <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                          Questions about plans or coaching? Send us a message.
                        </p>
                      </div>

                      <SpotlightCard className="border border-[#292929] rounded-xl p-5 sm:p-6 space-y-4 text-sm">
                        <div className="flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-[#E50914] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F5F5F5]">Location</div>
                            <div className="text-[#A1A1AA] mt-0.5">{addressText}</div>
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E50914] hover:text-[#FF252F] mt-2"
                            >
                              Open in Google Maps
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Phone className="w-4 h-4 text-[#E50914] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F5F5F5]">Phone</div>
                            <a
                              href={`tel:${(settings.phone || '+91 88118 99433').replace(
                                /\s+/g,
                                ''
                              )}`}
                              className="text-[#A1A1AA] hover:text-[#F5F5F5] mt-0.5 font-mono block"
                            >
                              {settings.phone}
                            </a>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Mail className="w-4 h-4 text-[#E50914] mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#F5F5F5]">Email</div>
                            <div className="text-[#A1A1AA] mt-0.5 break-all">{settings.email}</div>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <Clock className="w-4 h-4 text-[#E50914] mt-0.5 shrink-0" />
                          <div>
                            <div className="font-semibold text-[#F5F5F5]">Hours</div>
                            <div className="text-[#A1A1AA] mt-0.5">{settings.opening_hours}</div>
                          </div>
                        </div>
                      </SpotlightCard>

                      <div className="fg-surface-card border border-[#292929] rounded-xl overflow-hidden">
                        <CinematicZoomImage
                          src={BENCH_ZONE_IMG}
                          alt="Fit Garage Chhaygaon free weight bench area"
                          zoomDirection="in"
                          parallax={10}
                          className="h-44 bg-[#101010] border-b border-[#292929]"
                          imgClassName="brightness-[0.82] contrast-[1.06]"
                        >
                          <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent" />
                          <div className="absolute bottom-3 left-4 font-mono text-xs font-semibold text-[#E50914]">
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
                        <div className="px-4 py-3 border-t border-[#292929] flex items-center justify-between text-xs text-[#A1A1AA]">
                          <span className="truncate">{addressText}</span>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#E50914] font-semibold hover:text-[#FF252F] whitespace-nowrap shrink-0 ml-3"
                          >
                            Directions
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </RevealBlock>

                    <RevealBlock
                      delay={0.08}
                      className="lg:col-span-7 fg-surface-card border border-[#292929] rounded-xl p-5 sm:p-8 relative overflow-hidden"
                    >
                      <div
                        aria-hidden="true"
                        className="h-[2px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#E50914]/80 via-[#E50914]/40 to-transparent"
                      />
                      <h2 className="font-display text-2xl font-bold uppercase text-[#F5F5F5] mb-6">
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
                            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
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
                              className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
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
                              className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914] transition-colors"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                              Phone Number
                            </label>
                            <input
                              type="tel"
                              value={contactForm.phone}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, phone: e.target.value })
                              }
                              placeholder="+91 98450 00000"
                              className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914] transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                              Topic
                            </label>
                            <select
                              value={contactForm.subject}
                              onChange={(e) =>
                                setContactForm({ ...contactForm, subject: e.target.value })
                              }
                              className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914] transition-colors"
                            >
                              <option value="Membership Enquiry">Membership Enquiry</option>
                              <option value="Personal Training">Personal Training</option>
                              <option value="Day Pass / Trial">Day Pass / Trial</option>
                              <option value="General Support">General Support</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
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
                            className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914] transition-colors"
                          />
                        </div>
                        <RippleButton
                          type="submit"
                          disabled={submittingContact}
                          className="fg-crimson-gradient-hover w-full sm:w-auto min-h-[46px] px-6 py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg disabled:opacity-60 cursor-pointer justify-center"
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
      <footer className="relative z-10 border-t border-[#292929] bg-[#090909]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <GymLogo size="lg" alt={gymName} />
            <div>
              <div className="font-display text-xl font-bold uppercase tracking-wider text-[#F5F5F5]">
                {gymName}
              </div>
              <p className="text-xs text-[#A1A1AA] mt-1">
                {settings.address} · {settings.opening_hours}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A1A1AA]">
            <button
              type="button"
              onClick={() => handleNav('about')}
              className="py-1.5 hover:text-[#F5F5F5] cursor-pointer transition-colors"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleNav('plans')}
              className="py-1.5 hover:text-[#F5F5F5] cursor-pointer transition-colors"
            >
              Membership Plans
            </button>
            <button
              type="button"
              onClick={() => handleNav('trainers')}
              className="py-1.5 hover:text-[#F5F5F5] cursor-pointer transition-colors"
            >
              Trainers
            </button>
            <button
              type="button"
              onClick={() => handleNav('contact')}
              className="py-1.5 hover:text-[#F5F5F5] cursor-pointer transition-colors"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => handleNav('login')}
              className="py-1.5 hover:text-[#F5F5F5] cursor-pointer transition-colors"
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
          <div className="rounded-xl overflow-hidden bg-[#090909] border border-[#292929] aspect-[9/16] max-h-[75vh] mx-auto">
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
      {/* Facility Photo Lightbox Modal */}
      <Modal
        open={Boolean(activeGalleryPhoto)}
        onClose={() => setActiveGalleryPhoto(null)}
        title={activeGalleryPhoto?.title || 'Fit Garage'}
        subtitle={activeGalleryPhoto?.category || undefined}
        maxWidth="2xl"
      >
        {activeGalleryPhoto && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden bg-[#090909] border border-[#292929]">
              <img
                src={activeGalleryPhoto.image_url}
                alt={activeGalleryPhoto.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain mx-auto"
              />
            </div>
            {activeGalleryPhoto.caption && (
              <p className="text-sm text-[#D4D4D8] leading-relaxed">
                {activeGalleryPhoto.caption}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
