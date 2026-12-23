/** Where each channel keeps its calendar links. Menus move, so each guide names what to look for. */
export interface Guide { theirs: string; ours: string; note?: string }
const connect = 'In Airbnb on a computer, open Calendar, choose the home, then Availability. Under Connect calendars, choose Connect to another website.';
export const GUIDES: Record<string, Guide> = {
  Airbnb: { theirs: `${connect} Copy the Airbnb calendar link.`, ours: 'On the same screen, paste our link as the other website’s calendar, name it, and choose Add calendar.' },
  Vrbo: { theirs: 'In the Vrbo owner dashboard, open Calendar, then Availability, and look for Connected calendars (some accounts show Import & export). Copy the export link.', ours: 'In the same place, choose to connect or import a calendar and paste our link.' },
  'Booking.com': { theirs: 'In the Booking.com extranet, open Rates & Availability, then Sync calendars, then export. If it asks what to include, choose booked dates only. Copy the link.', ours: 'On the same page, import a calendar and paste our link.', note: 'Booking.com uses the same label for bookings and dates you closed there, so everything in its calendar counts as a booking. Block your own dates here instead.' },
};
export const GENERAL: Guide = { theirs: 'On the channel, look for Sync calendars, iCal or Export calendar. Copy its link; it often ends in .ics.', ours: 'In the same place, look for Import calendar and paste our link.' };
