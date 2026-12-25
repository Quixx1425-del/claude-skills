import { addReputation, between, book, clamp, dayOf, newId, notify, pick, rand } from './core';
import { fail, OK, type ActiveJob, type GameState, type JobOffer, type Result, type Skill } from './types';
import { skillLevel } from './work';

export const SKILL_LABEL: Record<Skill, string> = { design: 'Design', text: 'Text', data: 'Daten', code: 'Code' };
export const MAX_JOBS = 3;

const CLIENTS = [
  'Bäckerei Lindner', 'Praxis Dr. Okafor', 'Radwerk Süd', 'Hofladen Behrens', 'Studio Mirabell', 'Tischlerei Kranz',
  'Café Nordlicht', 'Yogaraum Isar', 'Autohaus Petrov', 'Verlag Halbmond', 'Kletterhalle Grat', 'Steuerbüro Yıldız',
  'Weingut Sauer', 'Fahrschule Tempo', 'Zoohandlung Pfote', 'Architekten Brandt & Ito',
];
/** Jede Vorlage: Schwierigkeit 1–5, Titel und das, was der Kunde wirklich will. */
const TEMPLATES: Record<Skill, [difficulty: number, title: string, brief: string][]> = {
  design: [
    [1, 'Speisekarte neu setzen', 'Vier Seiten, zwei Schriften, bis zum Wochenende druckfertig.'],
    [1, 'Visitenkarten für das Team', 'Logo ist da, es fehlen Layout und Druckdaten.'],
    [2, 'Social-Media-Vorlagen', 'Zehn Vorlagen, die auch ohne Designkenntnis gut aussehen.'],
    [3, 'Logo und Farbwelt', 'Wir sind raus aus Clipart. Drei Entwürfe, einer wird es.'],
    [4, 'Komplettes Erscheinungsbild', 'Vom Briefbogen bis zum Schaufenster aus einem Guss.'],
    [5, 'Designsystem für eine App', 'Komponenten, Zustände, Dokumentation. Zwei Teams warten darauf.'],
  ],
  text: [
    [1, 'Produkttexte für den Katalog', 'Zwanzig kurze Texte, freundlich und ohne Floskeln.'],
    [1, 'Flyer Korrektur lesen', 'Der letzte ging mit drei Fehlern in den Druck.'],
    [2, 'Newsletter für einen Monat', 'Vier Ausgaben, Themen liefern wir.'],
    [3, 'Website-Texte überarbeiten', 'Niemand versteht, was wir eigentlich anbieten.'],
    [4, 'Fachartikel mit Recherche', 'Muss auch vor Leuten bestehen, die das Thema kennen.'],
    [5, 'Jahresbericht', 'Sechzig Seiten Zahlen, die sich lesen sollen wie eine Geschichte.'],
  ],
  data: [
    [1, 'Adressliste bereinigen', '1.400 Einträge, geschätzt ein Drittel doppelt.'],
    [1, 'Belege erfassen', 'Ein Schuhkarton voll. Bitte sortiert nach Monat.'],
    [2, 'Umsatzauswertung', 'Welche Produkte tragen den Laden, welche liegen nur herum?'],
    [3, 'Bestandsprognose', 'Wir bestellen seit Jahren nach Gefühl.'],
    [4, 'Kennzahlen automatisieren', 'Der Montagsbericht kostet uns jede Woche einen Tag.'],
    [5, 'Kundenabwanderung vorhersagen', 'Wir wollen anrufen, bevor sie kündigen.'],
  ],
  code: [
    [1, 'Kontaktformular reparieren', 'Seit März kommt keine Anfrage mehr an.'],
    [2, 'Einfache Website', 'Fünf Seiten, Öffnungszeiten, Karte. Muss am Handy laufen.'],
    [2, 'Buchungskalender einbauen', 'Termine bitte nur noch online.'],
    [3, 'Shop-Schnittstelle', 'Lager und Kasse sollen endlich miteinander reden.'],
    [4, 'Interne Verwaltungs-App', 'Ersetzt elf Tabellen und einen Zettelkasten.'],
    [5, 'Zahlungsabwicklung umbauen', 'Im laufenden Betrieb, ohne eine Bestellung zu verlieren.'],
  ],
};

