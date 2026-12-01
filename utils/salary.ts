export interface RepSalaryBase {
  id: string
  weekly_salary: number | string | null
  start_date?: string | null
}

export interface SalaryAdjustment {
  id: string
  rep_id: string
  weekly_salary: number | string
  effective_date: string // YYYY-MM-DD
  end_date?: string | null // YYYY-MM-DD (inclusive); null/empty = ongoing
  note?: string | null
  created_at?: string
}

function compareDesc(a: SalaryAdjustment, b: SalaryAdjustment): number {
  if (a.effective_date !== b.effective_date) {
    return b.effective_date.localeCompare(a.effective_date)
  }
  return (b.created_at || '').localeCompare(a.created_at || '')
}

/**
 * Resolves a sales rep's weekly salary on a specific YYYY-MM-DD date.
 * Bounded adjustments (with end_date, e.g. leave of absence) take precedence
 * over ongoing adjustments (end_date is null), which take precedence over
 * the rep's base weekly_salary.
 */
export function getRepSalaryForDate(
  rep: RepSalaryBase,
  adjustments: SalaryAdjustment[],
  dateStr: string
): number {
  if (rep.start_date && dateStr < rep.start_date) {
    return 0
  }

  const repAdjustments = adjustments.filter((adj) => adj.rep_id === rep.id)

  const bounded = repAdjustments
    .filter(
      (adj) =>
        adj.end_date &&
        adj.effective_date <= dateStr &&
        dateStr <= adj.end_date
    )
    .sort(compareDesc)

  if (bounded.length > 0) {
    return Number(bounded[0].weekly_salary) || 0
  }

  const ongoing = repAdjustments
    .filter((adj) => !adj.end_date && adj.effective_date <= dateStr)
    .sort(compareDesc)

  if (ongoing.length > 0) {
    return Number(ongoing[0].weekly_salary) || 0
  }

  return Number(rep.weekly_salary) || 0
}

/**
 * Returns all Friday dates (YYYY-MM-DD in UTC) between start and end inclusive.
 */
export function getFridaysBetween(start: Date, end: Date): string[] {
  const fridays: string[] = []
  const curr = new Date(start)
  curr.setUTCHours(0, 0, 0, 0)
  const limit = new Date(end)
  limit.setUTCHours(23, 59, 59, 999)

  while (curr <= limit) {
    if (curr.getUTCDay() === 5) {
      fridays.push(curr.toISOString().slice(0, 10))
    }
    curr.setUTCDate(curr.getUTCDate() + 1)
  }
  return fridays
}

/**
 * Calculates total salary cost for a rep between rangeStart and rangeEnd,
 * respecting rep.start_date and any dated salary adjustments.
 */
export function calculateRepSalaryCost(
  rep: RepSalaryBase,
  adjustments: SalaryAdjustment[],
  rangeStart: Date,
  rangeEnd: Date
): number {
  let effStart = new Date(rangeStart)
  if (rep.start_date) {
    const repStart = new Date(rep.start_date)
    if (repStart > effStart) effStart = repStart
  }
  if (effStart > rangeEnd) return 0

  const fridays = getFridaysBetween(effStart, rangeEnd)
  if (fridays.length === 0) return 0

  const repAdjustments = adjustments.filter((adj) => adj.rep_id === rep.id)
  return fridays.reduce(
    (sum, fridayStr) => sum + getRepSalaryForDate(rep, repAdjustments, fridayStr),
    0
  )
}

/**
 * Calculates projected salary cost across all reps over the next `days` days
 * starting from `startDate` (using local calendar Fridays).
 */
export function calculateProjectedSalaryCost(
  reps: RepSalaryBase[],
  adjustments: SalaryAdjustment[],
  startDate: Date,
  days: number
): number {
  let total = 0
  const curr = new Date(startDate)
  for (let i = 0; i < days; i++) {
    if (curr.getDay() === 5) {
      const y = curr.getFullYear()
      const m = String(curr.getMonth() + 1).padStart(2, '0')
      const d = String(curr.getDate()).padStart(2, '0')
      const dateStr = `${y}-${m}-${d}`
      for (const rep of reps) {
        total += getRepSalaryForDate(rep, adjustments, dateStr)
      }
    }
    curr.setDate(curr.getDate() + 1)
  }
  return total
}

