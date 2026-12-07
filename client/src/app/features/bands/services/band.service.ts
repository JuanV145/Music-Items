import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AppUser,
  BandEvent,
  BandInstrument,
  BandMusician,
  BandNotificationPreview,
  BandNotificationResult,
  CreateUserPayload,
  EventPayload,
  MusicianPayload,
  UpdateUserPayload,
} from '../models/band.models';

export interface BandAssignmentPayload {
  instrument_id: number;
  musician_id: number;
  slot_index?: number;
}

@Injectable({ providedIn: 'root' })
export class BandService {
  private readonly apiUrl = '/api/bands';

  constructor(private readonly http: HttpClient) {}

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

  updateUser(userId: number, payload: UpdateUserPayload): Promise<AppUser> {
    return firstValueFrom(this.http.put<AppUser>(`/api/auth/users/${userId}`, payload));
  }

  async deleteUser(userId: number): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/auth/users/${userId}`));
  }
}
