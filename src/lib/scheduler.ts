import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type FacultyTimetable,
  type LessonPlanRow,
} from '../types/iqac';

export interface ScheduledSlot {
  dateIso: string; // YYYY-MM-DD
  dateFormatted: string; // DD.MM.YYYY
  day: DayOfWeek;
  period: number;
  periodLabel: string;
}

const JS_DAY_TO_NAME: Record<number, DayOfWeek | null> = {
  0: null, // Sunday
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

function normalizeToken(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatIsoToIndianDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function getCourseWeeklySlots(
  timetable: FacultyTimetable | null | undefined,
  courseCode: string,
  courseAbbrev: string,
): Array<{ day: DayOfWeek; period: number }> {
  if (!timetable) return [];
  const normCode = normalizeToken(courseCode);
  const normAbbrev = normalizeToken(courseAbbrev);

  const matched = timetable.slots.filter((slot) => {
    const sc = normalizeToken(slot.code);
    const sa = normalizeToken(slot.abbrev);
    if (normCode && sc && sc === normCode) return true;
    if (normAbbrev && sa && sa === normAbbrev) return true;
    if (normCode && sa && sa === normCode) return true;
    if (normAbbrev && sc && sc === normAbbrev) return true;
    return false;
  });

  return matched
    .map((s) => ({ day: s.day, period: s.period }))
    .sort((a, b) => {
      const da = DAYS_OF_WEEK.indexOf(a.day);
      const db = DAYS_OF_WEEK.indexOf(b.day);
      return da !== db ? da - db : a.period - b.period;
    });
}

export function generateSemesterSlots(options: {
  timetable: FacultyTimetable | null | undefined;
  courseCode: string;
  courseAbbrev: string;
  semesterStart: string;
  semesterEnd: string;
  excludedDates: string[];
  neededCount: number;
}): ScheduledSlot[] {
  const { timetable, courseCode, courseAbbrev, semesterStart, semesterEnd, excludedDates, neededCount } = options;
  if (!semesterStart || !semesterEnd || neededCount <= 0) return [];

  const weekly = getCourseWeeklySlots(timetable, courseCode, courseAbbrev);
  if (weekly.length === 0) return [];

  const byDay = new Map<DayOfWeek, number[]>();
  weekly.forEach(({ day, period }) => {
    const list = byDay.get(day) || [];
    list.push(period);
    list.sort((a, b) => a - b);
    byDay.set(day, list);
  });

  const excludedSet = new Set(excludedDates.map((d) => d.trim()).filter(Boolean));
  const [sy, sm, sd] = semesterStart.split('-').map(Number);
  const [ey, em, ed] = semesterEnd.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];

  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const results: ScheduledSlot[] = [];

  let safety = 0;
  while (cursor <= end && results.length < neededCount && safety < 400) {
    safety += 1;
    const dayName = JS_DAY_TO_NAME[cursor.getUTCDay()];
    const iso = cursor.toISOString().slice(0, 10);

    if (dayName && !excludedSet.has(iso)) {
      const periods = byDay.get(dayName) || [];
      for (const period of periods) {
        if (results.length >= neededCount) break;
        results.push({
          dateIso: iso,
          dateFormatted: formatIsoToIndianDate(iso),
          day: dayName,
          period,
          periodLabel: `P${period}`,
        });
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return results;
}

export function applyScheduleToLessonRows(
  rows: LessonPlanRow[],
  slots: ScheduledSlot[],
): { updatedRows: LessonPlanRow[]; scheduledCount: number; unscheduledCount: number } {
  const updatedRows = rows.map((row, idx) => {
    const slot = slots[idx];
    if (!slot) return row;
    return {
      ...row,
      plannedDate: slot.dateFormatted,
      plannedPeriod: `${slot.periodLabel} (${slot.day.slice(0, 3)})`,
    };
  });

  const scheduledCount = Math.min(rows.length, slots.length);
  const unscheduledCount = Math.max(0, rows.length - slots.length);
  return { updatedRows, scheduledCount, unscheduledCount };
}
