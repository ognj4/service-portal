// Redosled prikaza (brendovi, kategorije, uređaji u kategoriji): pomeranje za jedno mesto gore ili dole.
// Čista funkcija: posle pomeranja svi u grupi dobijaju redne brojeve 0, 1, 2... bez praznina i duplikata.

export type MoveDirection = "up" | "down";

/** Novi redosled ID-jeva ili null ako se ne pomera (već je prvi/poslednji ili ga nema). */
export function moveInList(ids: string[], id: string, direction: MoveDirection): string[] | null {
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Samo stavke kojima se redni broj menja: [id, novi sortOrder]. */
export function orderUpdates(items: { id: string; sortOrder: number }[], ids: string[]): [string, number][] {
  const current = new Map(items.map((i) => [i.id, i.sortOrder]));
  return ids.flatMap((id, index) => (current.get(id) === index ? [] : [[id, index] as [string, number]]));
}

/** Isti redosled kao na korisničkoj strani: po sortOrder, pa po nazivu. */
export function byOrderThenName(a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
}
