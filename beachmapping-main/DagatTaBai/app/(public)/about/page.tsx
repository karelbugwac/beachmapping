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
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200 overflow-x-hidden">
      
      {/* Hero banner */}
      <section className="relative w-full h-[40vh] sm:h-[46vh] lg:h-[50vh] min-h-[300px] flex items-center justify-center overflow-hidden bg-neutral-900 text-white">
        <Image
          src="/apply.jpg"
          alt="Binongkalan Coastline Aerial"
          fill
          priority
          quality={100}
          className="object-cover object-center pointer-events-none opacity-55"
          sizes="(max-width: 767px) 200vw, 100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80" />

        <div className="relative z-10 text-center px-4 space-y-3 max-w-3xl mx-auto">
          <ScrollReveal direction="up" duration={700}>
            <nav aria-label="Breadcrumb" className="flex items-center justify-center gap-2 text-xs sm:text-sm tracking-widest uppercase text-white/75">
              <Link href="/" className="hover:text-white transition-colors">
                Home
              </Link>
              <span className="text-white/60 font-bold">/</span>
              <span className="text-white font-semibold">About Us</span>
            </nav>

            <h1 className="mt-2 ui-page-title !text-white uppercase tracking-tight drop-shadow-md">
              About Us
            </h1>
            <div className="w-14 h-0.5 bg-white/70 mx-auto mt-3" />
          </ScrollReveal>
        </div>
      </section>

      {/* Split section: text and photo */}
      <section className="w-full bg-[var(--color-bg)] py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-[var(--color-border)] transition-colors">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          
          <ScrollReveal direction="up" duration={700}>
            <div className="space-y-6">
              <div>
                <span className="text-xs font-semibold tracking-[0.2em] text-[var(--color-text-secondary)] uppercase block mb-2">
                  About Dagat Ta Bai
                </span>
                <h2 className="ui-section-title uppercase tracking-tight">
                  Pioneering Coastal Mapping in Binongkalan, Catmon, Cebu
                </h2>
              </div>

              <div className="pl-4 border-l-4 border-[var(--color-border)] py-1">
                <p className="text-sm sm:text-base font-semibold text-[var(--color-title)] leading-relaxed italic text-justify">
                  Dagat Ta Bai bridges travelers and resort owners with verified shoreline telemetry, accurate cottage rates, and interactive 360° virtual tours.
                </p>
              </div>

              <p className="ui-body text-[var(--color-text-secondary)] text-justify">
                Born out of the desire to make beach travel transparent and hassle-free, our platform maps Barangay Binongkalan’s coastlines with GPS precision. We eliminate misleading social media posts and hidden resort charges by verifying entrance fees, cottage capacities, and live sea tide predictions directly on the ground.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="up" delay={200} duration={700}>
            <div className="relative">
              <div className="relative w-full h-[360px] sm:h-[440px] md:h-[480px] rounded-2xl overflow-hidden shadow-xl border border-[var(--color-border)]">
                <Image
                  src="/litebay.jpg"
                  alt="LiteBay Resort Shoreline"
                  fill
                  quality={100}
                  className="object-cover object-center md:hover:scale-105 transition-transform duration-700"
                  sizes="(max-width: 767px) 160vw, (max-width: 1024px) 100vw, 50vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-5 left-6 right-4 text-white">
                  <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider drop-shadow-md">
                    LiteBay Resort Cove
                  </p>
                  <p className="text-xs text-white/85 font-mono">
                    Binongkalan, Catmon Shoreline • Verified 2026
                  </p>
                </div>
              </div>
            </div>
          </ScrollReveal>

        </div>
      </section>

      {/* Quote banner */}
      <section className="relative w-full py-24 sm:py-32 px-6 sm:px-10 lg:px-20 overflow-hidden bg-neutral-900 text-white flex items-center justify-center">
        <Image
          src="/majestique.jpg"
          alt="Majestique View Cliffside"
          fill
          quality={100}
          className="object-cover object-center pointer-events-none opacity-45"
          sizes="(max-width: 767px) 180vw, 100vw"
        />
        <div className="absolute inset-0 bg-black/65" />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6">
          <ScrollReveal direction="up" duration={700}>
            <div className="flex justify-center mb-4">
              <Link
                href="/#choose-beach"
                className="w-16 h-16 rounded-full border-2 border-white/80 bg-black/30 hover:bg-white/15 text-white flex items-center justify-center shadow-xl transition-all duration-300 group cursor-pointer"
                title="Explore 360° Tours"
                aria-label="Explore 360° Tours"
              >
                <Compass className="w-8 h-8 group-hover:rotate-45 transition-transform duration-300" />
              </Link>
            </div>

            <h2 className="ui-section-title !text-white uppercase tracking-tight drop-shadow-lg max-w-3xl mx-auto">
              Shaping Coastal Discovery, Crafting Memorable Island Getaways
            </h2>
            <p className="text-xs sm:text-sm uppercase tracking-widest text-white/80 pt-2">
              Barangay Binongkalan, Catmon, Northern Cebu
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* Split section: image and metrics */}
      <section className="w-full bg-[var(--color-bg)] py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-[var(--color-border)] transition-colors">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          
          <ScrollReveal direction="up" duration={700}>
            <div className="relative w-full h-[360px] sm:h-[440px] rounded-2xl overflow-hidden shadow-xl border border-[var(--color-border)]">
              <Image
                src="/hinagdan.jpg"
                alt="Hinagdan Beach Rock Formations"
                fill
                quality={100}
                className="object-cover object-center md:hover:scale-105 transition-transform duration-700"
                sizes="(max-width: 767px) 160vw, (max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-5 left-5 right-5 text-white flex items-end justify-between">
                <div>
                  <span className="text-xs font-mono uppercase px-2.5 py-0.5 rounded bg-black/75 border border-white/25 text-white font-semibold">
                    GPS Mapped
                  </span>
                  <h4 className="mt-1.5 text-sm font-semibold uppercase tracking-wider">
                    Hinagdan Tidal Pools
                  </h4>
                </div>
                <span className="text-xs text-white/90 font-mono">11.0 km from town</span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="up" delay={200} duration={700}>
            <div className="space-y-6">
              <div>
                <span className="text-xs font-semibold tracking-[0.2em] text-[var(--color-text-secondary)] uppercase block mb-2">
                  Why Dagat Ta Bai
                </span>
                <h2 className="ui-section-title uppercase tracking-tight">
                  From Hidden Shores To Verified Coastal Adventures
                </h2>
              </div>

              <p className="ui-body text-[var(--color-text-secondary)] text-justify">
                We believe coastal travel should be authentic, transparent, and respectful of local communities. Every resort on our system is physically inspected, photographed, and verified for road accessibility and accurate cottage prices.
              </p>

              {/* Two Statistical Counters */}
              <div className="grid grid-cols-2 gap-6 pt-2 pb-2">
                <div className="border-l-2 border-[var(--color-border)] pl-4">
                  <div className="text-3xl sm:text-4xl font-bold text-[var(--color-title)]">
                    4+
                  </div>
                  <div className="text-xs font-semibold text-[var(--color-title)] uppercase tracking-wider mt-1">
                    Verified Resorts
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                    Active shoreline destinations
                  </p>
                </div>

                <div className="border-l-2 border-[var(--color-border)] pl-4">
                  <div className="text-3xl sm:text-4xl font-bold text-[var(--color-title)]">
                    100%
                  </div>
                  <div className="text-xs font-semibold text-[var(--color-title)] uppercase tracking-wider mt-1">
                    On-Site Verified
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                    True rates &amp; coordinates
                  </p>
                </div>
              </div>

              {/* Telemetry Progress Meters */}
              <div className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-[var(--color-title)]">
                    <span>GPS Road &amp; Shoreline Mapping Accuracy</span>
                    <span className="font-mono">98%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div className="h-full bg-[#144679] dark:bg-[#EDEBE6] rounded-full" style={{ width: '98%' }} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-[var(--color-title)]">
                    <span>Local Community Verification &amp; Trust</span>
                    <span className="font-mono">100%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div className="h-full bg-[#144679] dark:bg-[#EDEBE6] rounded-full" style={{ width: '100%' }} />
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

        </div>
      </section>

      {/* What sets us apart */}
      <section className="w-full bg-[var(--color-surface)] py-16 sm:py-24 px-6 sm:px-10 lg:px-20 border-b border-[var(--color-border)] transition-colors">
        <div className="max-w-6xl mx-auto space-y-12">
          
          <ScrollReveal direction="up" duration={650}>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-xs font-semibold tracking-[0.2em] text-[var(--color-text-secondary)] uppercase block">
                Our Core Principles
              </span>
              <h2 className="ui-section-title uppercase tracking-tight">
                What Sets Us Apart
              </h2>
              <div className="w-12 h-0.5 bg-[var(--color-border)] mx-auto mt-2" />
              <p className="ui-body text-[var(--color-text-secondary)] max-w-lg mx-auto">
                Our commitment to honest, credible, and community-driven coastal discovery.
              </p>
            </div>
          </ScrollReveal>

          {/* 3 Pillars Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            
            <ScrollReveal direction="up" delay={100} duration={600} className="flex flex-col">
              <div className="ui-card flex-1 p-6 sm:p-7 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-secondary)]">
                      01
                    </span>
                  </div>
                  <h3 className="ui-card-title uppercase tracking-wide">
                    Trust Over Trends
                  </h3>
                  <p className="ui-card-body text-[var(--color-text-secondary)] text-justify">
                    We put credibility before popularity. Destinations deserve recognition based on what they genuinely offer, not just how viral they become.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[var(--color-border)] text-xs font-semibold text-[var(--color-title)] uppercase tracking-wider flex items-center gap-1">
                  <span>Credibility First</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={200} duration={600} className="flex flex-col">
              <div className="ui-card flex-1 p-6 sm:p-7 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
                      <Search className="w-6 h-6" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-secondary)]">
                      02
                    </span>
                  </div>
                  <h3 className="ui-card-title uppercase tracking-wide">
                    More Than a Quick Search
                  </h3>
                  <p className="ui-card-body text-[var(--color-text-secondary)] text-justify">
                    Travel decisions deserve more than scattered posts and random recommendations. We bring meaningful destination information together to help people make informed choices.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[var(--color-border)] text-xs font-semibold text-[var(--color-title)] uppercase tracking-wider flex items-center gap-1">
                  <span>Unified Intelligence</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={300} duration={600} className="flex flex-col">
              <div className="ui-card flex-1 p-6 sm:p-7 flex flex-col justify-between group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
                      <HandHeart className="w-6 h-6" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-secondary)]">
                      03
                    </span>
                  </div>
                  <h3 className="ui-card-title uppercase tracking-wide">
                    Shared Growth, Shared Value
                  </h3>
                  <p className="ui-card-body text-[var(--color-text-secondary)] text-justify">
                    We believe tourism should benefit everyone, creating opportunities for local establishments while making coastal destinations more accessible to visitors.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[var(--color-border)] text-xs font-semibold text-[var(--color-title)] uppercase tracking-wider flex items-center gap-1">
                  <span>Community Impact</span>
                  <span>&rarr;</span>
                </div>
              </div>
            </ScrollReveal>

          </div>

        </div>
      </section>

      {/* Team section */}
      <section className="w-full bg-[var(--color-bg)] py-16 sm:py-24 px-6 sm:px-10 lg:px-20 relative overflow-hidden transition-colors border-b border-[var(--color-border)]">
        <div className="max-w-5xl mx-auto space-y-10">
          
          <ScrollReveal direction="up" duration={650}>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-xs font-semibold tracking-[0.2em] text-[var(--color-text-secondary)] uppercase block">
                The Minds Behind The Platform
              </span>
              <h2 className="ui-section-title uppercase tracking-tight">
                Meet Our Team
              </h2>
              <div className="w-12 h-0.5 bg-[var(--color-border)] mx-auto mt-2" />
              <p className="ui-body text-[var(--color-text-secondary)]">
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
                className="group absolute left-0 top-1/2 z-10 flex w-[72px] -translate-y-1/2 cursor-pointer flex-col items-center justify-center px-0.5 text-center opacity-55 transition-opacity duration-300 hover:opacity-90 sm:left-4 sm:w-28"
                title={prevMember.name}
              >
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-full border-2 border-[var(--color-border)] bg-[var(--color-surface)] shadow-md sm:h-24 sm:w-24">
                  {prevMember.image ? (
                    <Image src={prevMember.image} alt={prevMember.name} fill sizes="96px" unoptimized className={memberImageClass(prevMember)} />
                  ) : (
                    <User className="h-full w-full p-3 stroke-[1.6] text-[var(--color-text-secondary)] sm:p-5" />
                  )}
                </div>
                <span className="mt-2.5 block w-full truncate text-xs font-medium text-[var(--color-text-secondary)]">
                  {prevMember.name}
                </span>
              </div>

              {/* 2. CENTER ACTIVE PROFILE */}
              <div className="relative z-20 flex w-28 flex-shrink-0 flex-col items-center px-0 text-center sm:w-40">
                <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-full border-4 border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl sm:h-36 sm:w-36">
                  {currentMember.image ? (
                    <Image src={currentMember.image} alt={currentMember.name} fill sizes="144px" unoptimized className={memberImageClass(currentMember)} />
                  ) : (
                    <User className="h-full w-full p-6 stroke-[1.6] text-[var(--color-text-secondary)] sm:p-9" />
                  )}
                </div>
              </div>

              {/* 3. RIGHT SIDE PROFILE */}
              <div
                onClick={handleNext}
                className="group absolute right-0 top-1/2 z-10 flex w-[72px] -translate-y-1/2 cursor-pointer flex-col items-center justify-center px-0.5 text-center opacity-55 transition-opacity duration-300 hover:opacity-90 sm:right-4 sm:w-28"
                title={nextMember.name}
              >
                <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-full border-2 border-[var(--color-border)] bg-[var(--color-surface)] shadow-md sm:h-24 sm:w-24">
                  {nextMember.image ? (
                    <Image src={nextMember.image} alt={nextMember.name} fill sizes="96px" unoptimized className={memberImageClass(nextMember)} />
                  ) : (
                    <User className="h-full w-full p-3 stroke-[1.6] text-[var(--color-text-secondary)] sm:p-5" />
                  )}
                </div>
                <span className="mt-2.5 block w-full truncate text-xs font-medium text-[var(--color-text-secondary)]">
                  {nextMember.name}
                </span>
              </div>

            </div>

            {/* Active Member Name */}
            <div className="text-center mt-3 sm:mt-5">
              <p
                aria-live="polite"
                className="text-sm sm:text-base font-bold text-[var(--color-title)] uppercase tracking-wider"
              >
                {currentMember.name}
              </p>
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-center gap-4 mt-6">
              <button
                type="button"
                onClick={handlePrev}
                className="btn-secondary rounded-full !p-0 !w-11 !h-11"
                title="Previous Member"
                aria-label="Previous Member"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="btn-secondary rounded-full !p-0 !w-11 !h-11"
                title="Next Member"
                aria-label="Next Member"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

        </div>
      </section>

      {/* Contact call to action */}
      <section className="w-full bg-[var(--color-bg)] py-16 sm:py-20 px-6 sm:px-10 lg:px-20 text-center transition-colors">
        <div className="max-w-2xl mx-auto space-y-4">
          <ScrollReveal direction="up" duration={600}>
            <h2 className="ui-section-title uppercase tracking-tight">
              Have more questions about us or other inquiries?
            </h2>
            <p className="ui-body text-[var(--color-text-secondary)] max-w-lg mx-auto">
              Feel free to reach out to our team. We are always here to assist you with information and beach recommendations.
            </p>
            <div className="pt-4 flex justify-center">
              <Link
                href="/contact"
                className="btn-primary rounded-full !px-8"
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
