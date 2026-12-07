import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import {
  AppUser,
  AppUserRole,
  BandEvent,
  BandInstrument,
  BandMusician,
  BandNotificationPreview,
  BandNotificationResult,
} from '../../models/band.models';
import { BandAssignmentPayload, BandService } from '../../services/band.service';

type BandTab = 'musicos' | 'fechas' | 'usuarios';
type ToastKind = 'ok' | 'error';

interface ToastMessage {
  kind: ToastKind;
  text: string;
}

interface PendingDelete {
  kind: 'musician' | 'event' | 'user';
  id: number;
  name: string;
}

interface FormationSlot {
  key: string;
  instrument: BandInstrument;
  slotIndex: number;
  totalForInstrument: number;
  musician: BandMusician | null;
}

@Component({
  selector: 'app-bands',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './bands.component.html',
  styleUrls: ['./bands.component.scss', './bands-events.scss', './bands-modal.scss'],
})
export class BandsComponent implements OnInit, OnDestroy {
  readonly activeTab = signal<BandTab>('musicos');
  readonly instruments = signal<BandInstrument[]>([]);
  readonly musicians = signal<BandMusician[]>([]);
  readonly events = signal<BandEvent[]>([]);
  readonly selectedEventId = signal<number | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly toast = signal<ToastMessage | null>(null);

  readonly instrumentName = signal('');
  readonly instrumentSaving = signal(false);

  readonly musicianDialogOpen = signal(false);
  readonly musicianEditingId = signal<number | null>(null);
  readonly musicianName = signal('');
  readonly musicianEmail = signal('');
  readonly musicianInstrumentIds = signal<Set<number>>(new Set());
  readonly musicianFormError = signal('');
  readonly musicianSaving = signal(false);
  readonly matrixSavingIds = signal<Set<number>>(new Set());

  readonly eventDialogOpen = signal(false);
  readonly eventName = signal('');
  readonly eventDate = signal(this.today());
  readonly eventTime = signal('19:00');
  readonly eventInstrumentIds = signal<Set<number>>(new Set());
  readonly eventInstrumentQuantities = signal<Record<number, number>>({});
  readonly eventFormError = signal('');
  readonly eventSaving = signal(false);

  readonly assignmentDraft = signal<Record<string, number | null>>({});
  readonly assignmentsDirty = signal(false);
  readonly assignmentsSaving = signal(false);

  readonly notificationOpen = signal(false);
  readonly notificationLoading = signal(false);
  readonly notificationSending = signal(false);
  readonly notificationPreview = signal<BandNotificationPreview | null>(null);
  readonly notificationResult = signal<BandNotificationResult | null>(null);
  readonly notificationError = signal('');

  readonly pendingDelete = signal<PendingDelete | null>(null);
  readonly deleteSaving = signal(false);

  readonly users = signal<AppUser[]>([]);
  readonly newUserName = signal('');
  readonly newUserEmail = signal('');
  readonly newUserPassword = signal('');
  readonly newUserRole = signal<AppUserRole>('user');
  readonly userSaving = signal(false);
  readonly userUpdatingIds = signal<Set<number>>(new Set());

  readonly selectedEvent = computed(() => {
    const selectedId = this.selectedEventId();
    return this.events().find((event) => event.id === selectedId) ?? null;
  });

  readonly totalMatrixChecks = computed(() =>
    this.musicians().reduce((total, musician) => total + musician.instruments.length, 0),
  );

  readonly draftFormation = computed<FormationSlot[]>(() => {
    const event = this.selectedEvent();
    if (!event) return [];

    const draft = this.assignmentDraft();
    const quantities = event.instrument_quantities ?? {};
    const slots: FormationSlot[] = [];

    for (const instrument of event.instruments) {
      const total = Math.max(1, quantities[String(instrument.id)] ?? 1);
      for (let slotIndex = 1; slotIndex <= total; slotIndex++) {
        const key = this.slotKey(instrument.id, slotIndex);
        const musicianId = draft[key] ?? null;
        slots.push({
          key,
          instrument,
          slotIndex,
          totalForInstrument: total,
          musician: this.musicians().find((musician) => musician.id === musicianId) ?? null,
        });
      }
    }
    return slots;
  });

  readonly assignedCount = computed(
    () => this.draftFormation().filter((slot) => slot.musician !== null).length,
  );

