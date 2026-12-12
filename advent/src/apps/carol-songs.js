// Twenty more carols for the "guess the carol" game, in the same format as SONGS in ../audio.js
// (note format: parseTrack; chords: CHORDS; accompaniment: PATTERNS), plus the clip window and a
// difficulty for all twenty-four songs. Structural checks: tests/advent/carol-songs.test.js.
//
// Copyright: every tune here is public domain. Away in a Manger is W. J. Kirkpatrick's "Cradle
// Song" (1895; Kirkpatrick died 1921). Adeste Fideles (Wade, 1751), Mendelssohn's tune for Hark!
// (Festgesang, 1840, as adapted by W. H. Cummings in 1855), the Branle de l'Official (Arbeau, 1589) used for
// Ding Dong Merrily on High, and Tempus adest floridum (Piae Cantiones, 1582) used for Good King
// Wenceslas are centuries old. The Twelve Days of Christmas is Frederic Austin's 1909 tune: Austin
// died in 1952, so it has been public domain in the UK since 1 January 2023. God Rest Ye Merry,
// Gentlemen is a traditional English tune, popularised by William Sandys's Christmas Carols Ancient
// and Modern (1833). The Holly and the Ivy is the folk tune Cecil Sharp collected from Mary Clayton
// of Chipping Campden in 1909 and published in 1911; Sharp died in 1924.
// The tunes from We Three Kings on: Hopkins (died 1891), Stainer's First Nowell (1871; died 1901),
// Mason's Antioch (1839; died 1872), the German folk tune of O Tannenbaum, the English folk tunes
// Forest Green, I Saw Three Ships, the Sussex Carol and the Wassail Song, Gauntlett's Irby (1849;
// died 1876), Winchester Old (1592), Holst's Cranham (1906; died 1934, so public domain in the UK
// since 1 January 2005) and the chant Veni Emmanuel (Helmore, 1851). Vaughan Williams (died 1958)
// harmonised Forest Green and the Sussex Carol; his harmonies are still in copyright in the UK, so
// those two use only the melody, with our own chords.
//
// Every melody was checked bar by bar against the sources named above it (two or more per song,
// compared note by note by script wherever a source could be parsed). Keys were chosen so the melody
// sits in C4..E5 before the engine's +12 octave shift.

// Away in a Manger: the UK tune, Kirkpatrick's "Cradle Song" (not Murray's "Mueller", the US tune).
// F major, 3/4.
// Sources: https://en.wikipedia.org/w/index.php?title=Away_in_a_Manger&action=raw ("Cradle Song"
// LilyPond score; same source as https://commons.wikimedia.org/wiki/File:Away_in_a_manger_Cradle_Song_score.png)
// and https://commons.wikimedia.org/wiki/File:Away_in_a_Manger_(Kirkpatrick_melody).mid
// (Peter Gerloff; melody track parsed note by note). Both agree on every bar.
//   A- | way in a | manger, no | crib for a | bed, The | little Lord | Jesus laid | down his sweet | head. The |
//   stars in the | bright sky looked | down where he | lay, The | little Lord | Jesus a- | sleep on the | hay.
const AWAY_IN_A_MANGER = {
  id: 'away-in-a-manger',
  title: 'Away in a Manger',
  bpm: 92,
  meter: [3, 4],
  pickup: 1,
  pattern: 'waltz',
  melody: `
    C4:1 |
    F4:1 F4:1 G4:.5 A4:.5 | F4:1 F4:1 A4:.5 Bb4:.5 | C5:1 C5:1 D5:1 | Bb4:2 G4:.5 A4:.5 |
    Bb4:1 Bb4:1 C5:1 | A4:1 A4:1 F4:.5 A4:.5 | G4:1 D4:1 F4:1 | E4:2 C4:1 |
    F4:1 F4:1 G4:.5 A4:.5 | F4:1 F4:1 A4:.5 Bb4:.5 | C5:1 C5:1 D5:1 | Bb4:2 G4:.5 A4:.5 |
    Bb4:1 Bb4:1 C5:1 | A4:1 A4:1 F4:.5 A4:.5 | G4:1 D4:1 E4:1 | F4:2`,
  chords:
    'F | F | F,F,Bb | Bb,Bb,Gm | Gm,Gm,C | F | Gm | C | ' +
    'F | F | F,F,Bb | Bb,Bb,Gm | Gm,Gm,C | F | Gm,Gm,C | F',
};

// O Come, All Ye Faithful (Adeste Fideles), the modern English hymnal version. G major, 4/4.
// Sources: https://en.wikipedia.org/w/index.php?title=O_Come,_All_Ye_Faithful&action=raw (SATB
// LilyPond score) and The English Hymnal (1906) as a MIDI file, in A flat:
// https://web.archive.org/web/2015/http://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/MIDI/Adeste_Fideles.mid
// Both agree on every bar (the hymnal holds "Bethlehem" for 3 beats then rests; we keep the 4).
// Wade's 1751 version (Mutopia) and the German "Herbei, o ihr Glaeub'gen" (Commons MIDI) put a
// passing E between F# and D on "angels" and have a shorter refrain; the English version has none.
//   O | come, all ye | faithful, | joyful and tri- | umphant, O | come ye, O | come ye to | Bethle- | hem; |
//   Come and be- | hold him, | born the King of | angels: O | come, let us a- | dore him, O | come, let us a- |
//   dore him, O | come, let us a- | dore him, Christ | the | Lord.
const O_COME_ALL_YE_FAITHFUL = {
  id: 'o-come-all-ye-faithful',
  title: 'O Come, All Ye Faithful',
  bpm: 100,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  melody: `
    G4:1 |
    G4:2 D4:1 G4:1 | A4:2 D4:2 | B4:1 A4:1 B4:1 C5:1 | B4:2 A4:1 G4:1 |
    G4:2 F#4:1 E4:1 | F#4:1 G4:1 A4:1 B4:1 | F#4:2 E4:1.5 D4:.5 | D4:4 |
    D5:2 C5:1 B4:1 | C5:2 B4:2 | A4:1 B4:1 G4:1 A4:1 | F#4:2 D4:1 G4:1 |
    G4:1 F#4:1 G4:1 A4:1 | G4:2 D4:1 B4:1 | B4:1 A4:1 B4:1 C5:1 | B4:2 A4:1 B4:1 |
    C5:1 B4:1 A4:1 G4:1 | F#4:2 G4:1 C5:1 | B4:2 A4:1.5 G4:.5 | G4:4`,
  chords:
    'G | D | G,D,G,C | G,G,D,Em | Em,A,D,A | D,G,D,G | D,D,A,A | D | ' +
    'G,G,Am,G | Am,G | D,G,Em,Am | D,D,D,G | ' +
    'G,D,G,D | G | G,D,G,D | G,G,D,G | D,G,D,C | D,D,G,C | G,G,D,D | G',
};

