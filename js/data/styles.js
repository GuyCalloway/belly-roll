// Music styles and jam goals. Everything style- or goal-specific in the app reads from here,
// so adding a style is mostly a matter of adding an entry and some songs.

// family: "trad" = tune-based (sets of jigs/reels etc.), "songs" = song-based jams.
// genre: regex matched against a pub's OpenStreetMap music tags.
// lookup: where tune/song links go.
export const STYLES = {
  irish: {
    label: "Irish trad", group: "Traditional", family: "trad", adjective: "Irish trad",
    playing: "Irish tunes and songs", poster: "IRISH TRAD SESSION", event: "session",
    genre: /irish|celtic|trad|folk|session/, lookup: "thesession",
    recruit: "local trad groups, Comhaltas branches, music shops and classes",
  },
  scottish: {
    label: "Scottish trad", group: "Traditional", family: "trad", adjective: "Scottish trad",
    playing: "Scottish tunes and songs", poster: "SCOTTISH TRAD SESSION", event: "session",
    genre: /scottish|celtic|trad|folk|session/, lookup: "thesession",
    recruit: "local trad groups, fiddle and pipe clubs, Fèis groups and music shops",
  },
  oldtime: {
    label: "Old-time (American)", group: "Traditional", family: "trad", adjective: "old-time",
    playing: "old-time fiddle tunes", poster: "OLD-TIME JAM", event: "jam",
    genre: /old.?time|bluegrass|americana|folk/, lookup: "thesession",
    recruit: "old-time and bluegrass groups, banjo/fiddle teachers and music shops",
  },
  mixed: {
    label: "Trad mix", group: "Traditional", family: "trad", adjective: "traditional",
    playing: "traditional tunes and songs", poster: "TRAD & FOLK SESSION", event: "session",
    genre: /folk|trad|irish|celtic|scottish|session|bluegrass|old.?time/, lookup: "thesession",
    recruit: "local trad and folk groups, music shops and classes",
  },
  folk: {
    label: "Folk & acoustic", group: "Song-based", family: "songs", adjective: "folk",
    playing: "folk songs and acoustic covers", poster: "FOLK & ACOUSTIC NIGHT", event: "song circle",
    genre: /folk|acoustic|singer|songwriter|americana|country/, lookup: "chords",
    recruit: "folk clubs, open-mic regulars, ukulele groups and guitar shops",
  },
  pop: {
    label: "Pop covers", group: "Song-based", family: "songs", adjective: "acoustic pop",
    playing: "singalong pop songs", poster: "ACOUSTIC SINGALONG", event: "jam",
    genre: /pop|acoustic|cover|karaoke/, lookup: "chords",
    recruit: "open-mic groups, ukulele clubs, community choirs and local music Facebook groups",
  },
  blues: {
    label: "Blues", group: "Song-based", family: "songs", adjective: "blues",
    playing: "blues standards", poster: "BLUES JAM", event: "blues jam",
    genre: /blues|soul|r&b|rhythm/, lookup: "chords",
    recruit: "the local blues society, guitar shops, jam-night groups and regulars at other blues jams",
  },
  rock: {
    label: "Rock & indie", group: "Song-based", family: "songs", adjective: "rock",
    playing: "rock and indie covers", poster: "ROCK JAM NIGHT", event: "jam night",
    genre: /rock|indie|punk|metal|alternative/, lookup: "chords",
    recruit: "rehearsal studios, guitar shops, music colleges and band-finder groups",
  },
  jazz: {
    label: "Jazz", group: "Song-based", family: "songs", adjective: "jazz",
    playing: "jazz standards", poster: "JAZZ JAM", event: "jazz jam",
    genre: /jazz|swing|bebop|latin/, lookup: "chords",
    recruit: "music colleges, jazz societies, big bands and local teachers",
  },
  country: {
    label: "Country & bluegrass", group: "Song-based", family: "songs", adjective: "country and bluegrass",
    playing: "country and bluegrass songs", poster: "COUNTRY & BLUEGRASS PICKIN'", event: "pickin' circle",
    genre: /country|bluegrass|americana|western/, lookup: "chords",
    recruit: "bluegrass associations, line-dance clubs, banjo/mandolin teachers and music shops",
  },
  anything: {
    label: "Anything goes", group: "Song-based", family: "songs", adjective: "local",
    playing: "whatever people bring: folk, pop, blues, the lot", poster: "OPEN JAM NIGHT", event: "jam",
    genre: /folk|acoustic|pop|blues|rock|jazz|country|cover/, lookup: "chords",
    recruit: "open-mic regulars, music shops, teachers, choirs and local music groups",
  },
};

export const GOALS = {
  budding: {
    label: "Budding musicians",
    blurb: "A friendly place for learners and nervous first-timers to play in public.",
    pitchAngle: "It gives new and learning musicians somewhere to play, and they become your regulars as they get better.",
    posterLine: "Beginners and learners especially welcome. Nobody is too new.",
  },
  pro: {
    label: "Pro local session",
    blurb: "A high-standard session that local players and listeners come out for.",
    pitchAngle: "It's a quality night of live music with strong local players that people will come out to hear.",
    posterLine: "Top local players. Pull up a chair and listen, or join in.",
  },
  community: {
    label: "Community",
    blurb: "Everyone welcome: players, singers, families and listeners.",
    pitchAngle: "It brings the neighbourhood in. Players, singers, friends and families all come along, and it gives the pub a regular social night.",
    posterLine: "Everyone welcome: players, singers and listeners. Bring a friend.",
  },
};

export const styleOf = (id) => STYLES[id] || STYLES.irish;
export const goalOf = (id) => GOALS[id] || GOALS.community;
