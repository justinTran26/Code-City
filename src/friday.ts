/**
 * The oldest rule of all: no deploys on Friday. On that day the rockets on the
 * deploy scripts stay on the ground. "Friday" is what the visitor's own clock says.
 */
export function isFriday(date = new Date()): boolean {
  return date.getDay() === 5
}