// Hark! The Herald Angels Sing (Mendelssohn). F major, 4/4, no pickup.
// Sources: https://en.wikipedia.org/w/index.php?title=Hark!_The_Herald_Angels_Sing&action=raw
// (SATB LilyPond score taken from the IMSLP full score) and
// https://commons.wikimedia.org/wiki/File:Hark!_The_Herald_Angels_Sing_.mid (Peter Gerloff, also in
// F). Both agree on every bar; the chords follow the Wikipedia/IMSLP harmony, simplified.
//   Hark! the herald | angels sing, | "Glory to the | newborn King; | peace on earth and | mercy mild, |
//   God and sinners | reconciled!" | Joyful, all ye | nations, rise, | join the triumph | of the skies; |
//   with th'angelic | host proclaim, | "Christ is born in | Bethlehem!" | Hark! the herald | angels sing, |
//   "Glory to the | newborn King."
const HARK_THE_HERALD = {
  id: 'hark-the-herald',
  title: 'Hark! The Herald Angels Sing',
  bpm: 104,
  meter: [4, 4],
  pickup: 0,
  pattern: 'oompah',
  melody: `
    C4:1 F4:1 F4:1.5 E4:.5 | F4:1 A4:1 A4:1 G4:1 | C5:1 C5:1 C5:1.5 Bb4:.5 | A4:1 G4:1 A4:2 |
    C4:1 F4:1 F4:1.5 E4:.5 | F4:1 A4:1 A4:1 G4:1 | C5:1 G4:1 G4:1.5 E4:.5 | E4:1 D4:1 C4:2 |
    C5:1 C5:1 C5:1 F4:1 | Bb4:1 A4:1 A4:1 G4:1 | C5:1 C5:1 C5:1 F4:1 | Bb4:1 A4:1 A4:1 G4:1 |
    D5:1 D5:1 D5:1 C5:1 | Bb4:1 A4:1 Bb4:2 | G4:1 A4:.5 Bb4:.5 C5:1.5 F4:.5 | F4:1 G4:1 A4:2 |
    D5:1.5 D5:.5 D5:1 C5:1 | Bb4:1 A4:1 Bb4:2 | G4:1 A4:.5 Bb4:.5 C5:1.5 F4:.5 | F4:1 G4:1 F4:2`,
  chords:
    'F | F,F,F,C | F | F,C,F,F | F | Dm,F,Dm,G | Am,G,C,C | C,G,C,C | ' +
    'C,C,C,F | C,F,F,C | C,C,C,F | C,F,F,C | ' +
    'Bb,Bb,Bb,F | Gm,D,Gm,Gm | C,C,F,F | F,C,F,F | Bb,Bb,Bb,F | Gm,D,Gm,Gm | C,C,F,F | F,C,F,F',
};

// Ding Dong Merrily on High (Woodward's words, 1924, to Arbeau's Branle de l'Official), with the
// "Gloria" melisma. G major (the sources are in B flat and G), 4/4.
// Sources: https://en.wikipedia.org/w/index.php?title=Ding_Dong_Merrily_on_High&action=raw
// (Charles Wood's harmonisation, LilyPond, B flat) and
// https://commons.wikimedia.org/wiki/File:Ding!_dong!_merrily_on_high.mid (Peter Gerloff, G).
// The notes agree bar for bar. Wood prints the Gloria refrain once per verse; Gerloff plays it
// twice. We follow Wood: one verse is two lines plus one Gloria. Chords follow Wood, simplified.
//   Ding dong! merrily on | high, In | heav'n the bells are | ringing: |
//   Ding dong! verily the | sky Is | riv'n with angel | singing: |
//   Glo- | - | - | - | - | -ri- a, Ho- | -sanna in ex- | -celsis!
const DING_DONG_MERRILY = {
  id: 'ding-dong-merrily',
  title: 'Ding Dong Merrily on High',
  bpm: 120,
  meter: [4, 4],
  pickup: 0,
  pattern: 'oompah',
  melody: `
    G4:1 G4:1 A4:.5 G4:.5 F#4:.5 E4:.5 | D4:3 D4:1 | E4:1 G4:1 G4:1 F#4:1 | G4:2 G4:2 |
    G4:1 G4:1 A4:.5 G4:.5 F#4:.5 E4:.5 | D4:3 D4:1 | E4:1 G4:1 G4:1 F#4:1 | G4:2 G4:2 |
    D5:1.5 C5:.5 B4:.5 C5:.5 D5:.5 B4:.5 | C5:1.5 B4:.5 A4:.5 B4:.5 C5:.5 A4:.5 |
    B4:1.5 A4:.5 G4:.5 A4:.5 B4:.5 G4:.5 | A4:1.5 G4:.5 F#4:.5 G4:.5 A4:.5 F#4:.5 |
    G4:1.5 F#4:.5 E4:.5 F#4:.5 G4:.5 E4:.5 | F#4:1.5 E4:.5 D4:1 D4:1 | E4:1 G4:1 G4:1 F#4:1 | G4:2 G4:2`,
  chords:
    'G,G,C,Am | D,D,D,G | C,C,D,D | G | G,G,C,Am | D,D,D,G | C,C,D,D | G | ' +
    'G | Am | Em | D | C | D,D,D,G | C,C,D,D | G',
};

// Good King Wenceslas (Neale's words, 1853, to Tempus adest floridum). G major, 4/4.
// Sources: https://www.mutopiaproject.org/ftp/Anonymous/GoodKingWenceslas/GoodKingWenceslas.ly
// (from Hutchins, Carols Old and Carols New, 1916; in A, transposed down a tone here) and
// https://commons.wikimedia.org/wiki/File:Good_King_Wenceslas.mid (Peter Gerloff, G).
// Both agree on every bar; the chords follow the Mutopia harmony.
//   Good King Wences- | las looked out | on the feast of | Stephen, | When the snow lay | round about, |
//   deep and crisp and | even: | Brightly shone the | moon that night, | though the frost was | cruel, |
//   When a poor man | came in sight, | gath'ring winter | fu- | el.
const GOOD_KING_WENCESLAS = {
  id: 'good-king-wenceslas',
  title: 'Good King Wenceslas',
  bpm: 112,
  meter: [4, 4],
  pickup: 0,
  pattern: 'oompah',
  melody: `
    G4:1 G4:1 G4:1 A4:1 | G4:1 G4:1 D4:2 | E4:1 D4:1 E4:1 F#4:1 | G4:2 G4:2 |
    G4:1 G4:1 G4:1 A4:1 | G4:1 G4:1 D4:2 | E4:1 D4:1 E4:1 F#4:1 | G4:2 G4:2 |
    D5:1 C5:1 B4:1 A4:1 | B4:1 A4:1 G4:2 | E4:1 D4:1 E4:1 F#4:1 | G4:2 G4:2 |
    D4:1 D4:1 E4:1 F#4:1 | G4:1 G4:1 A4:2 | D5:1 C5:1 B4:1 A4:1 | G4:2 C5:2 | G4:4`,
  chords:
    'G,G,Em,D | G,C,D,D | C,G,C,D | G | G,G,Em,D | G,C,D,D | C,G,C,D | G | ' +
    'G,C,G,D | G,D,Em,Em | C,G,C,D | G | G,G,C,D | Em,D | G,C,G,D | Em,C | G',
};

// The Twelve Days of Christmas: Frederic Austin's 1909 tune (the British one, with the long
// "five gold rings"). F major. One verse, the twelfth, which counts every gift down to the
// partridge (~33 s; the fifth verse alone would be ~20 s).
// Sources: https://commons.wikimedia.org/wiki/File:12_days_melody.png (LilyPond source of Austin's
// melody for all twelve verses), checked against Austin's own 1909 Novello score for the fifth
// verse, https://commons.wikimedia.org/wiki/File:5-gold-rings.png (which also gave the chords), and
// against https://commons.wikimedia.org/wiki/File:12_days.png (the last verse, in G).
// Where they differ: on "eleven pipers piping" Austin (LilyPond) has a grace note plus two quavers
// on C ("E-le-ven"), the last-verse score one crotchet; we use the two quavers and drop the grace.
// On "seven swans a-swimming" Austin has one crotchet for "Seven", the last-verse score two quavers
// (how it is sung); we use the two quavers. The final "tree" is a dotted minim, completing the
// pickup bar, as in Austin; the last-verse score holds it for a whole bar.
// Austin alternates 4/4 and 3/4 bars ("Four calling birds" and each "X a-ing" bar are in 3/4), so
// this song lists each bar's length in `barBeats` (see songEvents in ../audio.js).
//   On the | twelfth day of Christmas my | true love sent to me | Twelve drummers drumming, |
//   Eleven pipers piping, | Ten lords a-leaping, | Nine ladies dancing, | Eight maids a-milking, |
//   Seven swans a-swimming, | Six geese a-laying, | Five gold | rings, | Four calling birds, |
//   Three French hens, | Two turtle doves, and a | partridge in a pear | tree.
const TWELVE_DAYS = {
  id: 'twelve-days',
  title: 'The Twelve Days of Christmas',
  bpm: 100,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  barBeats: [4, 4, 3, 3, 3, 3, 3, 3, 3, 4, 4, 3, 3, 4, 4, 4],
  melody: `
    C4:.5 C4:.5 |
    C4:1 F4:.5 F4:.5 F4:1 E4:.5 F4:.5 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:2 |
    C5:1 G4:.5 A4:.5 Bb4:.5 G4:.5 | C5:.5 C5:.5 G4:.5 A4:.5 Bb4:.5 G4:.5 |
    C5:1 G4:.5 A4:.5 Bb4:.5 G4:.5 | C5:1 G4:.5 A4:.5 Bb4:.5 G4:.5 | C5:1 G4:.5 A4:.5 Bb4:.5 G4:.5 |
    C5:.5 C5:.5 G4:.5 A4:.5 Bb4:.5 G4:.5 | C5:1 G4:.5 A4:.5 Bb4:.5 G4:.5 |
    C5:2 D5:.5 B4:1.5 | C5:4 |
    C5:.5 Bb4:.5 A4:.5 G4:.5 F4:1 | Bb4:1 D4:1 F4:1 |
    G4:.5 F4:.5 E4:.5 D4:.5 C4:1 A4:.5 Bb4:.5 | C5:1 D5:.5 Bb4:.5 A4:.5 F4:.5 G4:1 | F4:3`,
  chords:
    'F | C,F | C | C | C | C | C | C | C | C,G | C | F,C,F | Bb,Bb,F | C,C,F,F | F,Bb,F,C | F',
};

