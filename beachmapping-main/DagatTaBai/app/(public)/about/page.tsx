'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  HeartHandshake,
  Search,
  HandHeart,
  User,
  ChevronLeft,
  ChevronRight,
  Compass,
  Sparkles,
  Target,
  Eye,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Play,
  Mail,
  CheckCircle2,
  Waves,
} from 'lucide-react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

interface TeamMember {
  id: number;
  name: string;
  image?: string;
}

const teamMembers: TeamMember[] = [
  {
    id: 1,
    name: 'Karel C. Bugwac',
    image: '/member1.jpg',
  },
  {
    id: 2,
    name: 'Ana Marie Q. Calo',
    image: '/member2.jpg',
  },
  {
    id: 3,
    name: 'Charisse V. Garbo',
    image: '/member3.png',
  },
  {
    id: 4,
    name: 'Patrick James D. Leswe',
    image: '',
  },
  {
    id: 5,
    name: 'Julie Mae G. Matugas',
    image: '/member5.jpg',
  },
  {
    id: 6,
    name: 'Kimberly Claire M. Parot',
    image: '/member6.jpg',
  },
  {
    id: 7,
    name: 'Jessica C. Raganas',
    image: '',
  },
  {
    id: 8,
    name: 'Jamaica Sulla',
    image: '/member8.jpg',
  },
  {
    id: 9,
    name: 'Nathaniel James P. Tiro',
    image: '/member9.jpg',
  },
];

