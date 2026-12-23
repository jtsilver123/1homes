import type { Room } from './site.ts';

export interface Home { name: string; beds: string; amenities: string; pool: boolean; photos: Partial<Record<Room, string>> }
export interface Season { name: string; from: string; to: string; rate: number; minNights: number }
export interface Settings {
  baseRate: number; cleaningFee: number; taxRate: number; minNights: number; maxGuests: number; maxAdvanceDays: number;
  seasons: Season[]; cancellation: string; contactEmail: string; instantBook: boolean; sample: boolean;
  home?: Partial<Home>;
}
export interface Block { start: string; end: string }
export interface SiteData { settings: Settings; blocks: Block[] }

export type Status = 'request' | 'hold' | 'confirmed' | 'blocked' | 'declined' | 'cancelled' | 'expired' | 'conflict';
export interface Booking {
  id: string; status: Status; checkin: string; checkout: string; guests: number | null;
  name: string; email: string; phone: string; message: string; notes: string;
  total: number; paid: number; channel: string | null; uid?: string | null; fee_pct: number; created_at: string; alerted_at?: string | null;
}
export type BookingInput = Omit<Booking, 'id' | 'uid' | 'message' | 'created_at' | 'alerted_at'>;

export interface Channel {
  id: string; name: string; kind: 'calendar' | 'manual'; live: boolean; fee: number | null;
  listing_url: string; import_url: string; export_key: string; last_sync: string | null; last_error: string; note: string; sort: number; alerted_at?: string | null;
}
export type ChannelInput = Partial<Pick<Channel, 'live' | 'fee' | 'listing_url' | 'import_url'>>;

/** A job every sold stay needs, due some days before or after arrival or departure. */
export interface Task { id: string; name: string; anchor: 'checkin' | 'checkout'; days: number; sort: number }
export interface Done { booking: string; task: string }

export interface StayRequest { checkin: string; checkout: string; guests: number; name: string; email: string; phone: string; message: string }
export interface StayResult { total?: number; url?: string }
export interface SyncResult { name: string; ok: boolean; error?: string }