// God Rest Ye Merry, Gentlemen, the usual English tune (not "Cornish"). E minor, 4/4. The first
// line repeats, as it is sung ("God rest ye merry, gentlemen" / "Remember Christ our Saviour").
// Sources: https://en.wikipedia.org/w/index.php?title=God_Rest_Ye_Merry,_Gentlemen&action=raw (SATB
// LilyPond score, E minor) and https://commons.wikimedia.org/wiki/File:God_rest_you_merry,_Gentlemen.mid
// (Peter Gerloff, D minor; melody track parsed note by note). Both agree on every bar, and both
// repeat the first line. The chords follow the Wikipedia harmony, simplified: its B minor on
// "merry" is played as G (whose B and D sit under the melody's F sharp), and its E major before
// "To save us all" as E minor.
//   God | rest ye merry, | gentlemen, let | nothing you dis- | may, Re- |
//   -member Christ our | Saviour was | born on Christmas | Day, To | save us all from |
//   Satan's power when | we were gone a- | -stray. O | tidings of | comfort and | joy, comfort and |
//   joy, O | tidings of comfort and | joy.
const GOD_REST_YE = {
  id: 'god-rest-ye',
  title: 'God Rest Ye Merry, Gentlemen',
  bpm: 120,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  melody: `
    E4:1 |
    E4:1 B4:1 B4:1 A4:1 | G4:1 F#4:1 E4:1 D4:1 | E4:1 F#4:1 G4:1 A4:1 | B4:3 E4:1 |
    E4:1 B4:1 B4:1 A4:1 | G4:1 F#4:1 E4:1 D4:1 | E4:1 F#4:1 G4:1 A4:1 | B4:3 B4:1 |
    C5:1 A4:1 B4:1 C5:1 | D5:1 E5:1 B4:1 A4:1 | G4:1 E4:1 F#4:1 G4:1 | A4:2 G4:1 A4:1 |
    B4:2 C5:1 B4:1 | B4:1 A4:1 G4:1 F#4:1 | E4:2 G4:.5 F#4:.5 E4:1 | A4:2 G4:1 A4:1 |
    B4:1 C5:1 D5:1 E5:1 | B4:1 A4:1 G4:1 F#4:1 | E4:3`,
  chords:
    'Em,Em,B,B | Em,G,C,G | C,B,Em,Am | B,B,B,Em | ' +
    'Em,Em,B,B | Em,G,C,G | C,B,Em,Am | B,B,B,Em | ' +
    'Am,D,G,C | G,C,G,B | Em,A,D,G | D,D,Em,D | ' +
    'G,G,C,G | G,D,Em,B | Em,Em,Em,A | D,D,G,D | G,C,G,C | G,D,Em,B | Em',
};

// The Holly and the Ivy: Cecil Sharp's tune (the one sung in the UK). G major, 3/4.
// Sources: https://en.wikipedia.org/w/index.php?title=The_Holly_and_the_Ivy&action=raw (LilyPond
// melody) and https://commons.wikimedia.org/wiki/File:The_Holly_and_the_Ivy_(Cecil_James_Sharp_1911).mid
// (Peter Gerloff, from Sharp's 1911 setting; melody track parsed note by note). Both agree on every
// bar, the eighth rest before the chorus included. The chords are Sharp's harmony, simplified (he
// keeps a G pedal under much of it).
//   The | holly and the | ivy, when | they are both full | grown, Of | all the trees that are |
//   in the wood, the | holly bears the | crown. The | rising of the | sun, and the | running of the |
//   deer, The | playing of the | merry organ, | sweet singing in the | choir.
const HOLLY_AND_IVY = {
  id: 'holly-and-the-ivy',
  title: 'The Holly and the Ivy',
  bpm: 100,
  meter: [3, 4],
  pickup: 1,
  pattern: 'waltz',
  melody: `
    G4:1 |
    G4:.5 G4:.5 G4:1 E5:1 | D5:1 B4:1.5 G4:.5 | G4:.5 G4:.5 G4:1 E5:1 | D5:2 D5:.5 C5:.5 |
    B4:.5 A4:.5 G4:1 B4:.5 B4:.5 | E4:.5 E4:.5 D4:1 G4:.5 A4:.5 | B4:.5 C5:.5 B4:1 A4:1 | G4:2 r:.5 G4:.5 |
    G4:.5 G4:.5 G4:1 E5:1 | D5:1 B4:1 G4:.5 G4:.5 | G4:.5 G4:.5 G4:1 E5:1 | D5:2 D5:.5 C5:.5 |
    B4:.5 A4:.5 G4:1 B4:1 | E4:.5 E4:.5 D4:1 G4:.5 A4:.5 | B4:.5 C5:.5 B4:1 A4:1 | G4:2`,
  chords:
    'G,G,C | D,G,C | G,Em,C | D,G,D | G | C,G,Am | G,C,D | G,G,C | ' +
    'G,G,C | G,G,C | G,Em,C | G,G,D | G,Em,Em | Am,D,Em | G,G,D | G',
};

