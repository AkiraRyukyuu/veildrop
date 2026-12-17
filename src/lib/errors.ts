/** Keeps the original error and appends a helpful tip when AnomaPay's compliance screening rejected an address. */
export function withScreeningHint(message: string, tip: string): string {
  return /address screening/i.test(message) ? message + " — " + tip : message;
}
