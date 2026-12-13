import { SlangEntry, UserProfile } from '../types/slang';

export const HERO_EDITORIAL_IMAGE = '/src/assets/images/hero_youth_culture_1797158393611.jpg';
export const DEFAULT_AVATAR_IMAGE = '/src/assets/images/avatar_kai_editorial_1797158396326.jpg';

export const SEED_USERS: UserProfile[] = [
  {
    id: 'usr_kai',
    username: 'kai.zip',
    bio: 'Collecting group-chat linguistics, late-night campus slang, and overly specific memes since day one.',
    avatarUrl: DEFAULT_AVATAR_IMAGE,
    joinedAt: '2026-02-14T09:00:00.000Z',
    isPublic: true,
  },
  {
    id: 'usr_maya',
    username: 'maya.wav',
    bio: 'Editorial intern by day, chronic observer of internet dialects by night.',
    avatarUrl: null,
    joinedAt: '2026-01-19T14:30:00.000Z',
    isPublic: true,
  },
  {
    id: 'usr_devon',
    username: 'devon.jpg',
    bio: 'Co-op lobby translator & fighting game commentator.',
    avatarUrl: null,
    joinedAt: '2026-03-04T18:15:00.000Z',
    isPublic: true,
  },
  {
    id: 'usr_zoe',
    username: 'zoe.ctrl',
    bio: 'Film student archiving every phrase before brands ruin it.',
    avatarUrl: null,
    joinedAt: '2026-04-08T11:20:00.000Z',
    isPublic: true,
  },
  {
    id: 'usr_tomas',
    username: 'tomas.mp3',
    bio: 'Music nerd, iced coffee apologist, occasional slang coiner.',
    avatarUrl: null,
    joinedAt: '2026-05-12T16:45:00.000Z',
    isPublic: true,
  },
  {
    id: 'usr_priya',
    username: 'priya.irl',
    bio: 'Keeping tabs on private lore.',
    avatarUrl: null,
    joinedAt: '2026-06-22T08:00:00.000Z',
    isPublic: false,
  },
];