// We Three Kings (John Henry Hopkins Jr., 1857), verse 1 and the refrain. E minor. Hopkins wrote it
// in 3/8; here every 3/8 bar is a 3/4 bar with doubled values (waltz pattern), so bpm counts quavers.
// The refrain is the same rhythm, two 3/8 bars to a phrase, so it fits the same 3/4 bars.
// Sources: https://commons.wikimedia.org/wiki/File:Three_Kings_of_Orient.mid (Peter Gerloff, E minor;
// verse in the soprano track, refrain in the tenor track; both parsed note by note) and
// https://en.wikipedia.org/w/index.php?title=We_Three_Kings&action=raw (LilyPond soprano, parsed with
// its repeats unfolded). Both agree on every bar, and both repeat the first line ("Bearing gifts") and
// the first refrain line ("Star with royal beauty"). Wikipedia puts a fermata on "O"; Gerloff does not
// hold it and neither do we. Gerloff's last two notes sit slightly late (a written-in ritardando) and
// were quantised to the beat. The chords are our own triads, after the Wikipedia chord symbols; the
// passing G in "Or-i-ent" gets E minor and the A in "We three" gets D, so every beat is consonant.
//   We three | kings of | Or-i-ent | are; | Bear-ing | gifts we | trav-erse a- | far, | Field and |
//   foun-tain, | moor and | moun-tain, | fol-low-ing | yon-der | star. | O | star of | won-der, |
//   star of | night, | Star with | roy-al | beau-ty | bright, | West-ward | lead-ing, | still pro- |
//   ceed-ing, | guide us | to thy | per-fect | light.
const WE_THREE_KINGS = {
  id: 'we-three-kings',
  title: 'We Three Kings',
  bpm: 180,
  meter: [3, 4],
  pickup: 0,
  pattern: 'waltz',
  melody: `
    B4:2 A4:1 | G4:2 E4:1 | F#4:1 G4:1 F#4:1 | E4:2 r:1 |
    B4:2 A4:1 | G4:2 E4:1 | F#4:1 G4:1 F#4:1 | E4:2 r:1 |
    G4:2 G4:1 | A4:2 A4:1 | B4:2 B4:1 | D5:1 C5:1 B4:1 | A4:1 B4:1 A4:1 | G4:2 F#4:1 | E4:2 r:1 |
    F#4:2 A4:1 |
    G4:2 G4:1 | G4:2 D4:1 | G4:2 E4:1 | G4:2 r:1 |
    G4:2 G4:1 | G4:2 D4:1 | G4:2 E4:1 | G4:2 r:1 |
    G4:2 G4:1 | A4:2 B4:1 | C5:2 B4:1 | A4:2 B4:1 | G4:2 G4:1 | G4:2 D4:1 | G4:2 E4:1 | G4:3`,
  chords:
    'Em,Em,D | Em | B,Em,B | Em | Em,Em,D | Em | B,Em,B | Em | ' +
    'C | D | G | G,C,G | Am,Em,Am | Em,Em,B | Em | D | ' +
    'G | G | C | G | G | G | C | G | ' +
    'Em | D,D,G | C,C,G | D,D,G | G | G | C | G',
};

// The First Nowell: the traditional English tune in John Stainer's form (Carols New and Old, 1871).
// C major (the sources are in D, transposed down a tone here), 3/4. One verse (its two halves share
// the tune) plus the "Nowell" chorus.
// Sources: https://commons.wikimedia.org/wiki/File:First_Nowell.mid (Peter Gerloff, D major; melody
// track parsed note by note) and Stainer's own page, as printed in the 1879 edition:
// https://commons.wikimedia.org/wiki/File:First_Nowell_Stainer_complete.jpg (read by eye, an image).
// Both agree on every bar. In the chorus Stainer ties "-ell" over the bar (A2 tied to A4 in D, our
// G4:3) and Gerloff holds it the same; the hymnsandcarolsofchristmas MIDI of that Stainer page
// (https://commons.wikimedia.org/wiki/File:First_Nowell_stainer.mid) and the Mutopia/Cyber Hymnal
// version (https://www.mutopiaproject.org/ftp/Traditional/first_noel/first_noel.ly) both match every
// other note but strike that note again on the third beat. We follow Stainer's tie, as English choirs
// sing it. Stainer ends on a dotted minim; so do we. The chords are our own triads, after Stainer's
// harmony: his A7 (in D) under the melody's G becomes D minor here, so every beat is consonant.
//   The | First Now- | ell the | An-gel did | say, Was to | cer-tain poor | shep-herds in | fields as they |
//   lay; In | fields where | they lay | keep-ing their | sheep, On a | cold win-ter's | night that |
//   was so | deep. Now- | ell, Now- | ell, Now- | ell, Now- | ell, | Born is the | King of | Is-ra- | el.
const FIRST_NOWELL = {
  id: 'the-first-nowell',
  title: 'The First Nowell',
  bpm: 100,
  meter: [3, 4],
  pickup: 1,
  pattern: 'waltz',
  melody: `
    E4:.5 D4:.5 |
    C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5:1 B4:1 A4:1 | G4:2 A4:.5 B4:.5 |
    C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 | C5:1 G4:1 F4:1 | E4:2 E4:.5 D4:.5 |
    C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5:1 B4:1 A4:1 | G4:2 A4:.5 B4:.5 |
    C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 | C5:1 G4:1 F4:1 | E4:2 E4:.5 D4:.5 |
    C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 C5:.5 B4:.5 | A4:2 A4:1 | G4:3 |
    C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 | C5:1 G4:1 F4:1 | E4:3`,
  chords:
    'C,C,Am | G,G,Dm | C,Em,F | C,C,F | Am,Em,F | C,F,G | C,C,Dm | C | ' +
    'C,C,Am | G,G,Dm | C,Em,F | C,C,F | Am,Em,F | C,F,G | C,C,Dm | C | ' +
    'C,C,Am | Em,Em,C | F | C,C,G | Am,Em,F | C,F,G | C,C,Dm | C',
};

// Joy to the World: Lowell Mason's tune "Antioch" (The Modern Psalmist, 1839), with Mason's long
// hold on "King". D major. Mason's 2/4 is written as 4/4, two of his bars to one of ours.
// Sources: https://commons.wikimedia.org/wiki/File:Joy_to_the_World_(Freue_dich,_Welt).mid (Peter
// Gerloff, in C; melody track parsed note by note) and Paul Hardy's Xmas Tunebook 2019,
// https://abcnotation.com/tunePage?a=pghardy.net/tunebooks/pgh_xmas_tunebook/0035 (UK; ABC parsed note by
// note), with a third ABC, https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/mirror/LesterBailey/Joy_to_the_World/0000
// (in G, parsed). All three agree on every bar. Wikipedia's transcription of Mason's 1839 print,
// https://en.wikipedia.org/w/index.php?title=Joy_to_the_World&action=raw (LilyPond), agrees except for
// one note: in the last line it leaps up to "heav'n" from F sharp, where every other source leaps the
// octave from D; we use D. Modern US hymnals (the Cyber Hymnal version on Mutopia and in Douglas
// Anderson's ABC, and Commons' JoyToTheWorld.MID) shorten "King" to a dotted crotchet (one 2/4 bar
// shorter); their notes are otherwise the same. We keep Mason's hold.
//   Joy to the world, the | Lord is come! Let | earth re- ceive her | King; Let |
//   ev'ry heart pre- pare him room, And | heav'n and na- ture sing, And | heav'n and na- ture sing, And |
//   heav'n and na- ture sing, And | heav'n, and heav'n and | na- ture sing.
const JOY_TO_THE_WORLD = {
  id: 'joy-to-the-world',
  title: 'Joy to the World',
  bpm: 92,
  meter: [4, 4],
  pickup: 0,
  pattern: 'oompah',
  melody: `
    D5:1 C#5:.75 B4:.25 A4:1.5 G4:.5 | F#4:1 E4:1 D4:1.5 A4:.5 | B4:1.5 B4:.5 C#5:1.5 C#5:.5 | D5:3.5 D5:.5 |
    D5:.5 C#5:.5 B4:.5 A4:.5 A4:.75 G4:.25 F#4:.5 D5:.5 | D5:.5 C#5:.5 B4:.5 A4:.5 A4:.75 G4:.25 F#4:.5 F#4:.5 |
    F#4:.5 F#4:.5 F#4:.5 F#4:.25 G4:.25 A4:1.5 G4:.25 F#4:.25 | E4:.5 E4:.5 E4:.5 E4:.25 F#4:.25 G4:1.5 F#4:.25 E4:.25 |
    D4:.5 D5:1 B4:.5 A4:.75 G4:.25 F#4:.5 G4:.5 | F#4:1 E4:1 D4:2`,
  chords:
    'D,A,D,D | D,A,D,D | G,G,A,A | D | D,G,A,D | D,G,A,D | D | A,A,G,G | D,G,D,D | D,A,D,D',
};

