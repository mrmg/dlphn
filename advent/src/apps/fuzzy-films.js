// The films for "Fuzzy Films" (fuzzy-quiz.js), door 20, 20 Dec 2026: each one's poster, cropped
// so no writing shows, starts as big blocks and gets sharper. The pictures are not here: they sit in
// the locked calendar (the day's vault), each labelled with its film's id (meta.json "captions"), so
// the answers never reach the public site. A film with no picture behind the door is never asked.
//
// difficulty: 1 easy, 2 medium, 3 hard (older, or a poster that gives less away).
// christmas: a Christmas film; every round has a few (CHRISTMAS_MIN in fuzzy-quiz-core.js).
// aka: other names a player might type (Vaiana is Moana's name in much of Europe).
import { FILMS as EMOJI_FILMS, OTHER_FILMS as EMOJI_OTHERS } from './emoji-films.js';

export const FILMS = [
  // Christmas
  { id: 'elf', title: 'Elf', difficulty: 1, christmas: true },
  { id: 'home-alone', title: 'Home Alone', difficulty: 1, christmas: true },
  { id: 'grinch', title: 'The Grinch', aka: ['How the Grinch Stole Christmas', "Dr. Seuss' The Grinch"], difficulty: 1, christmas: true },
  { id: 'polar-express', title: 'The Polar Express', difficulty: 2, christmas: true },
  { id: 'snowman', title: 'The Snowman', difficulty: 2, christmas: true },
  { id: 'stick-man', title: 'Stick Man', difficulty: 2, christmas: true },
  { id: 'arthur-christmas', title: 'Arthur Christmas', difficulty: 3, christmas: true },
  { id: 'klaus', title: 'Klaus', difficulty: 3, christmas: true },
  { id: 'muppet-christmas-carol', title: 'The Muppet Christmas Carol', difficulty: 3, christmas: true },
  { id: 'nightmare', title: 'The Nightmare Before Christmas', difficulty: 3, christmas: true },
  { id: 'santa-clause', title: 'The Santa Clause', difficulty: 3, christmas: true },
  { id: 'red-one', title: 'Red One', difficulty: 3, christmas: true },
  // Family favourites
  { id: 'frozen', title: 'Frozen', difficulty: 1 },
  { id: 'shrek', title: 'Shrek', difficulty: 1 },
  { id: 'toy-story', title: 'Toy Story', difficulty: 1 },
  { id: 'moana', title: 'Moana', aka: ['Vaiana'], difficulty: 1 },
  { id: 'encanto', title: 'Encanto', difficulty: 1 },
  { id: 'despicable-me', title: 'Despicable Me', aka: ['Minions'], difficulty: 2 },
  { id: 'mario', title: 'The Super Mario Bros. Movie', aka: ['Super Mario', 'Mario', 'Super Mario Bros'], difficulty: 1 },
  { id: 'lion-king', title: 'The Lion King', difficulty: 2 },
  { id: 'finding-nemo', title: 'Finding Nemo', difficulty: 2 },
  { id: 'kpop-demon-hunters', title: 'KPop Demon Hunters', aka: ['K-Pop Demon Hunters'], difficulty: 1 },
  { id: 'harry-potter', title: "Harry Potter and the Philosopher's Stone", aka: ['Harry Potter', "Harry Potter and the Sorcerer's Stone"], difficulty: 2 },
  { id: 'inside-out', title: 'Inside Out', difficulty: 1 },
  { id: 'paddington', title: 'Paddington', difficulty: 2 },
  { id: 'wonka', title: 'Wonka', difficulty: 2 },
  { id: 'zootropolis', title: 'Zootropolis', aka: ['Zootopia'], difficulty: 2 },
  { id: 'kung-fu-panda', title: 'Kung Fu Panda', difficulty: 1 },
  { id: 'how-to-train-your-dragon', title: 'How to Train Your Dragon', difficulty: 1 },
  { id: 'lilo-stitch', title: 'Lilo & Stitch', difficulty: 1 },
  { id: 'sing', title: 'Sing', difficulty: 2 },
  { id: 'wicked', title: 'Wicked', difficulty: 2 },
  { id: 'wild-robot', title: 'The Wild Robot', difficulty: 2 },
  // Spares for posters that had writing across the picture. On 19 Dec Shrek, Paddington, Harry
  // Potter, Red One and Wicked had no usable crop, so these five took their places; a film with no
  // picture behind the door is only a name in the list.
  { id: 'up', title: 'Up', difficulty: 1 },
  { id: 'coco', title: 'Coco', difficulty: 2 },
  { id: 'monsters-inc', title: 'Monsters, Inc.', difficulty: 1 },
  { id: 'cars', title: 'Cars', difficulty: 2 },
  { id: 'spider-verse', title: 'Spider-Man: Into the Spider-Verse', aka: ['Spider-Verse', 'Spiderman'], difficulty: 2 },
];

