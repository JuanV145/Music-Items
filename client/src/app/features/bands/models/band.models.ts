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

export type BandSubstituteStatus = 'pending' | 'accepted' | 'declined';

export interface BandAssignment {
  id: number;
  event_id: number;
  slot_index?: number;
  instrument: BandInstrument;
  musician: BandMusician;
  notified_at?: string | null;
  rsvp_status?: BandRsvpStatus;
  rsvp_responded_at?: string | null;
  is_cancelled?: boolean;
  replaced_musician_name?: string | null;
  substitute_musician?: BandMusician | null;
  substitute_status?: BandSubstituteStatus | null;
  substitute_email_status?: 'sent' | 'simulated' | 'failed' | 'no_email' | null;
  substitute_email_error?: string | null;
}

export interface PendingSubstitution {
  assignment_id: number;
  event_id: number;
  event_name: string;
  event_date: string;
  event_time: string;
  location?: string | null;
  instrument_name: string;
  original_musician_name?: string | null;
}

export interface BandEventSong {
  id: number;
  title: string;
  artist?: string | null;
  key_root: string;
  key_mode: string;
  youtube_url?: string | null;
}

export interface BandEvent {
  id: number;
  name: string;
  event_date: string;
  event_time: string;
  location?: string | null;
  last_notified_at?: string | null;
  instruments: BandInstrument[];
  songs?: BandEventSong[];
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
  user_id?: number;
  name?: string;
  email?: string;
  instrument_ids: number[];
}

export interface EventPayload {
  name: string;
  event_date: string;
  event_time: string;
  location?: string | null;
  instrument_ids: number[];
  instrument_quantities?: Record<string, number>;
  song_ids?: number[];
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
  new_access_token?: string | null;
}

export interface CreateUserPayload {
  username: string;
  email: string;
  password: string;
  role: AppUserRole;
}

export interface UpdateUserPayload {
  username?: string;
  role?: AppUserRole;
  is_active?: boolean;
  password?: string;
  email?: string;
}
