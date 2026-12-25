import { OPEN } from './phase.ts';

/** While the only home is ours, we are the owners, so guests read "we" and "us". Other owners are "the owners". Only for our own fixed words, never for what an owner or a guest typed. */
export const we = OPEN ? (t: string) => t : (t: string) => t
  .replace(/\bthe owners said yes/g, 'it’s a yes')
  .replace(/\bthe owners’ /g, 'our ').replace(/\bThe owners’ /g, 'Our ')
  .replace(/\b(to|pay|paid|ask|tell|told|with|from|help|and|for|by) the owners\b/gi, '$1 us')
  .replace(/\bthe owners\b/g, 'we').replace(/\bThe owners\b/g, 'We');