  readonly confirmedCount = computed(() => this.selectedEvent()?.assignments.length ?? 0);

  readonly formationComplete = computed(() => {
    const slots = this.draftFormation();
    return slots.length > 0 && slots.every((slot) => slot.musician !== null);
  });

  readonly canNotify = computed(
    () => this.confirmedCount() > 0 && !this.assignmentsDirty() && !this.assignmentsSaving(),
  );

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly bandService: BandService) {}

  ngOnInit(): void {
    void this.loadAll();
  }

  ngOnDestroy(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');

    try {
      const [instruments, musicians, events] = await Promise.all([
        this.bandService.listInstruments(),
        this.bandService.listMusicians(),
        this.bandService.listEvents(),
      ]);

      this.instruments.set(this.sortInstruments(instruments));
      this.musicians.set(this.sortMusicians(musicians));
      this.events.set(this.sortEvents(events));
      this.selectNearestEvent();
      if (typeof this.bandService.listUsers === 'function') {
        void this.loadUsers();
      }
    } catch (error) {
      this.loadError.set(this.errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  setTab(tab: BandTab): void {
    this.activeTab.set(tab);
    if (tab === 'fechas' && this.selectedEventId() === null) {
      this.selectNearestEvent();
    }
    if (tab === 'usuarios' && !this.users().length && typeof this.bandService.listUsers === 'function') {
      void this.loadUsers();
    }
  }

  async loadUsers(): Promise<void> {
    try {
      const users = await this.bandService.listUsers();
      this.users.set(users);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    }
  }

  async createUserAccount(event: Event): Promise<void> {
    event.preventDefault();
    if (this.userSaving()) return;

    const username = this.newUserName().trim();
    const email = this.newUserEmail().trim();
    const password = this.newUserPassword();
    if (!username || password.length < 4) {
      this.showToast('Indica un nombre de usuario y una contraseña de al menos 4 caracteres.', 'error');
      return;
    }

    this.userSaving.set(true);
    try {
      const created = await this.bandService.createUser({
        username,
        ...(email ? { email } : {}),
        password,
        role: this.newUserRole(),
      });
      this.users.update((list) =>
        [...list, created].sort((a, b) => a.username.localeCompare(b.username, 'es')),
      );
      this.newUserName.set('');
      this.newUserEmail.set('');
      this.newUserPassword.set('');
      this.newUserRole.set('user');
      this.showToast(`Usuario creado: ${created.username}`);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.userSaving.set(false);
    }
  }

  async toggleUserRole(user: AppUser): Promise<void> {
    const nextRole: AppUserRole = user.role === 'bandleader' ? 'user' : 'bandleader';
    this.userUpdatingIds.update((ids) => new Set(ids).add(user.id));
    try {
      const updated = await this.bandService.updateUser(user.id, { role: nextRole });
      this.users.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      this.showToast(`Rol actualizado para ${updated.username}: ${updated.role}`);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.userUpdatingIds.update((ids) => {
        const next = new Set(ids);
        next.delete(user.id);
        return next;
      });
    }
  }

  openMusicianDialog(musician?: BandMusician): void {
    this.musicianEditingId.set(musician?.id ?? null);
    this.musicianName.set(musician?.name ?? '');
    this.musicianEmail.set(musician?.email ?? '');
    this.musicianInstrumentIds.set(
      new Set(musician?.instruments.map((instrument) => instrument.id) ?? []),
    );
    this.musicianFormError.set('');
    this.musicianDialogOpen.set(true);
  }

  closeMusicianDialog(): void {
    if (this.musicianSaving()) return;
    this.musicianDialogOpen.set(false);
  }

  isMusicianInstrumentSelected(instrumentId: number): boolean {
    return this.musicianInstrumentIds().has(instrumentId);
  }

  toggleMusicianInstrument(instrumentId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.musicianInstrumentIds.update((current) => {
      const next = new Set(current);
      checked ? next.add(instrumentId) : next.delete(instrumentId);
      return next;
    });
  }

  async saveMusician(form: NgForm): Promise<void> {
    if (this.musicianSaving()) return;

    const name = this.musicianName().trim();
    const email = this.musicianEmail().trim();
    if (!name || !email || form.invalid) {
      this.musicianFormError.set('Indica un nombre y un correo electrónico válido.');
      return;
    }

    this.musicianSaving.set(true);
    this.musicianFormError.set('');

    const payload = {
      name,
      email,
      instrument_ids: Array.from(this.musicianInstrumentIds()),
    };

    try {
      const editingId = this.musicianEditingId();
      if (editingId === null) {
        const created = await this.bandService.createMusician(payload);
        this.musicians.update((musicians) => this.sortMusicians([...musicians, created]));
        this.showToast(`Músico añadido: ${created.name}`);
      } else {
        const updated = await this.bandService.updateMusician(editingId, payload);
        this.replaceMusician(updated);
        this.showToast(`Músico actualizado: ${updated.name}`);
      }

      this.musicianDialogOpen.set(false);
      await this.refreshEvents();
    } catch (error) {
      this.musicianFormError.set(this.errorMessage(error));
    } finally {
      this.musicianSaving.set(false);
    }
  }

  hasInstrument(musician: BandMusician, instrumentId: number): boolean {
    return musician.instruments.some((instrument) => instrument.id === instrumentId);
  }

  isMatrixSaving(musicianId: number): boolean {
    return this.matrixSavingIds().has(musicianId);
  }

  async toggleMatrix(musician: BandMusician, instrumentId: number, event: Event): Promise<void> {
    if (this.isMatrixSaving(musician.id)) return;

    const input = event.target as HTMLInputElement;
    const currentIds = musician.instruments.map((instrument) => instrument.id);
    const instrumentIds = input.checked
      ? [...currentIds, instrumentId]
      : currentIds.filter((id) => id !== instrumentId);

    this.setMatrixSaving(musician.id, true);
    try {
      const updated = await this.bandService.updateMusician(musician.id, {
        instrument_ids: instrumentIds,
      });
      this.replaceMusician(updated);
    } catch (error) {
      input.checked = !input.checked;
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.setMatrixSaving(musician.id, false);
    }
  }

  async addInstrument(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.instrumentSaving()) return;

    const name = this.instrumentName().trim();
    if (!name) {
      this.showToast('Escribe un nombre para el nuevo instrumento.', 'error');
      return;
    }

    this.instrumentSaving.set(true);
    try {
      const created = await this.bandService.createInstrument(name);
      this.instruments.update((instruments) => this.sortInstruments([...instruments, created]));
      this.instrumentName.set('');
      this.showToast(`Instrumento añadido: ${created.name}`);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.instrumentSaving.set(false);
    }
  }

  openEventDialog(): void {
    if (!this.instruments().length) {
      this.showToast('Añade al menos un instrumento antes de crear una fecha.', 'error');
      return;
    }

    this.eventName.set('');
    this.eventDate.set(this.today());
    this.eventTime.set('19:00');
    const defaultQuantities: Record<number, number> = {};
    for (const instrument of this.instruments()) {
      defaultQuantities[instrument.id] = 1;
    }
    this.eventInstrumentIds.set(new Set(this.instruments().map((instrument) => instrument.id)));
    this.eventInstrumentQuantities.set(defaultQuantities);
    this.eventFormError.set('');
    this.eventDialogOpen.set(true);
  }

  closeEventDialog(): void {
    if (this.eventSaving()) return;
    this.eventDialogOpen.set(false);
  }

  isEventInstrumentSelected(instrumentId: number): boolean {
    return this.eventInstrumentIds().has(instrumentId);
  }

  eventInstrumentQuantity(instrumentId: number): number {
    return this.eventInstrumentQuantities()[instrumentId] ?? 1;
  }

  adjustEventInstrumentQuantity(instrumentId: number, delta: number): void {
    const current = this.eventInstrumentQuantity(instrumentId);
    const next = Math.max(1, Math.min(20, current + delta));
    this.eventInstrumentQuantities.update((map) => ({ ...map, [instrumentId]: next }));
  }

  toggleEventInstrument(instrumentId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.eventInstrumentIds.update((current) => {
      const next = new Set(current);
      checked ? next.add(instrumentId) : next.delete(instrumentId);
      return next;
    });
  }

  async saveEvent(form: NgForm): Promise<void> {
    if (this.eventSaving()) return;

    const name = this.eventName().trim();
    const instrumentIds = Array.from(this.eventInstrumentIds());
    if (!name || !this.eventDate() || !this.eventTime() || form.invalid) {
      this.eventFormError.set('Completa el nombre, la fecha y la hora del evento.');
      return;
    }
    if (!instrumentIds.length) {
      this.eventFormError.set('Selecciona al menos un instrumento para esta fecha.');
      return;
    }

    const quantities: Record<string, number> = {};
    for (const id of instrumentIds) {
      quantities[String(id)] = this.eventInstrumentQuantity(id);
    }

    this.eventSaving.set(true);
    this.eventFormError.set('');
    try {
      const created = await this.bandService.createEvent({
        name,
        event_date: this.eventDate(),
        event_time: this.eventTime(),
        instrument_ids: instrumentIds,
        instrument_quantities: quantities,
      });
      this.events.update((events) => this.sortEvents([...events, created]));
      this.selectEvent(created);
      this.eventDialogOpen.set(false);
      this.showToast(`Fecha creada: ${created.name}`);
    } catch (error) {
      this.eventFormError.set(this.errorMessage(error));
    } finally {
      this.eventSaving.set(false);
    }
  }

  selectEvent(event: BandEvent | null): void {
    this.selectedEventId.set(event?.id ?? null);
    this.resetDraft(event);
  }

  slotKey(instrumentId: number, slotIndex: number): string {
    return `${instrumentId}:${slotIndex}`;
  }

  slotLabel(slot: FormationSlot): string {
    return slot.totalForInstrument > 1
      ? `${slot.instrument.name} #${slot.slotIndex}`
      : slot.instrument.name;
  }

  eventTotalSlots(event: BandEvent): number {
    const quantities = event.instrument_quantities ?? {};
    return event.instruments.reduce(
      (sum, instrument) => sum + Math.max(1, quantities[String(instrument.id)] ?? 1),
      0,
    );
  }

  assignmentFor(instrumentId: number, slotIndex = 1): number | null {
    return this.assignmentDraft()[this.slotKey(instrumentId, slotIndex)] ?? null;
  }

  rsvpStatusFor(
    instrumentId: number,
    musicianId: number,
    slotIndex = 1,
  ): 'pending' | 'confirmed' | 'declined' {
    const event = this.selectedEvent();
    if (!event) {
      return 'pending';
    }
    const match = event.assignments.find(
      (item) =>
        item.instrument.id === instrumentId &&
        item.musician.id === musicianId &&
        (item.slot_index ?? 1) === slotIndex,
    );
    return match?.rsvp_status ?? 'pending';
  }

  declinedMusicians(): string[] {
    const event = this.selectedEvent();
    if (!event) {
      return [];
    }
    const names = new Set<string>();
    for (const assignment of event.assignments) {
      if (assignment.rsvp_status === 'declined' && assignment.musician?.name) {
        names.add(assignment.musician.name);
      }
    }
    return Array.from(names);
  }

  setAssignment(instrumentId: number, slotIndex: number, value: string | number | null): void {
    const musicianId = value === null || value === '' ? null : Number(value);
    const key = this.slotKey(instrumentId, slotIndex);
    this.assignmentDraft.update((draft) => ({ ...draft, [key]: musicianId }));
    this.assignmentsDirty.set(true);
  }

  async changeSlotQuantity(instrumentId: number, delta: number): Promise<void> {
    const event = this.selectedEvent();
    if (!event || this.assignmentsSaving()) return;

    const currentQuantities = { ...(event.instrument_quantities ?? {}) };
    const currentQty = Math.max(1, currentQuantities[String(instrumentId)] ?? 1);
    const nextQty = Math.max(1, Math.min(20, currentQty + delta));
    if (nextQty === currentQty) return;

    currentQuantities[String(instrumentId)] = nextQty;
    this.assignmentsSaving.set(true);
    try {
      const updated = await this.bandService.updateEvent(event.id, {
        instrument_quantities: currentQuantities,
      });
      this.replaceEvent(updated);
      this.selectEvent(updated);
      this.showToast('Cantidad de puestos actualizada.');
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.assignmentsSaving.set(false);
    }
  }

  eligibleMusicians(instrumentId: number): BandMusician[] {
    return this.musicians().filter((musician) =>
      musician.instruments.some((instrument) => instrument.id === instrumentId),
    );
  }

  otherMusicians(instrumentId: number): BandMusician[] {
    return this.musicians().filter(
      (musician) => !musician.instruments.some((instrument) => instrument.id === instrumentId),
    );
  }

  discardFormationChanges(): void {
    this.resetDraft(this.selectedEvent());
    this.showToast('Cambios de formación descartados.');
  }

  async saveFormation(): Promise<void> {
    const event = this.selectedEvent();
    if (!event || !this.assignmentsDirty() || this.assignmentsSaving()) return;

    const assignments: BandAssignmentPayload[] = this.draftFormation()
      .filter((slot) => slot.musician !== null)
      .map((slot) => ({
        instrument_id: slot.instrument.id,
        musician_id: slot.musician!.id,
        ...(slot.totalForInstrument > 1 || slot.slotIndex > 1
          ? { slot_index: slot.slotIndex }
          : {}),
      }));

    this.assignmentsSaving.set(true);
    try {
      const updated = await this.bandService.saveAssignments(event.id, assignments);
      this.replaceEvent(updated);
      this.selectEvent(updated);
      this.showToast('Formación confirmada y guardada.');
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.assignmentsSaving.set(false);
    }
  }

  async openNotificationPreview(): Promise<void> {
    const event = this.selectedEvent();
    if (!event) return;
    if (this.assignmentsDirty()) {
      this.showToast('Confirma la formación antes de notificar a la banda.', 'error');
      return;
    }
    if (!this.confirmedCount()) {
      this.showToast('Asigna al menos un músico antes de enviar convocatorias.', 'error');
      return;
    }

    this.notificationOpen.set(true);
    this.notificationLoading.set(true);
    this.notificationPreview.set(null);
    this.notificationResult.set(null);
    this.notificationError.set('');

    try {
      const preview = await this.bandService.previewNotifications(event.id);
      this.notificationPreview.set(preview);
    } catch (error) {
      this.notificationError.set(this.errorMessage(error));
    } finally {
      this.notificationLoading.set(false);
    }
  }

  closeNotificationDialog(): void {
    if (this.notificationSending()) return;
    this.notificationOpen.set(false);
  }

  async sendNotifications(): Promise<void> {
    const event = this.selectedEvent();
    if (!event || this.notificationSending() || this.notificationResult()) return;

    this.notificationSending.set(true);
    this.notificationError.set('');
    try {
      const result = await this.bandService.notifyBand(event.id);
      this.notificationResult.set(result);
      this.notificationPreview.set(result);
      if (result.sent > 0) {
        this.showToast(`${result.sent} convocatoria(s) enviada(s).`);
      } else if (result.simulated > 0) {
        this.showToast(
          `Simulación completada: ${result.simulated} correo(s) registrados en la consola.`,
        );
      } else {
        this.showToast('No se pudo enviar ninguna convocatoria.', 'error');
      }
      await this.refreshEvents();
    } catch (error) {
      this.notificationError.set(this.errorMessage(error));
    } finally {
      this.notificationSending.set(false);
    }
  }

  askDelete(kind: PendingDelete['kind'], id: number, name: string): void {
    this.pendingDelete.set({ kind, id, name });
  }

  cancelDelete(): void {
    if (this.deleteSaving()) return;
    this.pendingDelete.set(null);
  }

  async confirmDelete(): Promise<void> {
    const pending = this.pendingDelete();
    if (!pending || this.deleteSaving()) return;

    this.deleteSaving.set(true);
    try {
      if (pending.kind === 'musician') {
        await this.bandService.deleteMusician(pending.id);
        this.musicians.update((musicians) =>
          musicians.filter((musician) => musician.id !== pending.id),
        );
        this.showToast(`Músico eliminado: ${pending.name}`);
        await this.refreshEvents();
      } else if (pending.kind === 'event') {
        await this.bandService.deleteEvent(pending.id);
        this.events.update((events) => events.filter((event) => event.id !== pending.id));
        if (this.selectedEventId() === pending.id) this.selectNearestEvent();
        this.showToast(`Fecha eliminada: ${pending.name}`);
      } else {
        await this.bandService.deleteUser(pending.id);
        this.users.update((users) => users.filter((user) => user.id !== pending.id));
        this.showToast(`Usuario eliminado: ${pending.name}`);
      }
      this.pendingDelete.set(null);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    } finally {
      this.deleteSaving.set(false);
    }
  }

  slotNumber(index: number): string {
    return `${index + 1}`.padStart(2, '0');
  }

  eventDateLabel(event: BandEvent): string {
    return this.formatDate(event.event_date, true);
  }

  eventShortDate(event: BandEvent): string {
    return this.formatDate(event.event_date, false);
  }

  eventTimeLabel(event: BandEvent): string {
    return (event.event_time || '').slice(0, 5);
  }

  notifiedLabel(event: BandEvent): string {
    if (!event.last_notified_at) return 'Sin convocatorias enviadas';
    const date = new Date(event.last_notified_at);
    if (Number.isNaN(date.getTime())) return 'Convocatoria enviada';
    return `Última convocatoria: ${new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)}`;
  }

  notificationModeLabel(preview: BandNotificationPreview | null): string {
    return preview?.mode === 'smtp' ? 'Envío real por SMTP' : 'Modo simulación';
  }

  notificationResultLabel(result: BandNotificationResult): string {
    if (result.sent > 0) {
      return `${result.sent} correo(s) enviados${result.failed ? ` · ${result.failed} fallido(s)` : ''}.`;
    }
    if (result.simulated > 0) {
      return `${result.simulated} correo(s) simulados. Revisa la consola del servidor para ver el contenido.`;
    }
    return 'No se pudo enviar ninguna convocatoria.';
  }

  private selectNearestEvent(): void {
    const events = this.events();
    const currentId = this.selectedEventId();
    const next = events.find((event) => event.id === currentId) ?? events[0] ?? null;
    this.selectEvent(next);
  }

  private resetDraft(event: BandEvent | null): void {
    const draft: Record<string, number | null> = {};
    const quantities = event?.instrument_quantities ?? {};
    for (const instrument of event?.instruments ?? []) {
      const total = Math.max(1, quantities[String(instrument.id)] ?? 1);
      for (let slotIndex = 1; slotIndex <= total; slotIndex++) {
        draft[this.slotKey(instrument.id, slotIndex)] = null;
      }
    }
    for (const assignment of event?.assignments ?? []) {
      const key = this.slotKey(assignment.instrument.id, assignment.slot_index ?? 1);
      draft[key] = assignment.musician.id;
    }
    this.assignmentDraft.set(draft);
    this.assignmentsDirty.set(false);
  }

  private async refreshEvents(): Promise<void> {
    try {
      const events = await this.bandService.listEvents();
      this.events.set(this.sortEvents(events));
      const currentId = this.selectedEventId();
      const selected = events.find((event) => event.id === currentId) ?? events[0] ?? null;
      this.selectEvent(selected);
    } catch (error) {
      this.showToast(this.errorMessage(error), 'error');
    }
  }

  private replaceMusician(updated: BandMusician): void {
    this.musicians.update((musicians) =>
      this.sortMusicians(
        musicians.map((musician) => (musician.id === updated.id ? updated : musician)),
      ),
    );
  }

  private replaceEvent(updated: BandEvent): void {
    this.events.update((events) =>
      this.sortEvents(events.map((event) => (event.id === updated.id ? updated : event))),
    );
  }

  private setMatrixSaving(musicianId: number, saving: boolean): void {
    this.matrixSavingIds.update((current) => {
      const next = new Set(current);
      saving ? next.add(musicianId) : next.delete(musicianId);
      return next;
    });
  }

  private sortInstruments(instruments: BandInstrument[]): BandInstrument[] {
    return [...instruments].sort(
      (left, right) => left.sort_order - right.sort_order || left.id - right.id,
    );
  }

  private sortMusicians(musicians: BandMusician[]): BandMusician[] {
    return [...musicians].sort((left, right) => left.name.localeCompare(right.name, 'es'));
  }

  private sortEvents(events: BandEvent[]): BandEvent[] {
    return [...events].sort((left, right) =>
      `${left.event_date}T${left.event_time}`.localeCompare(
        `${right.event_date}T${right.event_time}`,
      ),
    );
  }

  private formatDate(value: string, long: boolean): string {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;

    const formatted = new Intl.DateTimeFormat(
      'es-ES',
      long
        ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
        : { day: '2-digit', month: 'short', year: 'numeric' },
    ).format(date);

    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  private today(): string {
    const now = new Date();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');
    const day = `${now.getDate()}`.padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  private showToast(text: string, kind: ToastKind = 'ok'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast.set({ kind, text });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4500);
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = error.error?.detail;
      if (typeof detail === 'string') return detail;
      if (Array.isArray(detail)) {
        return detail.map((item) => item.msg ?? String(item)).join(' · ');
      }
    }
    return 'No se pudo completar la operación. Inténtalo de nuevo.';
  }
}
