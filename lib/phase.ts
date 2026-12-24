/**
 * Phase 1 is our own home, alone. Phase 2 opens the site to other owners. This one switch moves between them.
 * Off (the default): no /owners or /join, no community, no second property to choose, no Superadmin labels, fees or applications. All of it stays built and tested, in phase2/.
 * On: set NEXT_PUBLIC_OPEN_TO_OWNERS=yes and deploy again. Nothing in the database changes, so it can be turned on or off safely.
 */
export const OPEN = process.env.NEXT_PUBLIC_OPEN_TO_OWNERS === 'yes';
/** What an address made for other owners answers while they are not invited yet. */
export const notYet = () => OPEN ? undefined : Response.json({ error: 'This is not open yet.' }, { status: 404 });