// O Christmas Tree (O Tannenbaum): the traditional German tune sung to Ernst Anschütz's 1824 words
// (the melody of the student song "Lauriger Horatius"), with the opening couplet sung twice, as the
// English sources print it (A A B A). G major, 3/4.
// Sources: John Chambers's ABC, https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/Germany/xmas/OTannenbaum_G/0000
// (G), and Paul Hardy's Xmas Tunebook 2019, https://abcnotation.com/tunePage?a=pghardy.net/tunebooks/pgh_xmas_tunebook/0044
// (UK; in D), both parsed note by note with their repeats sung. Both agree on every bar (so does
// R. L. Walker's ABC, which Hardy's follows). https://en.wikipedia.org/w/index.php?title=O_Tannenbaum&action=raw
// (LilyPond, from the Reader's Digest Merry Christmas Songbook) and
// https://commons.wikimedia.org/wiki/File:O_Tannenbaum.mid (Peter Gerloff) have the same pitches but
// sing the opening couplet once (A B A) and make each "O" a quaver after a quaver rest; Gerloff also
// holds "tree" for a dotted crotchet. German versions (Böhme's, in the Essen folksong database; the
// Catalan and Basque Wikipedia scores) also dot "summer's here" and "cold and". We follow the English
// sources.
//   O | Christmas tree, O | Christmas tree, how | lovely are thy | branches! O | Christmas tree, O |
//   Christmas tree, how | lovely are thy | branches! Not | only green when | summer's here, but |
//   also when 'tis | cold and drear. O | Christmas tree, O | Christmas tree, how | lovely are thy | branches!
const O_CHRISTMAS_TREE = {
  id: 'o-christmas-tree',
  title: 'O Christmas Tree',
  bpm: 100,
  meter: [3, 4],
  pickup: 1,
  pattern: 'waltz',
  melody: `
    D4:1 |
    G4:.75 G4:.25 G4:1 A4:1 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5:1 F#4:1 | A4:1 G4:1 D4:1 |
    G4:.75 G4:.25 G4:1 A4:1 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5:1 F#4:1 | A4:1 G4:1 r:.5 D5:.5 |
    D5:.5 B4:.5 E5:1.5 D5:.5 | D5:.5 C5:.5 C5:1.5 C5:.5 | C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 B4:.5 B4:1 D4:1 |
    G4:.75 G4:.25 G4:1 A4:1 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5:1 F#4:1 | A4:1 G4:1`,
  chords:
    'G,G,D | G | Am,Am,D | D,G,G | G,G,D | G | Am,Am,D | D,G,G | ' +
    'G,C,C | G,Am,Am | Am,D,D | C,G,D | G,G,D | G | Am,Am,D | D,G,G',
};

// O Little Town of Bethlehem: the UK tune, "Forest Green" (the folk tune "The Ploughboy's Dream",
// as printed in the English Hymnal, 1906), not Redner's "St. Louis" (the US tune). F major, 4/4
// (the hymnal's 4/2, note values halved). One verse, A A B A.
// Sources: https://en.wikipedia.org/w/index.php?title=O_Little_Town_of_Bethlehem&action=raw
// (LilyPond transcription of the English Hymnal, 4/2; soprano parsed note by note) and
// https://commons.wikimedia.org/wiki/File:O_Little_Town_of_Bethlehem_(Forest_Green).mid (Ben Parish,
// SATB, F; soprano track parsed note by note). Both agree on every bar, as does a third MIDI,
// https://web.archive.org/web/20060920112051/http://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/MIDI/O_Little_Town_F-Green_24.mid.
// (Another hymnsandcarolsofchristmas.com file, Forest_Green.mid, holds "light" for 3 beats with a
// 1-beat "The"; the hymnal and the other two give 2 + 2, which we use.) Vaughan Williams's 1906
// harmony is still in copyright in the UK (he died in 1958), so the chords are our own simple
// triads, not his.
//   O | lit- tle town of | Beth- le- hem, how | still we see thee | lie! A- | -bove thy deep and |
//   dream- less sleep the | si- lent stars go | by. Yet | in thy dark streets | shi- neth the |
//   ev- er- last- ing | light; The | hopes and fears of | all the years are | met in thee to- | night.
const O_LITTLE_TOWN = {
  id: 'o-little-town',
  title: 'O Little Town of Bethlehem',
  bpm: 96,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  melody: `
    C4:1 |
    F4:1 F4:1 F4:1 G4:1 | A4:.5 G4:.5 A4:.5 Bb4:.5 C5:1 A4:1 | Bb4:1 A4:.5 F4:.5 G4:1 G4:1 | F4:3 C4:1 |
    F4:1 F4:1 F4:1 G4:1 | A4:.5 G4:.5 A4:.5 Bb4:.5 C5:1 A4:1 | Bb4:1 A4:.5 F4:.5 G4:1 G4:1 | F4:3 F4:.5 A4:.5 |
    C5:1.5 D5:.5 C5:.5 Bb4:.5 A4:.5 G4:.5 | F4:.5 G4:.5 A4:.5 Bb4:.5 C5:1 C4:1 | F4:1 A4:1 G4:1 F4:1 | C4:2 C4:2 |
    F4:1 F4:1 F4:1 G4:1 | A4:.5 G4:.5 A4:.5 Bb4:.5 C5:1 A4:1 | Bb4:1 A4:.5 F4:.5 G4:1 G4:1 | F4:3`,
  chords:
    'F,F,Bb,C | F,F,Am,F | Bb,F,C,C | F | F,F,Bb,C | F,F,Am,F | Bb,F,C,C | F | ' +
    'F,F,C,F | Dm,F,F,C | Bb,F,C,F | C | F,F,Bb,C | F,F,Am,F | Bb,F,C,C | F',
};

// Once in Royal David's City: Henry Gauntlett's tune "Irby" (1849), as sung in A. H. Mann's King's
// College arrangement. F major, 4/4, one verse.
// Sources: https://en.wikipedia.org/w/index.php?title=Once_in_Royal_David%27s_City&action=raw (Mann's
// arrangement, LilyPond; melody voice parsed with its repeat unfolded) and
// https://commons.wikimedia.org/wiki/File:Once_in_Royal_David's_City.mid (Peter Gerloff, F major; melody
// track parsed note by note). Both agree on every bar, the slurred quaver pairs on "Da-vid's" and
// "cat-tle" included. Gerloff's last note is placed slightly late (a written-in ritardando) and was
// quantised to the beat. The chords are our own triads: Mann's G7 under "roy-al Da-vid's" becomes
// D minor then B flat (the melody's F is in both), and his cadential C7 under "cat-tle" becomes B flat.
//   Once in | roy-al Da-vid's | ci-ty stood a | low-ly cat-tle | shed, Where a | moth-er laid her |
//   ba-by in a | man-ger for his | bed: Ma-ry | was that moth-er | mild, Je-sus | Christ her lit-tle |
//   child.
const ONCE_IN_ROYAL = {
  id: 'once-in-royal',
  title: "Once in Royal David's City",
  bpm: 88,
  meter: [4, 4],
  pickup: 2,
  pattern: 'oompah',
  melody: `
    C4:1 E4:1 |
    F4:1.5 F4:.5 F4:.5 E4:.5 F4:.5 G4:.5 | G4:1 F4:1 F4:1 A4:1 |
    C5:1.5 A4:.5 A4:.5 G4:.5 F4:.5 E4:.5 | F4:2 C4:1 E4:1 |
    F4:1.5 F4:.5 F4:.5 E4:.5 F4:.5 G4:.5 | G4:1 F4:1 F4:1 A4:1 |
    C5:1.5 A4:.5 A4:.5 G4:.5 F4:.5 E4:.5 | F4:2 D5:1 D5:1 |
    C5:1.5 F4:.5 Bb4:1 Bb4:1 | A4:2 D5:1 D5:1 |
    C5:1.5 A4:.5 A4:.5 G4:.5 F4:.5 E4:.5 | F4:2`,
  chords:
    'F,F,Dm,Bb | C,F,F,F | F,F,Dm,Bb | F,F,C,C | ' +
    'F,F,Dm,Bb | C,F,F,F | F,F,Dm,Bb | F,F,Bb,Bb | ' +
    'F,F,Gm,Gm | F,F,Bb,Bb | F,F,Dm,Bb | F',
};

