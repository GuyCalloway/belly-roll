// How to approach the pub: a game plan, an in-person script, a message, and a poster blurb.

const fmtTime = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = ((h + 11) % 12) + 1;
  return m ? `${h12}:${String(m).padStart(2, "0")}${suffix}` : `${h12}${suffix}`;
};

export function approachPlan({ pub, traits = {}, format, night }) {
  const steps = [
    {
      when: "2 weeks before",
      title: "Go in as a customer",
      detail: `Have a drink in ${pub.name} on the night you're thinking of, around the time you'd start. Is it quiet? Is there a corner that seats 6–8 away from the door, the TV and the speakers? Who's behind the bar, and who's the manager or landlord?`,
    },
    {
      when: "Same visit",
      title: "Find out who decides",
      detail: "Ask the bar staff, casually: 'Who looks after music or events here?' Get a name and when they're usually in. Bar staff can't say yes, but they can tell you the best time to catch the person who can.",
    },
    {
      when: "1–2 weeks before",
      title: "Make the pitch in person, at a quiet time",
      detail: "Go back mid-afternoon on a weekday, never on a busy evening. Buy a drink first. Bring one other musician if you can: two people looks like a session, one looks like a busker. Keep it under two minutes (script below).",
    },
    {
      when: "Before night one",
      title: "Line up your players",
      detail: "Get firm promises from at least 3 others to come to the first four nights. An empty corner on week one kills a session. Post it in local trad/folk groups, music shops and Comhaltas/folk club lists.",
    },
    {
      when: "Night one",
      title: "Arrive early and be easy to host",
      detail: `Arrive 20 minutes early, arrange the chairs and start on time (${fmtTime(night.start)}). Buy drinks at the bar, not from outside. Keep it acoustic and gentle. Thank the staff when you leave.`,
    },
    {
      when: "After 4 weeks",
      title: "Review it together",
      detail: "Ask the landlord how the till looked on session nights compared with before. If it's working, agree to make it a regular night and get it on their chalkboard and socials. That's the moment to raise drinks or a small fee for the core players, if you want to.",
    },
  ];

  const tips = [
    "Lead with what's in it for them: people in the door on a slow night, buying drinks, staying later.",
    "Ask for nothing up front: no fee and no free drinks. Offer a 4-week trial with no strings.",
    "Promise it stays acoustic and never takes over the bar. Landlords' biggest fear is noise and complaints.",
    "Have a specific night and start time ready. 'Tuesdays, 9 till 11:30' gets a yes far more easily than 'sometime'.",
    "Leave a phone number on paper. Don't make them chase you.",
  ];
  if (traits.sports) tips.push("Show you've thought about match nights: offer to skip them or move to the snug.");
  if (traits.foodLed) tips.push("Reassure them you'll start after food service and won't take tables diners need.");
  if (traits.tradMusic) tips.push("If there's already a session here, talk to its regulars first. Pitch a different night or a slow session that feeds theirs, never a rival one.");
  if (!traits.liveMusic) tips.push("They may never have had music before. Say 'a few friends playing old tunes in the corner', not 'a gig'.");

  const legal = [
    "In England and Wales, the Live Music Act means unamplified live music between 8am and 11pm normally needs no extra entertainment licence in a licensed pub. In Scotland and Ireland, rules depend on the pub's licence, so let the landlord confirm.",
    "Traditional tunes and songs are generally public domain, but the pub may still hold PRS/PPL (UK) or IMRO (Ireland) licences. That's their side, not yours.",
    "Rules vary by country and council. The landlord knows their licence, so ask: 'Is acoustic music OK on your licence?'",
  ];

  return { steps, tips, legal };
}

export function inPersonScript({ pub, profile = {}, format, night, contactName }) {
  const name = profile.name || "[your name]";
  const who = contactName ? `Hi ${contactName},` : "Hi, are you the manager?";
  const instrument = profile.instrument ? ` I play ${withArticle(profile.instrument)}` : "";
  return `${who} I'm ${name}.${instrument} and I'm one of a few ${tradAdjective(profile.tradition)} musicians looking for a home for a regular session.

We love ${pub.name}, and we think it'd suit a ${format.noun || format.name.toLowerCase()}: six to ten of us sitting in the corner playing ${format.id === "song" ? "and singing old songs" : "old tunes"}, all acoustic, nothing loud. It brings people in on a quiet night. Musicians, their friends and people who stop to listen all buy drinks and stay late.

We were thinking ${night.day}s from ${fmtTime(night.start)}. We're not asking for anything: no fee, no free drinks. Could we try it for four weeks and see how the till looks? If it's not working for you, no hard feelings.

Here's my number, so have a think and let me know.`;
}

export function messageDraft({ pub, profile = {}, format, night, contactName }) {
  const name = profile.name || "[your name]";
  const greeting = contactName ? `Hi ${contactName},` : `Hi ${pub.name} team,`;
  return `Subject: Weekly acoustic music session on ${night.day}s?

${greeting}

I'm ${name}, a local ${musicianNoun(profile.instrument)}. I'd love to start a ${format.noun || format.name.toLowerCase()} at ${pub.name}: a relaxed, all-acoustic gathering of local musicians playing traditional ${format.id === "song" ? "songs" : "tunes"} in a corner of the bar.

What it would look like:
• ${night.day}s, ${fmtTime(night.start)} to around ${fmtTime(addMinutes(night.start, format.duration))}
• 6–10 players, unamplified, never louder than the bar's chat
• We'd promote it ourselves to local music groups and bring people in on what's usually a quieter night

We're not asking for a fee or free drinks, just a corner and the background music off. Could we try four weeks and then see how it's gone?

I'll drop in to say hello in person, but you can reach me at [phone/email] in the meantime.

Thanks,
${name}`;
}

export function posterBlurb({ pub, format, night, profile = {} }) {
  const trad = { irish: "Irish trad", scottish: "Scottish trad", oldtime: "Old-time", mixed: "Trad & folk" }[profile.tradition] || "Trad";
  return `${trad.toUpperCase()} ${format.id === "song" ? "SINGAROUND" : "SESSION"}
${pub.name}
Every ${night.day} · ${fmtTime(night.start)}

${format.tagline}
All musicians and singers welcome. Bring an instrument, a song, or just your ears.
${format.id === "slow" ? "Tunes taught slowly by ear. Complete beginners welcome." : "Pull up a chair and join in."}`;
}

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

export function tradAdjective(tradition) {
  return { irish: "Irish trad", scottish: "Scottish trad", oldtime: "old-time", mixed: "traditional" }[tradition] || "traditional";
}

function withArticle(word) {
  return (/^[aeiou]/i.test(word) ? "an " : "a ") + word;
}

export { fmtTime };
