// How to approach the venue: a game plan, tips, licensing pointers, an in-person script, a message and a poster.
// Everything adapts to the venue type (pub, café, hall, library, arts centre), the goal and the style.
import { styleOf, goalOf } from "./data/styles.js";
import { VENUE_TYPES } from "./venues.js";

export const fmtTime = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = ((h + 11) % 12) + 1;
  return m ? `${h12}:${String(m).padStart(2, "0")}${suffix}` : `${h12}${suffix}`;
};

export function addMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (h * 60 + m + mins) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function musicianNoun(instrument) {
  if (!instrument) return "musician";
  if (/^(voice|vocals?|singing|singer)$/i.test(instrument.trim())) return "singer";
  return `${instrument.trim()} player`;
}

function withArticle(word) {
  // "a ukulele", "a euphonium", "an accordion"
  return (/^[aeiou]/i.test(word) && !/^(u[bkst]|uni|eu)/i.test(word) ? "an " : "a ") + word;
}

const venueInfo = (venue) => VENUE_TYPES[venue.type] || VENUE_TYPES.pub;
const groupOf = (venue, traits) => traits?.group || venueInfo(venue).group;

export function describeFormat(format, style) {
  return (format.pitchLine || format.noun).replace("{playing}", styleOf(style).playing);
}

// ---- Game plan ----------------------------------------------------------

