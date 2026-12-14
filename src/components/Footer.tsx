import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EditorialModal } from './EditorialModal';

type InfoDocKey = 'about' | 'guidelines' | 'privacy' | 'terms' | 'contact' | null;

const INFO_DOCS: Record<
  Exclude<InfoDocKey, null>,
  { title: string; subtitle: string; sections: { heading: string; body: string }[] }
> = {
  about: {
    title: 'ABOUT SLANGUR.',
    subtitle: 'An independent youth-culture publication powered by living internet language.',
    sections: [
      {
        heading: 'Why we exist',
        body: 'Language moves faster than traditional dictionaries can print. Slangur documents expressions as they happen — straight from group chats, gaming lobbies, campus halls, and timelines.',
      },
      {
        heading: 'Community-first editorial voice',
        body: 'Anyone with a Slangur handle can publish a new term live and let community raises and drags decide what rises to the front page. We treat modern slang with the same typographic craft as an independent print magazine.',
      },
    ],
  },
  guidelines: {
    title: 'COMMUNITY GUIDELINES.',
    subtitle: 'Keep the language inventive, sharp, and welcoming.',
    sections: [
      {
        heading: '01. Define the word, not a target',
        body: 'Submissions targeting private individuals, containing hate speech, slurs, harassment, or doxxing are not allowed and can be reported from any slang detail page.',
      },
      {
        heading: '02. Avoid duplicate entries',
        body: 'Before dropping a phrase, search Explore first. If the word already exists, raise or drag it instead of cloning an identical entry.',
      },
      {
        heading: '03. Keep media clean and original',
        body: 'You may attach one optional image per slang entry to illustrate its vibe. Keep imagery appropriate for a broad youth-culture readership.',
      },
    ],
  },
  privacy: {
    title: 'PRIVACY POLICY.',
    subtitle: 'Transparent data practices for our community platform.',
    sections: [
      {
        heading: 'Account & cloud storage',
        body: 'Slangur uses Google Sign-In for authentication and stores your @username, submitted words, raises, drags, and reports securely in Cloud Firestore. Your theme preference stays locally in your browser.',
      },
      {
        heading: 'Profile visibility control',
        body: 'You can switch your profile between Public and Private anytime from your Profile page.',
      },
    ],
  },
  terms: {
    title: 'TERMS OF USE.',
    subtitle: 'Plain-language rules for using Slangur.',
    sections: [
      {
        heading: 'Your submissions',
        body: 'You retain responsibility for the terms, definitions, examples, and images you publish. By submitting slang publicly, you grant Slangur permission to display it across Explore and community feeds.',
      },
      {
        heading: 'Moderation',
        body: 'Community reports help flag spam, duplicates, and guideline violations for review.',
      },
    ],
  },
  contact: {
    title: 'CONTACT THE DESK.',
    subtitle: 'Editorial pitches, cultural dispatches, or moderation questions.',
    sections: [
      {
        heading: 'Editorial & culture desk',
        body: 'Reach our editors at desk@slangur.press for zine collaborations, campus slang features, and contributor spotlights.',
      },
      {
        heading: 'Trust & safety',
        body: 'Flag specific entries using the Report button on any slang page, or email safety@slangur.press.',
      },
    ],
  },
};

export function Footer() {
  const [activeDoc, setActiveDoc] = useState<InfoDocKey>(null);

  const openDoc = (key: Exclude<InfoDocKey, null>) => setActiveDoc(key);

  return (
    <footer className="border-t-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#080808] text-[#F8F7EF] dark:bg-[#101010]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 pb-12 border-b border-[#F8F7EF]/15">
          <div className="md:col-span-5">
            <Link
              to="/"
              className="font-display text-4xl sm:text-5xl tracking-[-0.04em] text-[#F1F56A] inline-block"
            >
              slangur.
            </Link>
            <p className="mt-4 max-w-sm text-sm sm:text-base leading-relaxed text-[#F8F7EF]/75">
              The internet has a new language. And you’re making it.
            </p>
            <p className="mt-4 font-mono text-xs font-bold uppercase tracking-[0.16em] text-[#F8F7EF]/70">
              A <span className="text-[#F1F56A]">BATCH-X</span> Platform
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F8F7EF]/50">
              Platform
            </p>
            <ul className="space-y-2.5 text-sm font-medium">
              <li>
                <Link to="/" className="hover:text-[#F1F56A] transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/explore" className="hover:text-[#F1F56A] transition-colors">
                  Explore Slang
                </Link>
              </li>
              <li>
                <Link to="/leaderboard" className="hover:text-[#F1F56A] transition-colors">
                  Leaderboard
                </Link>
              </li>
              <li>
                <Link to="/submit" className="hover:text-[#F1F56A] transition-colors">
                  Submit a Word
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-[#F1F56A] transition-colors">
                  Your Profile
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F8F7EF]/50">
              Publication
            </p>
            <ul className="space-y-2.5 text-sm font-medium">
              <li>
                <button
                  type="button"
                  onClick={() => openDoc('about')}
                  className="hover:text-[#F1F56A] transition-colors cursor-pointer"
                >
                  About Slangur
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openDoc('guidelines')}
                  className="hover:text-[#F1F56A] transition-colors cursor-pointer"
                >
                  Community Guidelines
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openDoc('privacy')}
                  className="hover:text-[#F1F56A] transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openDoc('terms')}
                  className="hover:text-[#F1F56A] transition-colors cursor-pointer"
                >
                  Terms
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openDoc('contact')}
                  className="hover:text-[#F1F56A] transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F8F7EF]/50">
              Social
            </p>
            <ul className="space-y-2.5 text-sm font-medium">
              <li>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#E95B9C] transition-colors"
                >
                  Instagram
                </a>
              </li>
              <li>
                <a
                  href="https://tiktok.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#8CCBFA] transition-colors"
                >
                  TikTok
                </a>
              </li>
              <li>
                <a
                  href="https://x.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#A6DDAA] transition-colors"
                >
                  X / Twitter
                </a>
              </li>
              <li>
                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#F1F56A] transition-colors"
                >
                  YouTube
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-[#F8F7EF]/55">
          <p>
            © {new Date().getFullYear()} slangur. by{' '}
            <span className="font-display tracking-wide text-[#F1F56A]">BATCH-X</span>. Independent
            internet language archive.
          </p>
          <p className="font-medium text-[#F8F7EF]/70">
            slangur. — The internet has a new language. And you’re making it.
          </p>
        </div>
      </div>

      {activeDoc && (
        <EditorialModal
          open={Boolean(activeDoc)}
          onClose={() => setActiveDoc(null)}
          title={INFO_DOCS[activeDoc].title}
          subtitle={INFO_DOCS[activeDoc].subtitle}
        >
          <div className="space-y-5">
            {INFO_DOCS[activeDoc].sections.map((sec) => (
              <div key={sec.heading}>
                <h3 className="font-display text-lg text-[#080808] dark:text-[#F1F56A]">
                  {sec.heading}
                </h3>
                <p className="mt-1.5 text-sm sm:text-base leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80">
                  {sec.body}
                </p>
              </div>
            ))}
          </div>
        </EditorialModal>
      )}
    </footer>
  );
}
