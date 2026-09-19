/**
 * The uniqueness key for a category title or supplier name: "  Snack   Foods " and "snack foods"
 * are the same record. Stored alongside the display value and never sent to the client.
 */
export function catalogKey(displayName: string): string {
  return displayName.trim().replace(/\s+/g, " ").toLowerCase();
}