export const SEED_SLANG_ENTRIES: SlangEntry[] = [
  {
    id: 'slg_delulu',
    slug: 'delulu',
    term: 'Delulu',
    definition:
      'Being delusional in a playful or optimistic way, especially when imagining an unrealistic outcome with total confidence.',
    example:
      "I'm delulu enough to think I'll finish the entire assignment tonight and still get eight hours of sleep.",
    category: 'Internet Culture',
    creatorUsername: 'maya.wav',
    createdAt: '2026-12-09T15:30:00.000Z',
    imageUrl: '/src/assets/images/slang_delulu_editorial_1797158395617.jpg',
    imageCaption: 'Daydreaming with main-character conviction at 3 PM.',
    score: 1482,
    featured: true,
    accentColor: 'pink',
  },
  {
    id: 'slg_rizz',
    slug: 'rizz',
    term: 'Rizz',
    definition:
      'Effortless charm, charisma, or the natural ability to captivate someone in conversation without seeming rehearsed.',
    example:
      'He walked up, borrowed a pen, and somehow left with dinner plans — unspoken rizz.',
    category: 'Relationships',
    creatorUsername: 'tomas.mp3',
    createdAt: '2026-12-07T19:10:00.000Z',
    score: 1324,
    accentColor: 'blue',
  },
  {
    id: 'slg_cooked',
    slug: 'cooked',
    term: 'Cooked',
    definition:
      'Completely doomed, exhausted, or past the point of recovery — either comedically or in a genuinely brutal situation.',
    example:
      'The professor just said the practice exam was only 10% of the material. We are officially cooked.',
    category: 'School & College',
    creatorUsername: 'kai.zip',
    createdAt: '2026-12-10T22:15:00.000Z',
    imageUrl: '/src/assets/images/slang_cooked_editorial_1797158396256.jpg',
    imageCaption: '2:17 AM and four unread chapters still open.',
    score: 1189,
    accentColor: 'acid',
  },
  {
    id: 'slg_nocap',
    slug: 'no-cap',
    term: 'No cap',
    definition:
      'For real, no exaggeration, completely honest. Used to underline that what you just said is the literal truth.',
    example:
      'That street taco spot behind the station is top three in the city, no cap.',
    category: 'Everyday Life',
    creatorUsername: 'devon.jpg',
    createdAt: '2026-12-04T12:00:00.000Z',
    score: 978,
    accentColor: 'mint',
  },
  {
    id: 'slg_ate',
    slug: 'ate',
    term: 'Ate',
    definition:
      'Executed something so flawlessly — an outfit, a verse, a presentation, or a comeback — that nothing was left behind.',
    example:
      'She walked into the studio critique with a hand-bound zine and honestly ate.',
    category: 'Pop Culture',
    creatorUsername: 'zoe.ctrl',
    createdAt: '2026-12-08T17:45:00.000Z',
    score: 1105,
    accentColor: 'pink',
  },
  {
    id: 'slg_lore',
    slug: 'lore',
    term: 'Lore',
    definition:
      'The unexpectedly deep, chaotic, or fascinating backstory behind a friend, neighborhood regular, or niche online feud.',
    example:
      'You casually mentioned you used to live on a houseboat? Drop the full lore immediately.',
    category: 'Internet Culture',
    creatorUsername: 'maya.wav',
    createdAt: '2026-12-11T14:20:00.000Z',
    imageUrl: '/src/assets/images/slang_lore_editorial_1797158394827.jpg',
    imageCaption: 'Twenty minutes into an iced matcha and three plot twists deep.',
    score: 1042,
    accentColor: 'blue',
  },
  {
    id: 'slg_sidequest',
    slug: 'side-quest',
    term: 'Side quest',
    definition:
      'An unplanned detour or random spontaneous errand that steals the spotlight from whatever you originally left the house to do.',
    example:
      'Went out for oat milk, ended up helping a stranger find their dog — peak Tuesday side quest.',
    category: 'Gaming',
    creatorUsername: 'devon.jpg',
    createdAt: '2026-12-12T20:40:00.000Z',
    score: 644,
    accentColor: 'mint',
  },
  {
    id: 'slg_aura',
    slug: 'aura',
    term: 'Aura',
    definition:
      'An invisible point system measuring how cool, composed, or catastrophically awkward you looked in a single moment.',
    example:
      'Tripped on the flat sidewalk right in front of the cafe window. Minus 5,000 aura.',
    category: 'Memes',
    creatorUsername: 'kai.zip',
    createdAt: '2026-12-12T18:05:00.000Z',
    score: 829,
    accentColor: 'acid',
  },
  {
    id: 'slg_glazing',
    slug: 'glazing',
    term: 'Glazing',
    definition:
      'Over-the-top, shameless praise or hyping someone up way past the point of genuine compliment.',
    example:
      'He missed three wide-open shots and you still called it tactical spacing — stop glazing.',
    category: 'Gaming',
    creatorUsername: 'devon.jpg',
    createdAt: '2026-12-12T11:30:00.000Z',
    score: 518,
    accentColor: 'blue',
  },
  {
    id: 'slg_touchgrass',
    slug: 'touch-grass',
    term: 'Touch grass',
    definition:
      'A blunt reminder to close the tabs, step outside, and reconnect with physical reality when an online take gets too intense.',
    example:
      'You wrote a 14-tweet thread about a cereal mascot redesign. Please go touch grass.',
    category: 'Memes',
    creatorUsername: 'zoe.ctrl',
    createdAt: '2026-12-12T08:15:00.000Z',
    score: 731,
    accentColor: 'mint',
  },
  {
    id: 'slg_greenflag',
    slug: 'beige-flag',
    term: 'Beige flag',
    definition:
      'A quirky, weirdly specific habit in someone you are dating that is neither a dealbreaker nor a dream trait — just amusingly odd.',
    example:
      'His beige flag is alphabetizing every condiment in the fridge by brand name.',
    category: 'Relationships',
    creatorUsername: 'tomas.mp3',
    createdAt: '2026-12-11T23:00:00.000Z',
    score: 486,
    accentColor: 'pink',
  },
  {
    id: 'slg_lockin',
    slug: 'locked-in',
    term: 'Locked in',
    definition:
      'Entering a state of zero-distraction tunnel vision where headphones are on, notifications are muted, and work actually happens.',
    example:
      'Playlist queued, phone in another room, two hours till deadline — fully locked in.',
    category: 'School & College',
    creatorUsername: 'kai.zip',
    createdAt: '2026-12-12T23:50:00.000Z',
    score: 592,
    accentColor: 'acid',
  },
  {
    id: 'slg_mainchar',
    slug: 'main-character',
    term: 'Main character',
    definition:
      'Romanticizing ordinary life like you are the protagonist in an indie film, headphones blasting on a rainy bus ride.',
    example:
      'Staring out the train window listening to shoegaze like it is my main character montage.',
    category: 'Pop Culture',
    creatorUsername: 'zoe.ctrl',
    createdAt: '2026-12-06T16:10:00.000Z',
    score: 794,
    accentColor: 'pink',
  },
  {
    id: 'slg_bedrot',
    slug: 'bed-rotting',
    term: 'Bed rotting',
    definition:
      'Intentionally spending an entire guilt-free afternoon horizontal under blankets scrolling, snacking, and recharging.',
    example:
      'Do not invite me to brunch on Sunday, I have a scheduled four-hour bed rotting session.',
    category: 'Everyday Life',
    creatorUsername: 'priya.irl',
    createdAt: '2026-12-12T15:00:00.000Z',
    score: 670,
    accentColor: 'blue',
  },
];

export const INITIAL_USER_VOTES: Record<string, 'up' | 'down'> = {
  slg_delulu: 'up',
  slg_lore: 'up',
  slg_ate: 'up',
};