export function approachPlan({ venue, traits = {}, format, night, profile = {} }) {
  const group = groupOf(venue, traits);
  const info = venueInfo(venue);
  const st = styleOf(profile.style);
  const goal = profile.goal || "community";
  const when = `${night.day}s at ${fmtTime(night.start)}`;
  const recruit = {
    when: "Before night one",
    title: "Line up your players",
    detail: `Get firm promises from at least 3 others to come to the first four nights. An empty room on week one kills a jam. Post it with ${st.recruit}.${goal === "budding" ? " Teachers are your best recruiters for learners, so ask them to tell their students." : ""}`,
  };
  const review = (span) => ({
    when: span,
    title: "Review it together",
    detail: group === "pub" || group === "cafe"
      ? "Ask how takings looked on jam nights compared with before. If it's working, make it a regular night and get it on their chalkboard and socials. That's the moment to raise drinks or a fee for core players, if you want to."
      : "Look at numbers and money together. If it's working, book the next block, get it into their listings or newsletter, and consider applying for a small grant to cover hire.",
  });
  const nightOne = {
    when: "Night one",
    title: "Arrive early and be easy to host",
    detail: `Arrive 20 minutes early, set out the chairs in a circle and start on time (${fmtTime(night.start)}). ${format.amplified ? "Soundcheck quietly before people arrive and keep the volume where people can still talk. " : "Keep it acoustic and gentle. "}${goal === "budding" ? "Greet newcomers at the door and sit them next to a confident player. " : ""}Thank the staff when you leave, and leave the room as you found it.`,
  };

  let steps;
  switch (group) {
    case "pub":
      steps = [
        { when: "2 weeks before", title: "Go in as a customer", detail: `Have a drink in ${venue.name} on the night you're thinking of, around the time you'd start. Is it quiet? Is there a corner or back room that seats 6–10 away from the door, the TV and the speakers? Who's the ${info.contact}?` },
        { when: "Same visit", title: "Find out who decides", detail: "Ask the bar staff, casually: 'Who looks after music or events here?' Get a name and when they're usually in. Bar staff can't say yes, but they can tell you when to catch the person who can." },
        { when: "1–2 weeks before", title: "Make the pitch in person, at a quiet time", detail: "Go back mid-afternoon on a weekday, never on a busy evening. Buy a drink first. Bring one other musician: two people looks like a jam, one looks like a busker. Keep it under two minutes (script below)." },
        recruit, nightOne, review("After 4 weeks"),
      ];
      break;
    case "cafe":
      steps = [
        { when: "2 weeks before", title: "Visit at a quiet time", detail: `Have a coffee at ${venue.name} and look at the space. Could 8–12 people sit in a circle? Is it open in the evenings, or would they open specially? A weekend morning may suit better.` },
        { when: "Same visit", title: "Talk to the owner", detail: "Independent cafés are usually owner-run, so you can often pitch on the spot. Pick a moment with no queue." },
        { when: "1 week before", title: "Agree the practical details", detail: "Agree who opens and locks up, whether they'll staff the counter, and the finish time. Offer to put chairs back and keep it acoustic." },
        recruit, nightOne, review("After 4 weeks"),
      ];
      break;
    case "hall":
      steps = [
        { when: "3–4 weeks before", title: "Ask about room hire", detail: `Phone or email the ${info.contact} at ${venue.name}. Ask about rates (is there a community-group discount?), which weeknights are free, block bookings by term, kettle/kitchen use, and whether you can store a PA or music stands on site.` },
        { when: "Before booking", title: "Visit and check the room", detail: `Check the acoustics: carpet and curtains are good, while a bare sports hall or mirrored studio echoes, so ask for a smaller room or bring rugs. Look at power sockets, chairs, parking, step-free access, and any noise curfew for neighbours.${venue.type === "gym" ? " In a leisure centre, ask for a studio away from the weights room and its music." : ""}` },
        { when: "Before booking", title: "Sort the paperwork", detail: `Most halls ask hirers for public liability insurance (often £5m). Musicians' Union membership or a group policy can cover it. ${goal === "budding" || format.id === "family" ? "If under-18s will come, write a simple safeguarding policy and keep a sign-in sheet. Children stay with a parent or carer." : "Keep a simple sign-in sheet for fire safety."}` },
        { when: "When booking", title: "Make the money work", detail: `${info.money} Ten people at £4 covers most community rooms. A tea-and-biscuits tin helps too.` },
        recruit, nightOne, review("End of the first term"),
      ];
      break;
    case "library":
      steps = [
        { when: "4–6 weeks before", title: "Email the events librarian", detail: `Libraries plan events programmes weeks ahead. Email ${venue.name}'s ${info.contact} with a short proposal: what the event is, who it's for, how long it runs and who's leading it.` },
        { when: "Follow-up", title: "Fit their mission", detail: "Frame it around learning, wellbeing, reducing isolation or family literacy, because that's what library events are funded for. Offer a free trial session." },
        { when: "Before night one", title: "Check the practical details", detail: "Ask about room size, how late they can stay open, and noise levels next to study areas. If children will attend, they may ask for a DBS check (or local equivalent) and a safeguarding policy." },
        recruit, nightOne, review("After 4–6 sessions"),
      ];
      break;
    case "arts":
    default:
      steps = [
        { when: "4–8 weeks before", title: "Study their programme", detail: `Look at what ${venue.name} already runs: classes, gigs, community projects. Find the ${info.contact} and see where a regular jam fits.` },
        { when: "Then", title: "Send a short proposal", detail: `Write one page: the format, who it's for (${goalOf(goal).label.toLowerCase()}), who's leading it with a link to you playing, expected numbers, and what you need (room, PA, slot in their listings).` },
        { when: "Negotiate", title: "Agree the money", detail: `${info.money}${goal === "pro" ? " For a pro session, a door charge split with the venue, or a small fee for the house players, is normal." : ""}` },
        recruit, nightOne, review("After the first run"),
      ];
  }

  return { steps, tips: tips({ venue, traits, format, profile, group, when }), legal: legal({ group, format, profile }) };
}

