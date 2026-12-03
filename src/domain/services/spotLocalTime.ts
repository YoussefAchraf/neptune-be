/**
 * LAYER    domain/services
 * ROLE     Resolves an unambiguous spot-local wall time to UTC.
 */
import { AppError } from '../errors/AppError';

export function spotLocalTime(date: string, time: string, timezone: string, field: 'startTime' | 'endTime'): Date {
  const invalid = AppError.validation({ [field]: 'validation.localTime' });
  const wall = new Date(`${date  }T${  time  }:00.000Z`);
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, 16) !== `${date  }T${  time}`) throw invalid;
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const offsets = new Set<number>();
  for (const day of [-1, 0, 1]) {
    const utc = wall.getTime() + day * 86400000;
    const local = format.format(utc).replace(' ', 'T');
    offsets.add(Date.parse(`${local  }:00.000Z`) - utc);
  }
  const matches = [...offsets].map((offset) => wall.getTime() - offset)
    .filter((utc) => format.format(utc).replace(' ', 'T') === `${date  }T${  time}`);
  if (matches.length !== 1) throw invalid;
  return new Date(matches[0]!);
}