// I Saw Three Ships: the English traditional tune printed by Bramley and Stainer (1871) and in the
// Oxford Book of Carols. G major, 6/8. Two verses: one verse lasts only 13 s, under the 25 s minimum,
// so the tune is sung twice (every verse uses the same music), with the second verse's words below.
// Sources: https://en.wikipedia.org/w/index.php?title=I_Saw_Three_Ships&action=raw (LilyPond from
// the Oxford Book of Carols, 1928, in A flat; repeat and alternatives unfolded) and
// https://commons.wikimedia.org/wiki/File:3_Ships.mid (Yamahalion, B flat; melody track parsed note
// by note), with the Digital Tradition ABC,
// https://abcnotation.com/tunePage?a=sniff.numachi.com/~rickheit/dtrad/abc_dtrad.tar.gz/abc_dtrad/ISAW3SHP/0000
// (F, parsed), and Bramley and Stainer's Christmas Carols New and Old, No. 64,
// https://archive.org/details/carolsn00bram/page/n169 (G, read by eye). All agree on every bar (so
// does thesession.org tune 6494, setting 3). Stainer holds the last "morning" for a whole bar; we
// end on a crotchet that completes the pickup, as the Oxford Book and the ABCs do. Other tunes for
// these words (the pipe-and-tabor melody on Commons, thesession setting 1) differ.
//   I | saw three ships come | sailing in, On | Christmas Day, on | Christmas Day; I | saw three ships come |
//   sailing in, On | Christmas Day in the | morning. And | what was in those | ships all three, On |
//   Christmas Day, on | Christmas Day? And | what was in those | ships all three, On | Christmas Day in the | morning?
const I_SAW_THREE_SHIPS = {
  id: 'i-saw-three-ships',
  title: 'I Saw Three Ships',
  bpm: 108,
  meter: [6, 8],
  pickup: 0.5,
  pattern: 'lullaby',
  melody: `
    D4:.5 |
    G4:1 G4:.5 A4:1 B4:.5 | D5:1 B4:.5 A4:1 C5:.5 | B4:1 G4:.5 G4:1 B4:.5 | A4:1 F#4:.5 D4:1 D4:.5 |
    G4:1 G4:.5 A4:1 B4:.5 | D5:1 B4:.5 A4:1 C5:.5 | B4:1 G4:.5 G4:.5 A4:.5 B4:.5 | A4:1.5 G4:1 D4:.5 |
    G4:1 G4:.5 A4:1 B4:.5 | D5:1 B4:.5 A4:1 C5:.5 | B4:1 G4:.5 G4:1 B4:.5 | A4:1 F#4:.5 D4:1 D4:.5 |
    G4:1 G4:.5 A4:1 B4:.5 | D5:1 B4:.5 A4:1 C5:.5 | B4:1 G4:.5 G4:.5 A4:.5 B4:.5 | A4:1.5 G4:1`,
  chords:
    'G,D | G,D | G | D | G,D | G,D | Em,G | D,G | ' +
    'G,D | G,D | G | D | G,D | G,D | Em,G | D,G',
};

// While Shepherds Watched Their Flocks: the UK tune, "Winchester Old" (Este's Psalter, 1592), not
// Handel's "Christmas" (the US tune). F major, 4/4 (the hymnals' 4/2, note values halved). The tune
// is only 32 beats (~19 s), so it is played twice, as sung: verses 1 and 2.
// Sources: https://commons.wikimedia.org/wiki/File:While_Shepherds_Watched_Their_Flocks_(Winchester_Old).mid
// (Peter Gerloff, F; verse 1 from track 1 and verse 2 from track 3, parsed note by note; the file
// leaves a silent beat between verses, which we close so verse 2 starts as a pickup) and
// https://web.archive.org/web/20051101195133/http://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/MIDI/Winchester_Old.mid
// (SATB, F; soprano parsed note by note, its one verse compared with both of ours). Both agree on
// every bar, the dotted "shep-herds" and "an-gel" included. Also checked by eye against
// https://commons.wikimedia.org/wiki/File:While_Shepherds_Watched_Their_Flocks.jpg (Methodist Hymn
// and Tune Book, 1917, in 4/2), which agrees. Our own chords (simple triads).
//   While | shep- herds watched their | flocks by night, All | seat- ed on the | ground, The |
//   an- gel of the | Lord came down, And | glo- ry shone a- | round. "Fear | not," said he (for |
//   might- y dread Had | seized their trou- bled | mind); "Glad | tid- ings of great | joy I bring To |
//   you and all man- | kind."
const WHILE_SHEPHERDS = {
  id: 'while-shepherds',
  title: 'While Shepherds Watched Their Flocks',
  bpm: 100,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  melody: `
    F4:1 |
    A4:1.5 A4:.5 G4:1 F4:1 | Bb4:1 Bb4:1 A4:1 G4:1 | A4:1 C5:1 C5:1 B4:1 | C5:3 A4:1 |
    D5:1.5 C5:.5 Bb4:1 A4:1 | G4:1 F4:1 E4:1 A4:1 | G4:1 F4:1 F4:1 E4:1 | F4:3 F4:1 |
    A4:1.5 A4:.5 G4:1 F4:1 | Bb4:1 Bb4:1 A4:1 G4:1 | A4:1 C5:1 C5:1 B4:1 | C5:3 A4:1 |
    D5:1.5 C5:.5 Bb4:1 A4:1 | G4:1 F4:1 E4:1 A4:1 | G4:1 F4:1 F4:1 E4:1 | F4:3`,
  chords:
    'F,F,C,Dm | Bb,Bb,F,C | F,Am,C,G | C,C,C,F | Bb,Bb,Gm,F | C,Dm,A,Dm | C,Dm,Bb,C | F | ' +
    'F,F,C,Dm | Bb,Bb,F,C | F,Am,C,G | C,C,C,F | Bb,Bb,Gm,F | C,Dm,A,Dm | C,Dm,Bb,C | F',
};

// In the Bleak Midwinter: Holst's hymn tune "Cranham" (English Hymnal, 1906), not Darke's 1909
// anthem. F major, 4/4, no pickup. One verse.
// Sources: https://web.archive.org/web/20131010195758/http://openhymnal.org/Midi/In_The_Bleak_MidWinter-Cranham.mid
// (Open Hymnal Project, from the English Hymnal; verse 1 of the melody track parsed note by note) and
// https://www.mutopiaproject.org/ftp/HolstGT/cranham/cranham.ly (Soprano parsed note by note). Both
// agree on every note of verse 1. Also checked by eye against Holst's own 1906 page,
// https://commons.wikimedia.org/wiki/File:Cranham_Holst.png (English Hymnal no. 25), which agrees on
// every note; the first two bars also match the LilyPond excerpt in
// https://en.wikipedia.org/w/index.php?title=In_the_Bleak_Midwinter&action=raw.
// Where they differ: Mutopia (and the Open Hymnal, in brackets) add an upbeat A before the first and
// last lines, for later verses with an extra syllable; Holst's page has none and verse 1 does not
// sing it, so we leave it out. Both hold "-ter", "-ron" and "snow" (the A in bar 10) as minims;
// Holst writes a crotchet and a crotchet rest, which we follow. The chords are Holst's harmony,
// simplified (his Bb bass under "wa-ter like a" is played as G minor then D minor).
//   In the bleak mid- | win- ter, | frost- y wind made | moan, | Earth stood hard as | i- ron, |
//   wa- ter like a | stone; | Snow had fal- len, | snow on snow, | snow on | snow, |
//   In the bleak mid- | win- ter, | long a- | go.
const IN_THE_BLEAK_MIDWINTER = {
  id: 'in-the-bleak-midwinter',
  title: 'In the Bleak Midwinter',
  bpm: 88,
  meter: [4, 4],
  pickup: 0,
  pattern: 'oompah',
  melody: `
    A4:1.5 Bb4:.5 C5:1 A4:1 | G4:2 F4:1 r:1 | G4:1.5 A4:.5 G4:1 D4:1 | G4:3 r:1 |
    A4:1.5 Bb4:.5 C5:1 A4:1 | G4:2 F4:1 r:1 | G4:1 A4:1 G4:1.5 F4:.5 | F4:3 r:1 |
    Bb4:1.5 A4:.5 Bb4:1 C5:1 | D5:1 D5:1 A4:1 r:1 | C5:1 A4:1 G4:1 F4:1 | E4:3 r:1 |
    A4:1.5 Bb4:.5 C5:1 A4:1 | G4:2 F4:1 r:1 | G4:1 A4:1 G4:1.5 F4:.5 | F4:4`,
  chords:
    'F | Gm,Gm,Dm,Dm | Gm,Gm,Gm,Dm | Gm,Gm,C,C | F | Gm,Gm,Dm,Dm | Gm,Dm,C,C | F | ' +
    'Bb,Bb,Bb,F | Bb,Bb,Dm,Dm | F,Am,Gm,Bb | C | F | Gm,Gm,Dm,Dm | Gm,Dm,C,C | F',
};