function tips({ traits, format, profile, group, when }) {
  const goal = profile.goal || "community";
  const list = [
    group === "pub" || group === "cafe"
      ? "Lead with what's in it for them: people in the door on a slow night, buying drinks, staying later."
      : "Lead with what's in it for them: a reliable regular booking, community engagement for their reports and funders, and new faces through the door.",
    goalOf(goal).pitchAngle,
    group === "pub" || group === "cafe"
      ? "Ask for nothing up front: no fee and no free drinks. Offer a 4-week trial with no strings."
      : "Offer a short trial block first so neither side is committed long-term.",
    format.amplified
      ? "Promise sensible volume and a hard finish time. Noise complaints are every venue's biggest fear. Offer to do a volume test with them."
      : "Promise it stays acoustic and never takes over the room. Noise complaints are every venue's biggest fear.",
    `Have a specific night and time ready. '${when}' gets a yes far more easily than 'sometime'.`,
    "Leave a phone number on paper. Don't make them chase you.",
  ];
  if (format.amplified) list.push("Offer to bring all your own gear (PA, amps, drum kit) and to pack it away every week, unless they'll let you store it.");
  if (traits.sports) list.push("Show you've thought about match nights: offer to skip them or use a back room.");
  if (traits.foodLed) list.push("Reassure them you'll start after food service and won't take tables diners need.");
  if (traits.genreMatch) list.push("If there's already a jam here, talk to its regulars first. Pitch a different night, or a learners' slot that feeds theirs, never a rival one.");
  if (!traits.liveMusic && group === "pub") list.push("They may never have had music before. Say 'a few friends playing music in the corner', not 'a gig'.");
  if (goal === "pro") list.push("Bring a short video of you playing. It shows the standard and makes the conversation about a fee easier later.");
  if (goal === "budding") list.push("Show you'll look after newcomers: name badges, chord sheets and a 'first-timer buddy'.");
  if (goal === "community") list.push("Mention you'll promote it to local groups, schools and residents' associations, and that everyone is welcome to listen for free.");
  return list;
}

function legal({ group, format, profile }) {
  const songs = styleOf(profile.style).family === "songs";
  const list = [];
  if (group === "pub") {
    list.push("In England and Wales, the Live Music Act means live music between 8am and 11pm in a licensed pub normally needs no extra entertainment licence: unamplified for any audience, amplified for up to 500. In Scotland, Ireland and elsewhere, it depends on the venue's licence, so let them confirm.");
  } else {
    list.push("Community buildings, halls and schools usually allow live music between 8am and 11pm without an entertainment licence (England and Wales). Elsewhere, ask the venue what their licence or terms of hire allow.");
  }
  list.push(songs
    ? "Playing covers of copyrighted songs means the venue needs a music licence: TheMusicLicence (PRS for Music + PPL) in the UK, IMRO in Ireland, ASCAP/BMI/SESAC in the US. Most venues with regular music already have one, but ask."
    : "Traditional tunes are generally public domain, but the venue may still hold a PRS/PPL (UK) or IMRO (Ireland) licence. That's their side, not yours.");
  if (group === "hall" || group === "library" || group === "arts") {
    list.push("Expect to show public liability insurance as a hirer. Musicians' Union membership includes cover, or look at group policies for community music.");
  }
  if (format.id === "family" || profile.goal === "budding") {
    list.push("If under-18s attend, have a simple safeguarding policy, keep children with a parent or carer, and check whether leaders need a background check (DBS in the UK).");
  }
  list.push("Rules vary by country and council. The venue knows its licence, so ask: 'Is live music OK under your licence or hire terms?'");
  return list;
}

// ---- What to say --------------------------------------------------------

const ASK = {
  pub: "We're not asking for anything: no fee, no free drinks. Could we try it for four weeks and see how the till looks? If it's not working for you, no hard feelings.",
  cafe: "We're not asking for a fee. We'd just need you open for the evening, and the group will keep the counter busy. Could we try it for four weeks?",
  hall: "We'd like to book a room for a regular evening. Is there a community-group rate? We'd start with a block of six weeks and cover the hire with a small sub from people who come.",
  library: "Could it be part of your events programme? We'd run it for free, and it fits learning, wellbeing and bringing people together.",
  arts: "We'd love to talk about a room and a slot in your listings. We're open to room hire or a door split, whatever suits.",
};