export default function AboutPage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [emailInput, setEmailInput] = useState('');

  const total = teamMembers.length;
  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

  const currentMember = teamMembers[activeIndex];
  const prevMember = teamMembers[prevIndex];
  const nextMember = teamMembers[nextIndex];

  const memberImageClass = (member: TeamMember) =>
    member.id === 1 || member.id === 2 ? 'object-cover object-[center_30%]' : 'object-cover';

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? total - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;

    if (diff > 40) {
      handleNext();
    } else if (diff < -40) {
      handlePrev();
    }
    setTouchStartX(null);
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (emailInput.trim()) {
      setSubscribed(true);
      setEmailInput('');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-black text-slate-900 dark:text-white font-display transition-colors duration-200 overflow-x-hidden">
      
      {/* ============================================================
          1. DARK CINEMATIC HERO BANNER (With breadcrumbs & title)
          ============================================================ */}
      <section className="relative w-full h-[40vh] sm:h-[46vh] lg:h-[50vh] min-h-[300px] flex items-center justify-center overflow-hidden bg-black text-white">
        <Image
          src="/apply.jpg"
          alt="Binongkalan Coastline Aerial"
          fill
          priority
          className="object-cover object-center pointer-events-none opacity-50 dark:opacity-40"
          sizes="100vw"
        />
        {/* Dark Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/85" />

        <div className="relative z-10 text-center px-4 space-y-3 max-w-3xl mx-auto">
          <ScrollReveal direction="up" duration={700}>
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="flex items-center justify-center gap-2 text-xs sm:text-sm font-display tracking-widest uppercase text-white/70">
              <Link href="/" className="hover:text-[#F4BF3E] transition-colors">
                Home
              </Link>
              <span className="text-[#F4BF3E] font-bold">/</span>
              <span className="text-white font-semibold">About Us</span>
            </nav>

            <h1 className="mt-2 font-brand text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold uppercase tracking-tight text-white drop-shadow-md">
              About Us
            </h1>
            <div className="w-14 h-0.5 bg-[#F4BF3E] mx-auto mt-3" />
          </ScrollReveal>
        </div>
      </section>

      {/* ============================================================
          2. SPLIT SECTION 1: Text on Left + Big Photo with Vertical Badge on Right
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-slate-100 dark:border-neutral-900 transition-colors">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          
          {/* Left Text Column */}
          <ScrollReveal direction="up" duration={700}>
            <div className="space-y-6">
              <div>
                <span className="text-xs font-display font-bold tracking-[0.25em] text-[#F4BF3E] uppercase block mb-2">
                  About Dagat Ta Bai
                </span>
                <h2 className="font-brand text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white uppercase tracking-tight leading-tight">
                  Pioneering Coastal Mapping in Catmon, Cebu
                </h2>
              </div>

              {/* Highlight Quote with Vertical Accent Line */}
              <div className="pl-4 border-l-4 border-[#F4BF3E] py-1">
                <p className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200 leading-relaxed italic">
                  Dagat Ta Bai bridges travelers and resort owners with verified shoreline telemetry, accurate cottage rates, and interactive 360° virtual tours.
                </p>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Born out of the desire to make beach travel transparent and hassle-free, our platform maps Barangay Binongkalan’s coastlines with GPS precision. We eliminate misleading social media posts and hidden resort charges by verifying entrance fees, cottage capacities, and live sea tide predictions directly on the ground.
              </p>
            </div>
          </ScrollReveal>

          {/* Right Photo Column with Vertical Badge */}
          <ScrollReveal direction="up" delay={200} duration={700}>
            <div className="relative">
              {/* Vertical Orange/Yellow Badge on the Side */}
              <div className="absolute -left-3 sm:-left-4 top-8 bottom-8 z-20 w-8 sm:w-10 bg-[#F4BF3E] rounded-l-xl flex items-center justify-center shadow-lg">
                <span className="text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-[0.25em] text-black -rotate-90 whitespace-nowrap">
                  Binongkalan Coastal Guide
                </span>
              </div>

              {/* Main Photo Container */}
              <div className="relative w-full h-[360px] sm:h-[440px] md:h-[480px] rounded-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-neutral-800 pl-4 sm:pl-6">
                <Image
                  src="/litebay.jpg"
                  alt="LiteBay Resort Shoreline"
                  fill
                  className="object-cover object-center hover:scale-105 transition-transform duration-700"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-8 right-4 text-white">
                  <p className="text-xs sm:text-sm font-bold font-display uppercase tracking-wider drop-shadow-md">
                    LiteBay Resort Cove
                  </p>
                  <p className="text-[11px] text-white/80 font-mono">
                    Catmon Shoreline • Verified 2026
                  </p>
                </div>
              </div>
            </div>
          </ScrollReveal>

        </div>
      </section>

      {/* ============================================================
          3. FULL-WIDTH CINEMATIC BREAKER BANNER (Centered Quote & Play Icon)
          ============================================================ */}
      <section className="relative w-full py-24 sm:py-32 px-6 sm:px-10 lg:px-20 overflow-hidden bg-black text-white flex items-center justify-center">
        {/* Background Coastline Photo */}
        <Image
          src="/majestique.jpg"
          alt="Majestique View Cliffside"
          fill
          className="object-cover object-center pointer-events-none opacity-40"
          sizes="100vw"
        />
        {/* Dark Vignette Overlay */}
        <div className="absolute inset-0 bg-black/65" />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
          <ScrollReveal direction="up" duration={700}>
            {/* Circular Pulse Explore Icon */}
            <div className="flex justify-center mb-4">
              <Link
                href="/#choose-beach"
                className="w-16 h-16 rounded-full bg-[#F4BF3E] text-black flex items-center justify-center shadow-xl shadow-amber-500/30 hover:scale-110 active:scale-95 transition-all duration-300 group cursor-pointer"
                title="Explore 360° Tours"
              >
                <Compass className="w-8 h-8 text-black group-hover:rotate-45 transition-transform duration-300" />
              </Link>
            </div>

            <h2 className="font-brand text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold uppercase tracking-tight text-white leading-tight drop-shadow-lg max-w-3xl mx-auto">
              Shaping Coastal Discovery, Crafting Memorable Island Getaways
            </h2>
            <p className="text-xs sm:text-sm font-display uppercase tracking-widest text-slate-300 pt-2">
              Barangay Binongkalan, Catmon, Northern Cebu
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* ============================================================
          4. SPLIT SECTION 2: Image on Left + Metrics & Progress on Right
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-slate-100 dark:border-neutral-900 transition-colors">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          
          {/* Left Photo Column */}
          <ScrollReveal direction="up" duration={700}>
            <div className="relative w-full h-[360px] sm:h-[440px] rounded-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-neutral-800">
              <Image
                src="/hinagdan.jpg"
                alt="Hinagdan Beach Rock Formations"
                fill
                className="object-cover object-center hover:scale-105 transition-transform duration-700"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-5 left-5 right-5 text-white flex items-end justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#F4BF3E] text-black font-bold">
                    GPS Mapped
                  </span>
                  <h4 className="mt-1 text-sm font-bold font-display uppercase tracking-wider">
                    Hinagdan Tidal Pools
                  </h4>
                </div>
                <span className="text-xs text-white/90 font-mono">11.0 km from town</span>
              </div>
            </div>
          </ScrollReveal>

          {/* Right Metrics & Progress Column */}
          <ScrollReveal direction="up" delay={200} duration={700}>
            <div className="space-y-6">
              <div>
                <span className="text-xs font-display font-bold tracking-[0.25em] text-[#F4BF3E] uppercase block mb-2">
                  Why Dagat Ta Bai
                </span>
                <h2 className="font-brand text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 dark:text-white uppercase tracking-tight leading-tight">
                  From Hidden Shores To Verified Coastal Adventures
                </h2>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                We believe coastal travel should be authentic, transparent, and respectful of local communities. Every resort on our system is physically inspected, photographed, and verified for road accessibility and accurate cottage prices.
              </p>

              {/* Two Big Statistical Counters */}
              <div className="grid grid-cols-2 gap-6 pt-2 pb-2">
                <div className="border-l-2 border-[#F4BF3E] pl-4">
                  <div className="text-3xl sm:text-4xl font-extrabold text-[#1F3F74] dark:text-[#F4BF3E] font-brand">
                    4+
                  </div>
                  <div className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider mt-1">
                    Verified Resorts
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Active shoreline destinations
                  </p>
                </div>

                <div className="border-l-2 border-[#F4BF3E] pl-4">
                  <div className="text-3xl sm:text-4xl font-extrabold text-[#1F3F74] dark:text-[#F4BF3E] font-brand">
                    100%
                  </div>
                  <div className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider mt-1">
                    On-Site Verified
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    True rates &amp; coordinates
                  </p>
                </div>
              </div>

              {/* Telemetry Progress Meters */}
              <div className="space-y-4 pt-2">
                {/* Meter 1 */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-white">
                    <span>GPS Road &amp; Shoreline Mapping Accuracy</span>
                    <span className="font-mono text-[#1F3F74] dark:text-[#F4BF3E]">98%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                    <div className="h-full bg-[#F4BF3E] rounded-full" style={{ width: '98%' }} />
                  </div>
                </div>

                {/* Meter 2 */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-white">
                    <span>Local Community Verification &amp; Trust</span>
                    <span className="font-mono text-[#1F3F74] dark:text-[#F4BF3E]">100%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                    <div className="h-full bg-[#F4BF3E] rounded-full" style={{ width: '100%' }} />
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

        </div>
      </section>

      {/* ============================================================
          5. WHAT SETS US APART (3 Core Pillars with Visual Cards)
          ============================================================ */}
      <section className="w-full bg-slate-50 dark:bg-black py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-slate-100 dark:border-neutral-900 transition-colors">
        <div className="max-w-6xl mx-auto space-y-12">
          
          <ScrollReveal direction="up" duration={650}>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.25em] text-[#F4BF3E] uppercase block">
                Our Core Principles
              </span>
              <h2 className="font-brand text-2xl sm:text-3xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
                What Sets Us Apart
              </h2>
              <div className="w-12 h-0.5 bg-[#F4BF3E] mx-auto mt-2" />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                Our commitment to honest, credible, and community-driven coastal discovery.
              </p>
            </div>
          </ScrollReveal>

          {/* 3 Pillars Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            
            {/* Pillar 1: Trust Over Trends */}
            <ScrollReveal direction="up" delay={100} duration={600} className="flex flex-col">
              <div className="flex-1 p-6 sm:p-7 rounded-2xl bg-white dark:bg-neutral-950 border border-[#1F3F74]/20 dark:border-[#F4BF3E]/30 hover:border-[#1F3F74] dark:hover:border-[#F4BF3E] transition-all duration-300 shadow-sm hover:shadow-xl hover:-translate-y-1.5 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[#1F3F74]/10 dark:bg-[#F4BF3E]/15 text-[#1F3F74] dark:text-[#F4BF3E] transition-transform duration-300 group-hover:scale-110">
                      <HeartHandshake className="w-6 h-6 stroke-[2]" />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-400 dark:text-neutral-500">
                      01
                    </span>
                  </div>
                  <h3 className="font-brand text-base sm:text-lg font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    Trust Over Trends
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    We put credibility before popularity. Destinations deserve recognition based on what they genuinely offer, not just how viral they become.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-neutral-900 text-[11px] font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider flex items-center gap-1">
                  <span>Credibility First</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

            {/* Pillar 2: More Than a Quick Search */}
            <ScrollReveal direction="up" delay={200} duration={600} className="flex flex-col">
              <div className="flex-1 p-6 sm:p-7 rounded-2xl bg-white dark:bg-neutral-950 border border-[#1F3F74]/20 dark:border-[#F4BF3E]/30 hover:border-[#1F3F74] dark:hover:border-[#F4BF3E] transition-all duration-300 shadow-sm hover:shadow-xl hover:-translate-y-1.5 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[#1F3F74]/10 dark:bg-[#F4BF3E]/15 text-[#1F3F74] dark:text-[#F4BF3E] transition-transform duration-300 group-hover:scale-110">
                      <Search className="w-6 h-6 stroke-[2]" />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-400 dark:text-neutral-500">
                      02
                    </span>
                  </div>
                  <h3 className="font-brand text-base sm:text-lg font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    More Than a Quick Search
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Travel decisions deserve more than scattered posts and random recommendations. We bring meaningful destination information together to help people make informed choices.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-neutral-900 text-[11px] font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider flex items-center gap-1">
                  <span>Unified Intelligence</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

            {/* Pillar 3: Shared Growth, Shared Value */}
            <ScrollReveal direction="up" delay={300} duration={600} className="flex flex-col">
              <div className="flex-1 p-6 sm:p-7 rounded-2xl bg-white dark:bg-neutral-950 border border-[#1F3F74]/20 dark:border-[#F4BF3E]/30 hover:border-[#1F3F74] dark:hover:border-[#F4BF3E] transition-all duration-300 shadow-sm hover:shadow-xl hover:-translate-y-1.5 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[#1F3F74]/10 dark:bg-[#F4BF3E]/15 text-[#1F3F74] dark:text-[#F4BF3E] transition-transform duration-300 group-hover:scale-110">
                      <HandHeart className="w-6 h-6 stroke-[2]" />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-400 dark:text-neutral-500">
                      03
                    </span>
                  </div>
                  <h3 className="font-brand text-base sm:text-lg font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    Shared Growth, Shared Value
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    We believe tourism should benefit everyone, creating opportunities for local establishments while making coastal destinations more accessible to visitors.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-neutral-900 text-[11px] font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider flex items-center gap-1">
                  <span>Community Impact</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

          </div>

        </div>
      </section>

      {/* ============================================================
          MEET OUR TEAM (Stage with Photos & Touch Swipe)
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black py-16 sm:py-24 px-6 sm:px-10 lg:px-20 relative overflow-hidden transition-colors border-b border-slate-100 dark:border-neutral-900">
        <div className="max-w-5xl mx-auto space-y-10">
          
          <ScrollReveal direction="up" duration={650}>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.25em] text-[#F4BF3E] uppercase block">
                The Minds Behind The Platform
              </span>
              <h2 className="font-brand text-2xl sm:text-3xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
                Meet Our Team
              </h2>
              <div className="w-12 h-0.5 bg-[#F4BF3E] mx-auto mt-2" />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Developers and researchers dedicated to preserving and featuring Binongkalan&apos;s coastline.
              </p>
            </div>
          </ScrollReveal>

          {/* Frameless 3-Member Stage */}
          <div className="w-full">
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative mx-auto flex min-h-36 w-full max-w-2xl select-none items-center justify-center touch-pan-y py-4 sm:min-h-48 sm:max-w-3xl"
            >

              {/* 1. LEFT SIDE PROFILE */}
              <div
                onClick={handlePrev}
                className="group absolute left-0 top-1/2 z-10 flex w-[72px] -translate-y-1/2 cursor-pointer flex-col items-center justify-center px-0.5 text-center opacity-50 transition-opacity duration-300 hover:opacity-90 sm:left-4 sm:w-28"
                title={prevMember.name}
              >
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-full border-2 border-slate-300 dark:border-neutral-700 bg-white/10 shadow-lg transition-colors group-hover:border-slate-400 dark:group-hover:border-neutral-500 sm:h-24 sm:w-24">
                  {prevMember.image ? (
                    <Image src={prevMember.image} alt={prevMember.name} fill sizes="96px" unoptimized className={memberImageClass(prevMember)} />
                  ) : (
                    <User className="h-full w-full p-3 stroke-[1.6] text-slate-500 dark:text-neutral-400 sm:p-5" />
                  )}
                </div>
                <span className="mt-2.5 block w-full truncate text-[10px] font-medium text-slate-600 dark:text-neutral-400 sm:text-xs">
                  {prevMember.name}
                </span>
              </div>

              {/* 2. CENTER ACTIVE PROFILE (Clean border, NO yellow outline) */}
              <div className="relative z-20 flex w-28 flex-shrink-0 flex-col items-center px-0 text-center sm:w-40">
                <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-full border-4 border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl sm:h-36 sm:w-36">
                  {currentMember.image ? (
                    <Image src={currentMember.image} alt={currentMember.name} fill sizes="144px" unoptimized className={memberImageClass(currentMember)} />
                  ) : (
                    <User className="h-full w-full p-6 stroke-[1.6] text-slate-700 dark:text-neutral-300 sm:p-9" />
                  )}
                </div>
              </div>

              {/* 3. RIGHT SIDE PROFILE */}
              <div
                onClick={handleNext}
                className="group absolute right-0 top-1/2 z-10 flex w-[72px] -translate-y-1/2 cursor-pointer flex-col items-center justify-center px-0.5 text-center opacity-50 transition-opacity duration-300 hover:opacity-90 sm:right-4 sm:w-28"
                title={nextMember.name}
              >
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-full border-2 border-slate-300 dark:border-neutral-700 bg-white/10 shadow-lg transition-colors group-hover:border-slate-400 dark:group-hover:border-neutral-500 sm:h-24 sm:w-24">
                  {nextMember.image ? (
                    <Image src={nextMember.image} alt={nextMember.name} fill sizes="96px" unoptimized className={memberImageClass(nextMember)} />
                  ) : (
                    <User className="h-full w-full p-3 stroke-[1.6] text-slate-500 dark:text-neutral-400 sm:p-5" />
                  )}
                </div>
                <span className="mt-2.5 block w-full truncate text-[10px] font-medium text-slate-600 dark:text-neutral-400 sm:text-xs">
                  {nextMember.name}
                </span>
              </div>

            </div>

            {/* Active Member Name & Counter */}
            <div className="text-center mt-3 sm:mt-5 space-y-1">
              <p
                aria-live="polite"
                className="font-brand text-sm sm:text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider"
              >
                {currentMember.name}
              </p>
              <span className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 font-semibold">
                Member {activeIndex + 1} of {total}
              </span>
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-center gap-5 mt-6">
              <button
                type="button"
                onClick={handlePrev}
                className="w-10 h-10 rounded-full bg-white dark:bg-neutral-900 hover:bg-slate-200 dark:hover:bg-neutral-800 text-slate-800 dark:text-white flex items-center justify-center transition-all shadow-md cursor-pointer border border-slate-200 dark:border-neutral-800"
                title="Previous Member"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="w-10 h-10 rounded-full bg-white dark:bg-neutral-900 hover:bg-slate-200 dark:hover:bg-neutral-800 text-slate-800 dark:text-white flex items-center justify-center transition-all shadow-md cursor-pointer border border-slate-200 dark:border-neutral-800"
                title="Next Member"
              >
                <ChevronRight className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          </div>

        </div>
      </section>

      {/* ============================================================
          CALL TO ACTION: Have more questions about us or other inquiries
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black py-16 sm:py-20 px-6 sm:px-10 lg:px-20 text-center border-t border-slate-100 dark:border-neutral-900 transition-colors">
        <div className="max-w-2xl mx-auto space-y-4">
          <ScrollReveal direction="up" duration={600}>
            <h2 className="font-brand text-xl sm:text-2xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
              Have more questions about us or other inquiries?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
              Feel free to reach out to our team. We are always here to assist you with information and beach recommendations.
            </p>
            <div className="pt-4 flex justify-center">
              <Link
                href="/contact"
                className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#F4BF3E] hover:bg-[#e0a92e] text-black font-display font-semibold text-xs sm:text-sm uppercase tracking-wider transition-all shadow-md hover:shadow-lg cursor-pointer"
              >
                Contact Us
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

    </div>
  );
}
