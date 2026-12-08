import { HttpClient } from '@angular/common/http';
import { Injectable, Optional, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import {
  AppUser,
  BandEvent,
  BandInstrument,
  BandMusician,
  BandNotificationPreview,
  BandNotificationResult,
  BandRsvpStatus,
  CreateUserPayload,
  EventPayload,
  MusicianPayload,
  PendingSubstitution,
  UpdateUserPayload,
} from '../models/band.models';

export interface BandAssignmentPayload {
  instrument_id: number;
  musician_id?: number;
  user_id?: number;
  slot_index?: number;
}

@Injectable({ providedIn: 'root' })
export class BandService {
  private readonly apiUrl = '/api/bands';
  readonly pendingSubstitutions = signal<PendingSubstitution[]>([]);

  constructor(
    private readonly http: HttpClient,
    @Optional() private readonly auth?: AuthService,
  ) {}

  async listInstruments(): Promise<BandInstrument[]> {
    const instruments = await firstValueFrom(
      this.http.get<BandInstrument[]>(`${this.apiUrl}/instruments/`),
    );
    return instruments ?? [];
  }

  createInstrument(name: string): Promise<BandInstrument> {
    return firstValueFrom(this.http.post<BandInstrument>(`${this.apiUrl}/instruments/`, { name }));
  }

  async listMusicians(): Promise<BandMusician[]> {
    const musicians = await firstValueFrom(
      this.http.get<BandMusician[]>(`${this.apiUrl}/musicians/`),
    );
    return musicians ?? [];
  }

  createMusician(payload: MusicianPayload): Promise<BandMusician> {
    return firstValueFrom(this.http.post<BandMusician>(`${this.apiUrl}/musicians/`, payload));
  }

  updateMusician(musicianId: number, payload: Partial<MusicianPayload>): Promise<BandMusician> {
    return firstValueFrom(
      this.http.put<BandMusician>(`${this.apiUrl}/musicians/${musicianId}`, payload),
    );
  }

  async deleteMusician(musicianId: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/musicians/${musicianId}`));
  }

  async listEvents(): Promise<BandEvent[]> {
    const events = await firstValueFrom(this.http.get<BandEvent[]>(`${this.apiUrl}/events/`));
    return events ?? [];
  }

  createEvent(payload: EventPayload): Promise<BandEvent> {
    return firstValueFrom(this.http.post<BandEvent>(`${this.apiUrl}/events/`, payload));
  }

  updateEvent(eventId: number, payload: Partial<EventPayload>): Promise<BandEvent> {
    return firstValueFrom(this.http.put<BandEvent>(`${this.apiUrl}/events/${eventId}`, payload));
  }

  async deleteEvent(eventId: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/events/${eventId}`));
  }

  saveAssignments(eventId: number, assignments: BandAssignmentPayload[]): Promise<BandEvent> {
    return firstValueFrom(
      this.http.put<BandEvent>(`${this.apiUrl}/events/${eventId}/assignments`, {
        assignments,
      }),
    );
  }

  updateAssignmentRsvp(
    eventId: number,
    assignmentId: number,
    rsvpStatus: BandRsvpStatus,
  ): Promise<BandEvent> {
    return firstValueFrom(
      this.http.patch<BandEvent>(
        `${this.apiUrl}/events/${eventId}/assignments/${assignmentId}/rsvp`,
        { rsvp_status: rsvpStatus },
      ),
    );
  }

  requestSubstitute(
    eventId: number,
    assignmentId: number,
    target: { musician_id?: number; user_id?: number },
  ): Promise<BandEvent> {
    if (this.auth && !this.auth.isBandleader()) {
      return Promise.reject(new Error('Solo el bandleader puede solicitar suplencias.'));
    }
    return firstValueFrom(
      this.http.post<BandEvent>(
        `${this.apiUrl}/events/${eventId}/assignments/${assignmentId}/substitute`,
        target,
      ),
    );
  }

  retrySubstituteEmail(eventId: number, assignmentId: number): Promise<BandEvent> {
    if (this.auth && !this.auth.isBandleader()) {
      return Promise.reject(new Error('Solo el bandleader puede reintentar el envío.'));
    }
    return firstValueFrom(
      this.http.post<BandEvent>(
        `${this.apiUrl}/events/${eventId}/assignments/${assignmentId}/substitute/retry-email`,
        {},
      ),
    );
  }

  cancelAssignmentRole(eventId: number, assignmentId: number): Promise<BandEvent> {
    if (this.auth && !this.auth.isBandleader()) {
      return Promise.reject(new Error('Solo el bandleader puede cancelar puestos.'));
    }
    return firstValueFrom(
      this.http.post<BandEvent>(
        `${this.apiUrl}/events/${eventId}/assignments/${assignmentId}/cancel`,
        {},
      ),
    );
  }

  async refreshPendingSubstitutions(): Promise<PendingSubstitution[]> {
    if (this.auth && !this.auth.isAuthenticated()) {
      this.pendingSubstitutions.set([]);
      return [];
    }
    try {
      const list = await firstValueFrom(
        this.http.get<PendingSubstitution[]>(`${this.apiUrl}/substitutions/pending`),
      );
      const safe = list ?? [];
      this.pendingSubstitutions.set(safe);
      return safe;
    } catch {
      this.pendingSubstitutions.set([]);
      return [];
    }
  }

  async respondToSubstitution(assignmentId: number, accept: boolean): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiUrl}/substitutions/${assignmentId}/respond`, { accept }),
    );
    await this.refreshPendingSubstitutions();
  }

  previewNotifications(eventId: number): Promise<BandNotificationPreview> {
    return firstValueFrom(
      this.http.get<BandNotificationPreview>(
        `${this.apiUrl}/events/${eventId}/notifications/preview`,
      ),
    );
  }

  notifyBand(eventId: number): Promise<BandNotificationResult> {
    return firstValueFrom(
      this.http.post<BandNotificationResult>(`${this.apiUrl}/events/${eventId}/notifications`, {}),
    );
  }

  async listUsers(): Promise<AppUser[]> {
    const users = await firstValueFrom(this.http.get<AppUser[]>('/api/auth/users'));
    return users ?? [];
  }

  createUser(payload: CreateUserPayload): Promise<AppUser> {
    return firstValueFrom(this.http.post<AppUser>('/api/auth/users', payload));
  }

  async updateUser(userId: number, payload: UpdateUserPayload): Promise<AppUser> {
    const updated = await firstValueFrom(
      this.http.put<AppUser>(`/api/auth/users/${userId}`, payload),
    );
    if (updated.new_access_token) {
      this.auth?.updateStoredToken(updated.new_access_token);
    }
    return updated;
  }

  async deleteUser(userId: number): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/auth/users/${userId}`));
  }
}
