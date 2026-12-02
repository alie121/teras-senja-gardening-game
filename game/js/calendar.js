// calendar.js — the season wheel, day advance, weather and frost.
// The year is 31 days: Spring 1–10, Summer 11–20, Autumn 21–30, First Frost 31.
// The HUD draws this as a strip with the current day ringed; this module is the
// truth it reads, plus the day-summary text shown when the player sleeps.

import { seasonOf, seasonName } from './garden-state.js';
import { weatherForDay, WEATHER_LABEL } from './growth.js';

export const DAYS_TOTAL = 31;
export const SEASON_SPANS = [
  { season: 'spring', from: 1, to: 10, color: '#8fd694', label: 'Spring' },
  { season: 'summer', from: 11, to: 20, color: '#ffd166', label: 'Summer' },
  { season: 'autumn', from: 21, to: 30, color: '#ff8c42', label: 'Autumn' },
  { season: 'frost', from: 31, to: 31, color: '#a8d8ea', label: 'Frost' },
];

/** Which span a day falls in. */
export function spanOf(day) {
  for (const span of SEASON_SPANS) {
    if (day >= span.from && day <= span.to) return span;
  }
  return SEASON_SPANS[SEASON_SPANS.length - 1];
}

/** "Day 14 · Summer" — the line the calendar widget shows. */
export function dayLabel(day) {
  return `Day ${day} · ${seasonName(day)}`;
}

/** "Day 14 of 31" for the progress strip. */
export function dayProgress(day) {
  return `Day ${day} of ${DAYS_TOTAL}`;
}

/** Weather label for a day, e.g. "Rain". */
export function weatherLabel(day) {
  return WEATHER_LABEL[weatherForDay(day)] ?? 'Sunny';
}

/**
 * The overnight summary shown after sleeping: one line per note, plus the
 * season line when the season just turned.
 */
export function daySummary(day, notes) {
  const lines = [];
  const prevSeason = seasonOf(day - 1);
  const season = seasonOf(day);
  if (day > 1 && season !== prevSeason) {
    lines.push(`A new season begins: ${seasonName(day)}.`);
  }
  for (const note of notes) lines.push(note);
  lines.push(`Today is ${dayLabel(day)} — ${weatherLabel(day)}.`);
  return lines;
}

/** Days left before the frost ends the season (0 on the frost day itself). */
export function daysLeft(day) {
  return Math.max(0, DAYS_TOTAL - day);
}
