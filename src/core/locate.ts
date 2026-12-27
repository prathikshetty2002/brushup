import { EditError, StaleElement, type Edit, type Ident } from './edit-types';
import { parseSrc, parseVer } from './jsx';

export const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
export const classSet = (s: string) => [...new Set(s.split(/\s+/).filter(Boolean))].sort().join(' ');

/** An element in a source file that an edit might mean, whatever language the file is in. */
export interface Candidate<E> {
  el: E;
  line: number;
  col: number;
  fingerprint(): string;
  /** -1 if the source contradicts what the canvas saw, else how many things agree (class list, text). */
  fit(ident: Ident): number;
}

export type Address = Pick<Edit, 'id' | 'tag' | 'ident' | 'ver' | 'stale'>;

/**
 * The element an edit means. The reference is a line:col, which goes stale the moment the file is edited
 * (by the agent, or by an earlier edit of ours before HMR re-renders). If nothing of that kind is at the
 * position any more, or the thing there is plainly a different element, look for the one element in the
 * file that still fits what the canvas saw; if that isn't unique, ask the user to retry rather than guess.
 *
 * `same` is every element of the right name, in document order.
 */
export function pickElement<E>(same: Candidate<E>[], edit: Address): Candidate<E> {
  const loc = parseSrc(edit.id);
  if (!loc) throw new EditError(`Bad element reference ${edit.id}`);
  // Comes off the wire: keep only well-formed strings.
  const raw = edit.ident;
  const ident: Ident | undefined = raw && typeof raw === 'object' ? { cls: typeof raw.cls === 'string' ? raw.cls : undefined, text: typeof raw.text === 'string' ? raw.text : undefined } : undefined;
  const label = loc.name ?? edit.tag;

  // The file changed under the page by someone other than us, so line:col can't be trusted at all. The tag carries
  // a fingerprint of the element's own source: find that, or refuse rather than guess.
  const ver = parseVer(edit.ver);
  if (ver && edit.stale === 'external') {
    const twins = same.filter((c) => c.fingerprint() === ver.fp);
    // Identical twins keep their order unless one was added or removed; then only what the canvas saw can break the tie.
    const strong = ident ? twins.filter((c) => c.fit(ident) >= 1) : [];
    const found = twins.length === 1 ? twins[0] : twins.length === ver.total ? twins[ver.occ] : strong.length === 1 ? strong[0] : null;
    if (!found) throw new StaleElement(`<${label}> changed in the source since the page was rendered, so Brushup can't be sure which element you meant. It will refresh; try again.`);
    return found;
  }
  const exact = same.find((c) => c.line === loc.line && c.col === loc.col);
  if (exact && (!ident || exact.fit(ident) >= 0)) return exact;
  const strong = ident ? same.filter((c) => c.fit(ident) >= 1) : [];
  const pick = strong.length === 1 ? strong[0] : exact;
  if (!pick) throw new EditError(`<${label}> is no longer at ${edit.id}. The file changed; try again.`);
  return pick;
}
