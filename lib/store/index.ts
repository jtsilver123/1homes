// One data interface for the site and admin: Supabase when connected, this browser when not.
import type { Room } from '../site.ts';
import type { Booking, BookingInput, Channel, ChannelInput, Done, Settings, SiteData, StayRequest, StayResult, SyncResult, Task } from '../types.ts';
import { demoStore } from './demo.ts';
import { remoteStore } from './remote.ts';

export interface Store {
  demo: boolean;
  getSite(): Promise<SiteData>;
  request(r: StayRequest, turnstileToken: string): Promise<StayResult>;
  session(): Promise<boolean>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  list(): Promise<Booking[]>;
  update(id: string, p: Partial<BookingInput>): Promise<void>;
  insert(b: BookingInput): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  channels(): Promise<Channel[]>;
  updateChannel(id: string, p: ChannelInput): Promise<void>;
  addChannel(name: string): Promise<void>;
  tasks(): Promise<Task[]>;
  done(): Promise<Done[]>;
  addTask(t: Omit<Task, 'id'>): Promise<void>;
  removeTask(id: string): Promise<void>;
  tick(booking: string, task: string, on: boolean): Promise<void>;
  sync(): Promise<SyncResult[]>;
  /** Emails the guest that their stay is confirmed. False when there is nothing to send it with. */
  notify(id: string): Promise<boolean>;
  /** AI help: answers a question, or drafts a reply when given a stay. */
  assist(q: { turns?: { role: 'user' | 'assistant'; content: string }[]; id?: string; note?: string }): Promise<string>;
  uploadPhoto(room: Room, file: File): Promise<string>;
}

export const store: Store = process.env.NEXT_PUBLIC_SUPABASE_URL ? remoteStore : demoStore;
export const exportUrl = (c: Channel) => `${location.origin}/calendar/${c.export_key}.ics`;
