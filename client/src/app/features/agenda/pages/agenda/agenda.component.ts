import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BandAssignment, BandEvent, BandEventSong, BandRsvpStatus } from '../../../bands/models/band.models';
import { BandService } from '../../../bands/services/band.service';
import { AppIconComponent } from '../../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [RouterModule, FormsModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda.component.html',
  styleUrl: './agenda.component.scss',
})
export class AgendaComponent implements OnInit {
  private readonly bandService = inject(BandService);

  readonly events = signal<BandEvent[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly selectedEventId = signal<number | null>(null);
  readonly expandedIds = signal<Set<number>>(new Set());
  readonly showPast = signal(false);
  readonly songSearch = signal('');

  readonly todayIso = new Date().toISOString().slice(0, 10);

  readonly upcomingEvents = computed(() =>
    this.events().filter((event) => event.event_date >= this.todayIso),
  );

  readonly pastEvents = computed(() =>
    this.events().filter((event) => event.event_date < this.todayIso),
  );

  readonly selectedEvent = computed(() => {
    const id = this.selectedEventId();
    return this.events().find((event) => event.id === id) ?? null;
  });

  ngOnInit(): void {
    void this.loadAgenda();
  }

  async loadAgenda(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const list = await this.bandService.listEvents();
      const sorted = [...list].sort((a, b) =>
        `${a.event_date} ${a.event_time}`.localeCompare(`${b.event_date} ${b.event_time}`),
      );
      this.events.set(sorted);
      const first =
        sorted.find((event) => event.event_date >= this.todayIso) ?? sorted[0] ?? null;
      this.selectedEventId.set(first?.id ?? null);
      if (first) {
        this.expandedIds.set(new Set([first.id]));
      }
    } catch {
      this.events.set([]);
      this.loadError.set('No se pudo cargar la agenda de fechas.');
    } finally {
      this.loading.set(false);
    }
  }

  selectEvent(eventId: number): void {
    this.selectedEventId.set(eventId);
  }

  togglePast(): void {
    this.showPast.update((open) => !open);
  }

  isExpanded(eventId: number): boolean {
    return this.expandedIds().has(eventId);
  }

  toggleExpand(eventId: number): void {
    this.expandedIds.update((current) => {
      const next = new Set(current);
      next.has(eventId) ? next.delete(eventId) : next.add(eventId);
      return next;
    });
  }

  confirmedCount(event: BandEvent): number {
    return event.assignments.filter(
      (item) => !item.is_cancelled && item.rsvp_status === 'confirmed',
    ).length;
  }

  activeAssignmentsCount(event: BandEvent): number {
    return event.assignments.filter((item) => !item.is_cancelled).length;
  }

  rsvpLabel(item: BandAssignment): string {
    if (item.is_cancelled) return 'Cancelado';
    if (item.rsvp_status === 'confirmed') return 'Confirmado';
    if (item.rsvp_status === 'declined') return 'No asiste';
    return 'Pendiente';
  }

  rsvpClass(item: BandAssignment): string {
    if (item.is_cancelled) return 'is-cancelled';
    if (item.rsvp_status === 'confirmed') return 'is-confirmed';
    if (item.rsvp_status === 'declined') return 'is-declined';
    return 'is-pending';
  }

  filterSongs(songs: BandEventSong[] | undefined): BandEventSong[] {
    const list = songs ?? [];
    const q = this.songSearch().trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (song) =>
        song.title.toLowerCase().includes(q) || this.songKeyLabel(song).toLowerCase().includes(q),
    );
  }

  formatDate(isoDate: string): string {
    const parsed = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return new Intl.DateTimeFormat('es-ES', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  }

  formatTime(time: string): string {
    return (time || '').slice(0, 5);
  }

  songKeyLabel(song: BandEventSong): string {
    return `${song.key_root}${song.key_mode === 'minor' ? 'm' : ''}`;
  }

  getVisualizadorLink(song: BandEventSong): (string | number)[] {
    return ['/visualizador', song.id];
  }
}