function makeOffer(s: GameState): JobOffer {
  const skill = pick(s, Object.keys(TEMPLATES) as Skill[]);
  const reach = 1.6 + skillLevel(s.skills[skill]) * 0.6 + s.reputation / 25;
  const [difficulty, title, brief] = pick(s, TEMPLATES[skill].filter(([d]) => d <= reach + 0.5));
  const known = Object.keys(s.clients).filter((c) => s.clients[c] > 0);
  const client = known.length && rand(s) < 0.35 ? pick(s, known) : pick(s, CLIENTS);
  const hours = Math.round(between(s, 3, 6) * (0.7 + difficulty * 0.75));
  const rate = (6.5 + difficulty * 4.2) * (1 + s.reputation / 140) * (1 + Math.min(0.25, (s.clients[client] ?? 0) * 0.05));
  return {
    id: newId(s), title, client, brief, skill, difficulty, hours,
    pay: Math.max(20, Math.round((hours * rate * between(s, 0.85, 1.2)) / 5) * 5),
    window: Math.ceil(hours / 6 + between(s, 1, 2.5)) * 1440,
    expires: s.time + Math.round(between(s, 14, 44)) * 60,
    minReputation: Math.max(0, (difficulty - 2) * 12),
  };
}

/** Stündlich: abgelaufene Angebote raus, neue rein. Guter Ruf bringt mehr Anfragen. */
export function freelanceHour(s: GameState) {
  s.offers = s.offers.filter((o) => o.expires > s.time);
  const target = 4 + Math.floor(s.reputation / 20);
  if (s.offers.length < 3 || (s.offers.length < target && rand(s) < 0.3)) s.offers.push(makeOffer(s));
  for (const job of s.jobs.filter((j) => j.deadline <= s.time)) {
    s.jobs = s.jobs.filter((j) => j.id !== job.id);
    s.clients[job.client] = Math.max(0, (s.clients[job.client] ?? 0) - 2);
    addReputation(s, -2 - job.difficulty * 0.5);
    notify(s, 'bad', 'Frist verpasst', `${job.client} hat „${job.title}“ zurückgezogen. Dein Ruf leidet.`);
  }
}

export function acceptJob(s: GameState, id: number): Result {
  const offer = s.offers.find((o) => o.id === id);
  if (!offer) return fail('Der Auftrag ist schon vergeben.');
  if (s.jobs.length >= MAX_JOBS) return fail(`Mehr als ${MAX_JOBS} Aufträge gleichzeitig schaffst du nicht.`);
  if (s.reputation < offer.minReputation) return fail(`Der Kunde erwartet mindestens ${offer.minReputation} Reputation.`);
  s.offers = s.offers.filter((o) => o.id !== id);
  s.jobs.push({ ...offer, done: 0, deadline: s.time + offer.window });
  if (!s.focus) s.focus = { kind: 'job', id };
  return OK;
}

export function abandonJob(s: GameState, id: number): Result {
  const job = s.jobs.find((j) => j.id === id);
  if (!job) return fail('Diesen Auftrag gibt es nicht mehr.');
  s.jobs = s.jobs.filter((j) => j.id !== id);
  s.clients[job.client] = Math.max(0, (s.clients[job.client] ?? 0) - 1);
  addReputation(s, -1.5);
  return OK;
}

export function finishJob(s: GameState, job: ActiveJob) {
  const level = skillLevel(s.skills[job.skill]);
  const onTime = clamp((job.deadline - s.time) / job.window, 0, 1);
  const score = 3.7 + (level - job.difficulty) * 0.35 + onTime * 0.7 + between(s, -0.6, 0.6);
  const rating = clamp(Math.round(score * 2) / 2, 1, 5);
  const tip = rating >= 5 ? Math.round(job.pay * 0.1) : 0;
  s.jobs = s.jobs.filter((j) => j.id !== job.id);
  s.skills[job.skill] += job.hours;
  s.clients[job.client] = (s.clients[job.client] ?? 0) + (rating >= 4 ? 1 : 0);
  addReputation(s, (rating - 2.6) * (0.5 + job.difficulty * 0.25) * (1 - s.reputation / 130));
  s.stats.jobsDone++;
  s.finished.unshift({ id: job.id, title: job.title, client: job.client, pay: job.pay + tip, rating, t: s.time });
  if (s.finished.length > 30) s.finished.length = 30;
  book(s, 'freelance', job.pay + tip, `${job.title} · ${job.client}`);
  notify(s, 'money', `Auftrag bezahlt: ${job.pay + tip} €`, `${job.client} gibt ${rating.toLocaleString('de-DE')} von 5 Sternen.${tip ? ` Inklusive ${tip} € Trinkgeld.` : ''}`);
  if (skillLevel(s.skills[job.skill]) > level) {
    notify(s, 'good', `${SKILL_LABEL[job.skill]} Stufe ${level + 1}`, 'Du arbeitest schneller und bekommst anspruchsvollere Anfragen.');
  }
}

export const seedOffers = (s: GameState) => { while (s.offers.length < 4) s.offers.push(makeOffer(s)); };
export const averageRating = (s: GameState) =>
  s.finished.length ? s.finished.reduce((a, j) => a + j.rating, 0) / s.finished.length : null;
export const daysLeft = (s: GameState, t: number) => dayOf(t) - dayOf(s.time);