const OPENER = {
  pub: (c) => (c ? `Hi ${c},` : "Hi, are you the manager?"),
  cafe: (c) => (c ? `Hi ${c},` : "Hi, are you the owner?"),
  hall: (c) => (c ? `Hi ${c},` : "Hi, I'm looking to book a room for a regular music group."),
  library: (c) => (c ? `Hi ${c},` : "Hi, who looks after events here?"),
  arts: (c) => (c ? `Hi ${c},` : "Hi, who looks after programming here?"),
};

function shape(format) {
  if (format.id === "openmic") return "local performers taking turns, 2–3 songs each, with a small PA kept at a sensible volume";
  if (format.id === "bandjam") return "a house band with local players sitting in, volume kept sensible and finished on time";
  if (format.id === "family") return "families, kids and learners playing and singing together for a couple of hours";
  return "six to twelve of us in a circle, all acoustic, nothing loud";
}

export function inPersonScript({ venue, traits, profile = {}, format, night, contactName }) {
  const group = groupOf(venue, traits);
  const name = profile.name || "[your name]";
  const instrument = profile.instrument ? ` I play ${withArticle(profile.instrument)}` : "";
  const st = styleOf(profile.style);
  const goal = goalOf(profile.goal);
  return `${OPENER[group](contactName)} I'm ${name}.${instrument} and I'm one of a few ${st.adjective} musicians looking for a home for a regular ${format.noun}.

We think ${venue.name} would suit ${describeFormat(format, profile.style)}: ${shape(format)}. ${goal.pitchAngle}

We were thinking ${night.day}s from ${fmtTime(night.start)}. ${ASK[group]}

Here's my number, so have a think and let me know.`;
}

export function messageDraft({ venue, traits, profile = {}, format, night, contactName }) {
  const group = groupOf(venue, traits);
  const name = profile.name || "[your name]";
  const greeting = contactName ? `Hi ${contactName},` : `Hi ${venue.name} team,`;
  const goal = goalOf(profile.goal);
  const bullets = [
    `${night.day}s, ${fmtTime(night.start)} to around ${fmtTime(addMinutes(night.start, format.duration))}`,
    format.amplified ? "Small PA, our own gear, volume well below a band gig" : "All acoustic, never louder than the room's chat",
    `Aimed at ${goal.label.toLowerCase()}: ${goal.blurb.charAt(0).toLowerCase()}${goal.blurb.slice(1)}`,
    "We'll promote it ourselves to local music groups and bring new people in",
  ];
  return `Subject: A regular ${format.noun} at ${venue.name}?

${greeting}

I'm ${name}, a local ${musicianNoun(profile.instrument)}. I'd love to start ${describeFormat(format, profile.style)} at ${venue.name}.

What it would look like:
${bullets.map((b) => "• " + b).join("\n")}

${ASK[group]}

I'll drop in to say hello in person, but you can reach me at [phone/email] in the meantime.

Thanks,
${name}`;
}

export function posterBlurb({ venue, traits, format, night, profile = {} }) {
  const group = groupOf(venue, traits);
  const st = styleOf(profile.style);
  const title = format.id === "openmic" ? "OPEN MIC NIGHT"
    : format.id === "family" ? "FAMILY MUSIC AFTERNOON"
    : format.id === "song" ? "SINGAROUND"
    : format.id === "workshop" ? `${st.poster} · WORKSHOP & JAM`
    : st.poster;
  const money = group === "hall" ? "\n£3–5 on the door · tea & biscuits" : group === "library" ? "\nFree" : "";
  return `${title}
${venue.name}
Every ${night.day} · ${fmtTime(night.start)}

${format.tagline}
${goalOf(profile.goal).posterLine}
Bring an instrument, a song, or just your ears.${money}`;
}
