import type { Goal } from '../types.ts';

function parseTimeString(whenStr: string): { hours: number; minutes: number } {
  const match = whenStr.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) {
    if (whenStr.toLowerCase().includes('evening')) return { hours: 18, minutes: 30 };
    if (whenStr.toLowerCase().includes('noon') || whenStr.toLowerCase().includes('lunch')) {
      return { hours: 12, minutes: 30 };
    }
    return { hours: 8, minutes: 0 };
  }

  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  return {
    hours: Math.min(23, Math.max(0, hours)),
    minutes: Math.min(59, Math.max(0, minutes)),
  };
}

function formatIcsDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}00`;
}

function escapeIcsText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function downloadGoalCalendarIcs(goal: Goal): void {
  const { hours, minutes } = parseTimeString(goal.implementationIntention.when);
  const start = new Date();
  start.setHours(hours, minutes, 0, 0);
  if (start.getTime() < Date.now()) {
    start.setDate(start.getDate() + 1);
  }
  const end = new Date(start.getTime() + 20 * 60 * 1000);

  const rrule =
    goal.cadence === 'daily'
      ? 'RRULE:FREQ=DAILY'
      : goal.cadence === 'three_per_week'
        ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'
        : 'RRULE:FREQ=WEEKLY';

  const summary = `Canopy: ${goal.title}`;
  const location = goal.implementationIntention.where || 'Dedicated space';
  const description = `Cue: ${goal.implementationIntention.cue}\nRoot Practice: ${goal.rootPractice}\n2-Min Floor (on tough days): ${goal.twoMinuteStep}`;

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Canopy//Goal Cue Reminder//EN',
    'BEGIN:VEVENT',
    `UID:${goal.id}@canopy.app`,
    `DTSTAMP:${formatIcsDateLocal(new Date())}`,
    `DTSTART:${formatIcsDateLocal(start)}`,
    `DTEND:${formatIcsDateLocal(end)}`,
    rrule,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Cue: ${goal.implementationIntention.cue}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${goal.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-cue.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