// O Come, O Come, Emmanuel: the tune "Veni Emmanuel" that Helmore set to Neale's words in The Hymnal
// Noted (1851), in the barred form of Hymns Ancient and Modern (1861), as sung in UK churches and
// schools. E minor, 4/4 (the hymnals' minim is our beat). One verse and the refrain.
// Sources: https://www.mutopiaproject.org/ftp/Traditional/veniemma/veniemma.ly (Soprano, E minor, written
// in quavers; parsed note by note, values doubled) and Hymns Ancient and Modern (1861), Hymn 36, first
// tune, https://commons.wikimedia.org/wiki/File:O_come_O_come_Emmanuel_from_HAM_1861.jpg (scan, read by
// eye). Both agree on every bar. Two more sources have the same pitches but differ in rhythm, because the
// tune is free rhythm in some books: the Methodist Hymn Book (1933) on
// https://en.wikipedia.org/w/index.php?title=O_Come,_O_Come,_Emmanuel&action=raw does not hold the first
// "Emmanuel", and Peter Gerloff's https://commons.wikimedia.org/wiki/File:Veni,_veni,_Emmanuel.mid
// (D minor) holds the refrain's "Emmanuel" for three beats. We follow HAM, Mutopia and the Methodist
// book there: the refrain's "Emmanuel" runs straight on into "Shall come to thee", which leaves one
// two-beat bar (HAM puts a double bar after "el"), so this song lists each bar's length in `barBeats`.
// The chords are our own.
//   O | come, O come, Em- | man - - u- | el, And | ransom captive | Is - - ra- | el, That |
//   mourns in lonely | ex - ile | here, Un- | til the Son of | God - - ap- | pear. Re- |
//   joice! Re- | joice! Em- | man - - u- | el, Shall | come to thee, O | Is - - ra- | el.
const O_COME_EMMANUEL = {
  id: 'o-come-o-come-emmanuel',
  title: 'O Come, O Come, Emmanuel',
  bpm: 96,
  meter: [4, 4],
  pickup: 1,
  pattern: 'oompah',
  barBeats: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2, 4, 4, 4],
  melody: `
    E4:1 |
    G4:1 B4:1 B4:1 B4:1 | A4:1 C5:1 B4:1 A4:1 | G4:3 A4:1 |
    B4:1 G4:1 E4:1 G4:1 | A4:1 F#4:1 E4:1 D4:1 | E4:3 A4:1 |
    A4:1 E4:1 E4:1 F#4:1 | G4:2 F#4:1 E4:1 | D4:3 G4:1 |
    A4:1 B4:1 B4:1 B4:1 | A4:1 C5:1 B4:1 A4:1 | G4:3 D5:1 |
    D5:3 B4:1 | B4:3 B4:1 | A4:1 C5:1 B4:1 A4:1 | G4:1 A4:1 |
    B4:1 G4:1 E4:1 G4:1 | A4:1 F#4:1 E4:1 D4:1 | E4:3`,
  chords:
    'Em,G | Am,Am,G,D | G,G,G,D | Em,Em,C,C | D,B,Em,D | Em,Em,Em,Am | ' +
    'Am,Am,C,D | G,G,D,C | D,D,D,G | D,G,G,G | Am,Am,G,D | G | ' +
    'G | Em,Em,B,Em | Am,Am,G,D | G,D | Em,Em,C,C | D,B,Em,D | Em',
};

// Sussex Carol ("On Christmas night all Christians sing"): the traditional tune Vaughan Williams wrote
// down from Harriet Verrall of Monk's Gate, near Horsham, as in his Eight Traditional English Carols
// (1919). G major, 6/8. His one 9/8 bar ("News of our") is written here as a 6/8 bar and a 3/8 bar, so
// this song lists each bar's length in `barBeats` and the accompaniment keeps going through it. One
// verse; its first two lines are sung twice, as in every verse.
// Sources: three ABC transcriptions, all parsed note by note:
// https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/mirror/folkinfo.org/On_Christmas_Night_Sussex_Carol_/0000
// (from the BBC's Singing Together, autumn 1965; written in 6/4 with doubled values),
// https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/session/MM/__/On_Christmas_Night_Sussex_Carol-G,D-28-4w/0000
// (D. D. Anderson, after Vaughan Williams 1919) and
// https://abcnotation.com/tunePage?a=dmc.lizmilner.com/viewabc.vbhtml%3Ffile=Sussex+Carol/0002 (barred in
// 6/8 throughout, same notes). All three agree on every bar. Vaughan Williams's harmony is not public
// domain in the UK (he died in 1958), so the chords are our own simple triads.
//   On | Christmas night all | Christians sing, To | hear the news the | angels bring. On |
//   Christmas night all | Christians sing, To | hear the news the | angels bring. |
//   News of great | joy, news of great | mirth, | News of | our | merciful King's | birth.
const SUSSEX_CAROL = {
  id: 'sussex-carol',
  title: 'Sussex Carol',
  bpm: 96,
  meter: [6, 8],
  pickup: 0.5,
  pattern: 'lullaby',
  barBeats: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 1.5, 3, 3],
  melody: `
    D5:.5 |
    D5:1 B4:.5 C5:1 D5:.5 | B4:.5 A4:.5 G4:.5 A4:1 F#4:.5 | G4:1 G4:.5 A4:.5 B4:.5 C5:.5 | B4:1 A4:.5 G4:1 D5:.5 |
    D5:1 B4:.5 C5:1 D5:.5 | B4:.5 A4:.5 G4:.5 A4:1 F#4:.5 | G4:1 G4:.5 A4:.5 B4:.5 C5:.5 | B4:1 A4:.5 G4:1.5 |
    A4:1.5 A4:1 G4:.5 | A4:.5 B4:.5 C5:.5 D5:.5 C5:.5 B4:.5 | A4:3 |
    D5:1.5 E5:1.5 | D5:1.5 | C5:1 B4:.5 A4:.5 G4:.5 A4:.5 | G4:2.5`,
  chords:
    'G,C | G,D | G,D | G | G,C | G,D | G,D | G | ' +
    'D | Am,Am,C | D | G,C | G | Am,G,G | G',
};

