import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { LinkButton } from '../components/Button';
import { EditorialImage } from '../components/EditorialImage';
import { FeaturedSlang } from '../components/FeaturedSlang';
import { SlangCard } from '../components/SlangCard';
import { HandUnderline, StarburstSticker, TapeLabelSticker } from '../components/Stickers';
import { useSlang } from '../context/SlangContext';
import { HERO_EDITORIAL_IMAGE } from '../data/seedData';
import { filterAndSortSlang } from '../lib/slangLogic';

export function HomePage() {
  const { entries } = useSlang();

  const trendingEntries = useMemo(
    () => filterAndSortSlang(entries, { sort: 'trending' }),
    [entries]
  );

  const featuredEntry = useMemo(
    () => trendingEntries.find((e) => e.slug === 'delulu') ?? trendingEntries[0],
    [trendingEntries]
  );

  const secondaryTrending = useMemo(
    () => trendingEntries.filter((e) => e.id !== featuredEntry?.id).slice(0, 5),
    [trendingEntries, featuredEntry]
  );

  const freshDrops = useMemo(
    () => filterAndSortSlang(entries, { sort: 'newest' }).slice(0, 6),
    [entries]
  );

  return (
    <div>
      {/* HERO SECTION — Fluorescent yellow editorial split-screen with overlapping oversized typography */}
      <section className="relative overflow-x-clip border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#101010]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Editorial Typography Column */}
            <div className="lg:col-span-6 relative z-20">
              <p className="text-xs sm:text-sm font-bold tracking-[0.14em] uppercase text-[#080808]/75 dark:text-[#F1F56A] mb-5">
                Issue 04 / Living Internet Lexicon
              </p>

              {/* Clean, balanced 3-line editorial display headline */}
              <h1 className="font-display text-[2.45rem] sm:text-[3.75rem] lg:text-[3.9rem] xl:text-[4.5rem] leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF]">
                <span className="block">THE INTERNET</span>
                <span className="block">HAS A NEW</span>
                <span className="inline-block relative">
                  LANGUAGE.
                  <span className="block mt-1 w-full">
                    <HandUnderline color="#E95B9C" />
                  </span>
                </span>
              </h1>

              <p className="mt-6 max-w-md text-base sm:text-lg leading-relaxed font-medium text-[#080808]/85 dark:text-[#F8F7EF]/85">
                Discover the words shaping internet culture. Create your own. Let the community
                decide.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <LinkButton to="/explore" variant="primary" size="lg">
                  EXPLORE SLANG
                </LinkButton>

                <Link
                  to="/submit"
                  className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold tracking-wide text-[#080808] dark:text-[#F1F56A] underline decoration-2 underline-offset-8 hover:decoration-[#E95B9C] transition-colors whitespace-nowrap py-2"
                >
                  DROP YOUR WORD
                  <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                </Link>
              </div>
            </div>

            {/* Right Large Editorial Photography Column */}
            <div className="lg:col-span-6 relative z-10">
              <div className="relative border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] editorial-shadow">
                <EditorialImage
                  src={HERO_EDITORIAL_IMAGE}
                  alt="Diverse young friends laughing together on a sunlit rooftop in bold streetwear"
                  fallbackLabel="slangur."
                  accent="blue"
                  className="aspect-[4/3] w-full"
                />

                {/* Playful restrained editorial stickers around the photo perimeter */}
                <StarburstSticker
                  label="YOU COIN IT"
                  bgColor="#E95B9C"
                  textColor="#080808"
                  className="absolute -top-8 -right-2 sm:-top-10 sm:-right-6 z-20"
                />

                <TapeLabelSticker
                  label="RAISE OR DRAG"
                  bgColor="#8CCBFA"
                  className="absolute -bottom-4 left-4 sm:left-6 z-20 rotate-1"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TRENDING SECTION — Asymmetric editorial spread */}
      <section className="bg-[#F8F7EF] dark:bg-[#1C1C1C] border-b-2 border-[#080808] dark:border-[#F8F7EF]/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#080808]/60 dark:text-[#F1F56A]">
                01. Trending Now
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl lg:text-[3.35rem] leading-[0.96] tracking-tight text-[#080808] dark:text-[#F8F7EF] [text-wrap:balance]">
                WORDS EVERYONE’S TALKING ABOUT.
              </h2>
              <div className="mt-2 w-44">
                <HandUnderline color="#E95B9C" />
              </div>
            </div>

            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#080808] dark:text-[#F1F56A] underline decoration-2 underline-offset-4 hover:decoration-[#E95B9C] whitespace-nowrap self-start sm:self-end"
            >
              See all trending
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Lead oversized featured slang */}
            {featuredEntry && (
              <div className="lg:col-span-6 flex">
                <FeaturedSlang entry={featuredEntry} />
              </div>
            )}

            {/* Right column editorial stack of 2 high-impact cards */}
            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-7">
              {secondaryTrending.slice(0, 2).map((entry) => (
                <SlangCard
                  key={entry.id}
                  entry={entry}
                  variant={entry.imageUrl ? 'wide' : 'standard'}
                  showImage={Boolean(entry.imageUrl)}
                  showExample={!entry.imageUrl}
                />
              ))}
            </div>
          </div>

          {/* Second trending row — 3 crisp cards */}
          <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-7">
            {secondaryTrending.slice(2, 5).map((entry) => (
              <SlangCard key={entry.id} entry={entry} />
            ))}
          </div>
        </div>
      </section>

      {/* FRESH DROPS SECTION */}
      <section className="bg-[#FFFFFF] dark:bg-[#101010] border-b-2 border-[#080808] dark:border-[#F8F7EF]/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#080808]/60 dark:text-[#8CCBFA]">
                02. Fresh Drops
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl lg:text-[3.35rem] leading-[0.96] tracking-tight text-[#080808] dark:text-[#F8F7EF] [text-wrap:balance]">
                FRESH OFF THE INTERNET.
              </h2>
            </div>

            <Link
              to="/explore?sort=newest"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#080808] dark:text-[#F1F56A] underline decoration-2 underline-offset-4 hover:decoration-[#8CCBFA] whitespace-nowrap self-start sm:self-end"
            >
              Browse newest drops
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {freshDrops.map((entry) => (
              <SlangCard key={entry.id} entry={entry} />
            ))}
          </div>
        </div>
      </section>

      {/* COMMUNITY CTA SECTION — Large fluorescent yellow editorial spread */}
      <section className="bg-[#F1F56A] text-[#080808]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#080808]/70">
                03. Open Submission Desk
              </p>
              <h2 className="mt-3 font-display text-4xl sm:text-6xl lg:text-[4.5rem] leading-[0.94] tracking-[-0.03em] text-[#080808] [text-wrap:balance]">
                YOU HAVE A WORD FOR THAT.
              </h2>
              <p className="mt-5 max-w-xl text-base sm:text-xl font-medium leading-relaxed text-[#080808]/85">
                Don’t keep it to yourself. Give your slang a place on the internet.
              </p>
            </div>

            <div className="lg:col-span-4 lg:flex lg:justify-end">
              <Link
                to="/submit"
                className="inline-flex items-center justify-center gap-2 bg-[#080808] text-[#FFFFFF] border-2 border-[#080808] px-8 py-4 text-sm sm:text-base font-bold tracking-wide whitespace-nowrap rounded-[2px] hover:bg-[#E95B9C] hover:text-[#080808] transition-colors duration-150 active:translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808]"
              >
                CREATE YOUR SLANG +
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
