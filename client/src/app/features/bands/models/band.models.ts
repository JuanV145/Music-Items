export interface BandInstrument {
  id: number;
  name: string;
  sort_order: number;
  created_at?: string | null;
}

export interface BandMusician {
  id: number;
  name: string;
  email: string;
  instruments: BandInstrument[];
  created_at?: string | null;
  updated_at?: string | null;
}

export type BandRsvpStatus = 'pending' | 'confirmed' | 'declined';

export interface BandAssignment {
  id: number;
  event_id: number;
  slot_index?: number;
  instrument: BandInstrument;
  musician: BandMusician;
  notified_at?: string | null;
  rsvp_status?: BandRsvpStatus;
  rsvp_responded_at?: string | null;
}

export interface BandEvent {
  id: number;
  name: string;
  event_date: string;
  event_time: string;
  last_notified_at?: string | null;
  instruments: BandInstrument[];
  instrument_quantities?: Record<string, number>;
  assignments: BandAssignment[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface BandNotificationMessage {
  musician_name: string;
  email: string;
  instrument: string;
  subject: string;
  body: string;
  status: 'pending' | 'sent' | 'simulated' | 'failed';
  error?: string | null;
}

export interface BandNotificationPreview {
  mode: 'preview' | 'smtp';
  smtp_configured: boolean;
  warning?: string | null;
  messages: BandNotificationMessage[];
}

export interface BandNotificationResult extends BandNotificationPreview {
  sent: number;
  simulated: number;
  failed: number;
}

export interface MusicianPayload {
  name: string;
  email: string;
  instrument_ids: number[];
}

export interface EventPayload {
  name: string;
  event_date: string;
  event_time: string;
  instrument_ids: number[];
  instrument_quantities?: Record<string, number>;
}

export type AppUserRole = 'bandleader' | 'user';

export interface AppUser {
  id: number;
  username: string;
  email: string;
  role: AppUserRole;
  is_active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateUserPayload {
  username: string;
  email?: string;
  password: string;
  role: AppUserRole;
}

export interface UpdateUserPayload {
  role?: AppUserRole;
  is_active?: boolean;
  password?: string;
  email?: string;
}