// Here We Come A-Wassailing (the Wassail Song): the traditional English tune usually sung in the UK,
// the first tune in Shaw and Dearmer's English Carol Book (1913), not Martin Shaw's Leeds tune. D major
// (the sources are in E). The verse is in 6/8; the chorus is in common time in the sources and is
// written here in 2/4 with their note values halved, so the quaver keeps its speed across the change.
// This song lists each bar's length in `barBeats`: 3 for a 6/8 bar, 1.5 for "seen", 1 for the chorus's
// pick-up "Love and", 2 for a 2/4 bar. The 'lullaby' pattern plays root, third, fifth in a 2/4 bar.
// One verse and the chorus.
// Sources: https://en.wikipedia.org/w/index.php?title=Here_We_Come_A-wassailing&action=raw (LilyPond
// melody, parsed note by note) and The English Carol Book (1913), No. 14,
// https://web.archive.org/web/2019/http://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/Images/Shaw_Dearmer/Here_We_Come_14a.jpg
// (scan, read by eye). Both agree on every bar. Both print in brackets a pick-up before "Here" and a
// quaver after "green" that only later verses need; verse 1 leaves them out, and so do we.
// Bramley and Stainer's Christmas Carols New and Old (1871, No. 37; scan and a NoteWorthy MIDI of it
// on hymnsandcarolsofchristmas.com) has the same tune, chorus included, but sings "wand'ring" on two
// notes (A dotted crotchet, G crotchet) where both sources above have "wan-der-ing" on A, A, G. We
// follow the two sources above. The chords are our own (B minor on the B of "bless you", "send you").
//   Here we come a- | wassailing a- | mong the leaves so | green, | Here we come a- |
//   wandering, so | fair to be | seen. | Love and | joy come to | you, and to | you your wassail |
//   too, and God | bless you and | send you a | happy new | year, and God | send you a |
//   happy new | year.
const WASSAILING = {
  id: 'here-we-come-a-wassailing',
  title: 'Here We Come A-Wassailing',
  bpm: 100,
  meter: [6, 8],
  pickup: 0,
  pattern: 'lullaby',
  barBeats: [3, 3, 3, 3, 3, 3, 3, 1.5, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
  melody: `
    D4:1 E4:.5 F#4:1 E4:.5 | D4:1 E4:.5 F#4:1 E4:.5 | D4:1 A4:.5 A4:1 A4:.5 | A4:2.5 r:.5 |
    B4:1 B4:.5 A4:1 F#4:.5 | A4:1 A4:.5 G4:1 F#4:.5 | E4:1 D4:.5 E4:1 F#4:.5 | G4:1.5 |
    F#4:.5 G4:.5 |
    A4:1 D5:.5 B4:.5 | A4:1 F#4:.5 G4:.5 | A4:.5 A4:.5 D5:.5 B4:.5 | A4:1 F#4:.5 G4:.5 |
    A4:1 B4:.5 F#4:.5 | G4:.5 E4:.5 D4:.5 C#4:.5 | D4:.75 E4:.25 F#4:.5 D4:.5 | G4:1 F#4:.5 G4:.5 |
    A4:1 B4:.5 F#4:.5 | G4:.5 E4:.5 D4:.5 C#4:.5 | D4:2`,
  chords:
    'D | D | D | A | G,D | D,G | Em,A | G | D | ' +
    'D,G | D | D,G | A,D | D,Bm | Em,A | D | G,D | D,Bm | Em,A | D',
};

export const NEW_SONGS = [
  AWAY_IN_A_MANGER,
  O_COME_ALL_YE_FAITHFUL,
  HARK_THE_HERALD,
  DING_DONG_MERRILY,
  GOOD_KING_WENCESLAS,
  TWELVE_DAYS,
  GOD_REST_YE,
  HOLLY_AND_IVY,
  WE_THREE_KINGS,
  FIRST_NOWELL,
  JOY_TO_THE_WORLD,
  O_CHRISTMAS_TREE,
  O_LITTLE_TOWN,
  ONCE_IN_ROYAL,
  I_SAW_THREE_SHIPS,
  WHILE_SHEPHERDS,
  IN_THE_BLEAK_MIDWINTER,
  O_COME_EMMANUEL,
  SUSSEX_CAROL,
  WASSAILING,
];

// The phrase the quiz plays, in quarter-note beats from the start of the melody (pickup included):
// it starts on a melody note and ends where a phrase ends.
export const CLIPS = {
  // "Jingle bells, jingle bells, jingle all the way" (7.6 s)
  'jingle-bells': { from: 0, to: 16 },
  // "Deck the halls with boughs of holly, fa la la la la, la la la la" (8.6 s)
  'deck-the-halls': { from: 0, to: 16 },
  // "We wish you a merry Christmas" x3, "and a happy New Year" (10.4 s)
  'we-wish-you': { from: 0, to: 24 },
  // "Silent night, holy night" (10.9 s)
  'silent-night': { from: 0, to: 12 },
  // "Away in a manger, no crib for a bed" (7.8 s)
  'away-in-a-manger': { from: 0, to: 12 },
  // "O come, all ye faithful, joyful and triumphant" (9.6 s)
  'o-come-all-ye-faithful': { from: 0, to: 16 },
  // "Hark! the herald angels sing, glory to the newborn King" (9.2 s)
  'hark-the-herald': { from: 0, to: 16 },
  // "Glo-o-o-o-o-o-ria," the whole melisma (11.5 s)
  'ding-dong-merrily': { from: 32, to: 55 },
  // "Good King Wenceslas looked out on the feast of Stephen" (8.6 s)
  'good-king-wenceslas': { from: 0, to: 16 },
  // "Four calling birds, three French hens, two turtle doves, and a partridge in a pear tree" (10.2 s)
  'twelve-days': { from: 38, to: 55 },
  // "God rest ye merry, gentlemen, let nothing you dismay" (8.0 s)
  'god-rest-ye': { from: 0, to: 16 },
  // "The holly and the ivy, when they are both full grown" (7.2 s)
  'holly-and-the-ivy': { from: 0, to: 12 },
  // "We three kings of Orient are, bearing gifts we traverse afar" (7.7 s)
  'we-three-kings': { from: 0, to: 23 },
  // "The first Nowell the angel did say" (7.2 s)
  'the-first-nowell': { from: 0, to: 12 },
  // "Joy to the world, the Lord is come! Let earth receive her King" (10.1 s)
  'joy-to-the-world': { from: 0, to: 15.5 },
  // "O Christmas tree, O Christmas tree, how lovely are thy branches" (7.2 s)
  'o-christmas-tree': { from: 0, to: 12 },
  // "O little town of Bethlehem, how still we see thee lie" (10.0 s)
  'o-little-town': { from: 0, to: 16 },
  // "Once in royal David's city stood a lowly cattle shed" (10.9 s)
  'once-in-royal': { from: 0, to: 16 },
  // "I saw three ships come sailing in, on Christmas Day, on Christmas Day" (6.7 s)
  'i-saw-three-ships': { from: 0, to: 12 },
  // "While shepherds watched their flocks by night, all seated on the ground" (9.6 s)
  'while-shepherds': { from: 0, to: 16 },
  // "In the bleak midwinter, frosty wind made moan" (10.2 s)
  'in-the-bleak-midwinter': { from: 0, to: 15 },
  // "O come, O come, Emmanuel" (7.5 s)
  'o-come-o-come-emmanuel': { from: 0, to: 12 },
  // "On Christmas night all Christians sing, to hear the news the angels bring" (7.5 s)
  'sussex-carol': { from: 0, to: 12 },
  // "Here we come a-wassailing among the leaves so green" (6.9 s)
  'here-we-come-a-wassailing': { from: 0, to: 11.5 },
};

// 1 = most Year 4 children know it at once, 3 = they may know the words better than the tune.
export const DIFFICULTY = {
  'jingle-bells': 1,
  'we-wish-you': 1,
  'twelve-days': 1,
  'deck-the-halls': 2,
  'silent-night': 2,
  'away-in-a-manger': 2,
  'o-come-all-ye-faithful': 2,
  'we-three-kings': 2,
  'the-first-nowell': 2,
  'joy-to-the-world': 2,
  'o-christmas-tree': 2,
  'o-little-town': 2,
  'hark-the-herald': 3,
  'ding-dong-merrily': 3,
  'good-king-wenceslas': 3,
  'god-rest-ye': 3,
  'holly-and-the-ivy': 3,
  'once-in-royal': 3,
  'i-saw-three-ships': 3,
  'while-shepherds': 3,
  'in-the-bleak-midwinter': 3,
  'o-come-o-come-emmanuel': 3,
  'sussex-carol': 3,
  'here-we-come-a-wassailing': 3,
};
