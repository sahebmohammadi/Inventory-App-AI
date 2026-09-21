/** Money is a number rounded to two decimals here, once, so no total drifts by a float artefact. */
export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
