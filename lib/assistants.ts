/** An AI assistant an owner connected to their home, such as Claude or ChatGPT. */
export interface Connected { client: string; name: string; /** May it make changes, or only read? */ changes: boolean; created_at: string; used_at: string | null }
/** A change an assistant made. */
export interface Made { code: string; name: string; says: string; done_at: string }
/** Someone's assistant asking to be let in. `back` is the site it returns to, the one thing about it that can be checked. */
export interface Knock { client: string; name: string; back: string }
/** What the helper on the Ask page says, and any changes it suggests. A change is made only when the owner taps it. */
export interface Said { text: string; changes?: { code: string; says: string }[] }
export const ADDRESS = '/api/mcp';
