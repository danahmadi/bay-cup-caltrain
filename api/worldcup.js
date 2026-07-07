// Bay Area World Cup 2026 + Caltrain "crush window" API.
//
// All six matches are at Levi's Stadium / "San Francisco Bay Area Stadium",
// Santa Clara. Caltrain doesn't reach the stadium directly: fans ride
// SOUTHBOUND Caltrain from San Francisco to Mountain View, then transfer to
// VTA Orange Line -> Great America (2-min walk). So the "crush" in the city
// and on the trains is driven by southbound trains that arrive Mountain View
// in time to make kickoff (with a transfer buffer for VTA + walk).

const CALTRAIN = require("../caltrain.js");
const TZ = "America/Los_Angeles";

// The whole tournament runs in summer => Pacific Daylight Time (UTC-7).
const PT_OFFSET = "-07:00";

// Minutes needed from Mountain View arrival to be in your seat at kickoff
// (wait for VTA Orange Line + ~22 min ride to Great America + walk + entry).
const TRANSFER_MIN = 45;
// How far before kickoff we consider trains part of the match crush.
const LOOKBACK_MIN = 180;

// Bay Area matches (kickoffs in local Pacific time). Round of 32 teams TBD.
const MATCHES = [
  { date: "2026-06-13", time: "12:00", a: "Qatar", b: "Switzerland", flagA: "🇶🇦", flagB: "🇨🇭", stage: "Group B" },
  { date: "2026-06-16", time: "21:00", a: "Austria", b: "Jordan", flagA: "🇦🇹", flagB: "🇯🇴", stage: "Group J" },
  { date: "2026-06-19", time: "20:00", a: "Türkiye", b: "Paraguay", flagA: "🇹🇷", flagB: "🇵🇾", stage: "Group D" },
  { date: "2026-06-22", time: "20:00", a: "Jordan", b: "Algeria", flagA: "🇯🇴", flagB: "🇩🇿", stage: "Group J" },
  { date: "2026-06-25", time: "19:00", a: "Paraguay", b: "Australia", flagA: "🇵🇾", flagB: "🇦🇺", stage: "Group D" },
  { date: "2026-07-01", time: "17:00", a: "TBD", b: "TBD", flagA: "⚽", flagB: "⚽", stage: "Round of 32" },
];

function ymdInLA(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}
function weekdayOf(ymd) {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay(); // 0 Sun ... 6 Sat
}
function isWeekend(ymd) {
  const d = weekdayOf(ymd);
  return d === 0 || d === 6;
}
function weekdayLabel(ymd) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long" })
    .format(new Date(`${ymd}T12:00:00Z`));
}
function weekdayShort(ymd) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" })
    .format(new Date(`${ymd}T12:00:00Z`));
}
function dateLabel(ymd) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "long", day: "numeric" })
    .format(new Date(`${ymd}T12:00:00Z`));
}
function toMin(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
function iso(ymd, hhmm) {
  return `${ymd}T${hhmm}:00${PT_OFFSET}`;
}
function timeLabel(ymd, hhmm) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hour: "numeric", minute: "2-digit",
  }).format(new Date(iso(ymd, hhmm)));
}

function buildMatch(m, todayYmd, nowMs) {
  const set = isWeekend(m.date) ? CALTRAIN.weekend : CALTRAIN.weekday;
  const kickMin = toMin(m.time);
  const cutoff = kickMin - TRANSFER_MIN;     // latest MtV arrival that makes kickoff
  const earliest = kickMin - LOOKBACK_MIN;   // start of the "crush" lookback

  const trains = set
    .map((t) => ({ ...t, depMin: toMin(t.dep), arrMin: toMin(t.arr) }))
    // keep same-day daytime trains (ignore post-midnight wrap)
    .filter((t) => t.arrMin >= t.depMin)
    .filter((t) => t.arrMin >= earliest && t.arrMin <= cutoff)
    .sort((x, y) => x.depMin - y.depMin)
    .map((t) => ({
      dep: timeLabel(m.date, t.dep),
      arr: timeLabel(m.date, t.arr),
      depISO: iso(m.date, t.dep),
      arrISO: iso(m.date, t.arr),
      route: t.route,
    }));

  const kickoffISO = iso(m.date, m.time);
  const kickoffMs = new Date(kickoffISO).getTime();
  const last = trains[trains.length - 1] || null;

  return {
    date: m.date,
    weekday: weekdayLabel(m.date),
    weekdayShort: weekdayShort(m.date),
    dateLabel: dateLabel(m.date),
    isWeekendDay: isWeekend(m.date),
    stage: m.stage,
    teamA: m.a, teamB: m.b, flagA: m.flagA, flagB: m.flagB,
    matchup: `${m.a} vs ${m.b}`,
    kickoffISO,
    kickoffLabel: timeLabel(m.date, m.time),
    isToday: m.date === todayYmd,
    isPast: kickoffMs < nowMs,
    transferMin: TRANSFER_MIN,
    trains,
    trainCount: trains.length,
    crushStartISO: trains.length ? trains[0].depISO : null,
    crushEndISO: last ? last.depISO : null,
    lastTrain: last, // last southbound train from SF that still makes kickoff
  };
}

module.exports = async (req, res) => {
  try {
    const todayYmd = ymdInLA();
    const nowMs = Date.now();

    const matches = MATCHES.map((m) => buildMatch(m, todayYmd, nowMs));

    // Default selection: today's match, else the next upcoming, else last one.
    let defaultIndex = matches.findIndex((m) => m.isToday);
    if (defaultIndex === -1) defaultIndex = matches.findIndex((m) => !m.isPast);
    if (defaultIndex === -1) defaultIndex = matches.length - 1;

    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Content-Type", "application/json");
    res.status(200).json({
      generatedAt: new Date().toISOString(),
      timezone: TZ,
      venue: "San Francisco Bay Area Stadium · Santa Clara",
      transferNote: "Caltrain to Mountain View, then VTA Orange Line to Great America",
      defaultIndex,
      matches,
    });
  } catch (err) {
    res.status(500).json({ error: String(err && err.message ? err.message : err) });
  }
};