// Films that are never answers, so the list of suggestions gives nothing away. No sequel or other
// version of a film above (no Frozen II, Shrek 2 or Puss in Boots, Finding Dory, Minions: The Rise
// of Gru, Charlie and the Chocolate Factory beside Wonka, or The Wizard of Oz beside Wicked): a
// player who knows the film must never lose the points for picking the wrong one of a series.
const MORE_OTHERS = [
  'The Incredibles', 'Ratatouille', 'Brave', 'Tangled', 'Big Hero 6', 'Wreck-It Ralph', 'Bolt', 'Luca',
  'Elemental', 'Soul', 'Onward', 'WALL-E', "A Bug's Life", 'Madagascar', 'Ice Age', 'Shark Tale',
  'Megamind', 'The Boss Baby', 'Trolls', 'Hotel Transylvania', 'Cloudy with a Chance of Meatballs',
  'Rio', 'The Croods', 'The Secret Life of Pets', 'The Lego Movie', 'Matilda the Musical',
  'Raya and the Last Dragon', 'Wish', 'Migration', 'The Bad Guys', 'Leo',
  'Sonic the Hedgehog', 'Detective Pikachu', 'The Garfield Movie', 'Peter Rabbit', 'The Jungle Book',
  'Aladdin', 'Beauty and the Beast', 'The Little Mermaid', 'Cinderella', 'Pinocchio', 'Dumbo',
  '101 Dalmatians', 'Mulan', 'Hercules', 'Tarzan', 'Bambi', 'Ponyo', 'My Neighbour Totoro',
  'Spirited Away', 'Coraline', 'Chicken Run', 'Flushed Away', 'Over the Hedge', 'Bee Movie', 'Robots',
  "Pete's Dragon", 'The Iron Giant', 'Monster House', 'Ferdinand', 'Smallfoot', 'Abominable', 'Barbie',
  'Enchanted', 'Annie', 'Hook', 'Mary Poppins', 'Chitty Chitty Bang Bang', 'Jumanji',
  'The Kid Who Would Be King', 'King Kong',
].map((title) => ({ id: `x-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, title }));

// Emoji-quiz films that are another part of a series above, so never offered here.
const NOT_HERE = new Set([
  'home-alone-2', 'snowman-and-snowdog', 'shrek-the-halls', 'kung-fu-panda-holiday', 'toy-story-that-time-forgot',
]);

const key = (name) => String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/['’‘`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '');

/**
 * Every film the answer box can offer: the films above, then the emoji quiz's films and others
 * (bar the ones in NOT_HERE or already named above), then MORE_OTHERS. Ids and names are all
 * different (tests/advent/fuzzy-quiz.test.js).
 */
export function searchFilms() {
  const out = [...FILMS];
  const taken = new Set(FILMS.flatMap((f) => [f.title, ...(f.aka || [])].map(key)));
  const ids = new Set(FILMS.map((f) => f.id));
  for (const f of [...EMOJI_FILMS, ...EMOJI_OTHERS, ...MORE_OTHERS]) {
    if (NOT_HERE.has(f.id) || ids.has(f.id)) continue;
    const names = [f.title, ...(f.aka || [])].map(key);
    if (names.some((n) => taken.has(n))) continue;
    names.forEach((n) => taken.add(n));
    ids.add(f.id);
    out.push({ id: f.id, title: f.title, ...(f.aka ? { aka: f.aka } : {}) });
  }
  return out;
}
