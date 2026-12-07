import { vi } from 'vitest';
import { BandEvent, BandInstrument, BandMusician } from '../../models/band.models';
import { BandService } from '../../services/band.service';
import { BandsComponent } from './bands.component';

const PIANO: BandInstrument = { id: 1, name: 'Piano', sort_order: 1 };
const GUITAR: BandInstrument = { id: 2, name: 'Guitarra eléctrica', sort_order: 2 };

const JUAN: BandMusician = {
  id: 9,
  name: 'Juan',
  email: 'juan@example.com',
  instruments: [PIANO],
};

const MARIA: BandMusician = {
  id: 10,
  name: 'María',
  email: 'maria@example.com',
  instruments: [GUITAR],
};

const EVENT: BandEvent = {
  id: 4,
  name: 'Ensayo general',
  event_date: '2026-12-20',
  event_time: '19:30:00',
  instruments: [PIANO, GUITAR],
  assignments: [],
};

function buildService(): BandService {
  return {
    updateMusician: vi.fn().mockResolvedValue({ ...JUAN, instruments: [PIANO, GUITAR] }),
    saveAssignments: vi.fn().mockResolvedValue({
      ...EVENT,
      assignments: [{ id: 1, event_id: 4, instrument: GUITAR, musician: MARIA }],
    }),
    previewNotifications: vi.fn(),
    notifyBand: vi.fn(),
  } as unknown as BandService;
}

describe('BandsComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('builds the event formation from saved assignments', () => {
    const component = new BandsComponent(buildService());
    component.musicians.set([JUAN, MARIA]);
    component.events.set([
      {
        ...EVENT,
        assignments: [{ id: 1, event_id: 4, instrument: PIANO, musician: JUAN }],
      },
    ]);

    component.selectEvent(component.events()[0]);

    expect(component.assignmentFor(PIANO.id)).toBe(JUAN.id);
    expect(component.assignmentFor(GUITAR.id)).toBeNull();
    expect(component.assignedCount()).toBe(1);
    expect(component.assignmentsDirty()).toBe(false);
  });

  it('saves only the assigned slots when confirming a formation', async () => {
    vi.useFakeTimers();
    const service = buildService();
    const component = new BandsComponent(service);
    component.musicians.set([JUAN, MARIA]);
    component.events.set([EVENT]);
    component.selectEvent(EVENT);

    component.setAssignment(GUITAR.id, 1, MARIA.id);
    expect(component.assignmentsDirty()).toBe(true);

    await component.saveFormation();

    expect(service.saveAssignments).toHaveBeenCalledWith(4, [
      { instrument_id: GUITAR.id, musician_id: MARIA.id },
    ]);
    expect(component.assignmentsDirty()).toBe(false);
    expect(component.assignmentFor(GUITAR.id)).toBe(MARIA.id);
  });

  it('toggles a matrix cell through the musician update endpoint', async () => {
    const service = buildService();
    const component = new BandsComponent(service);
    component.musicians.set([JUAN]);

    const input = { checked: true };
    await component.toggleMatrix(JUAN, GUITAR.id, { target: input } as unknown as Event);

    expect(service.updateMusician).toHaveBeenCalledWith(JUAN.id, {
      instrument_ids: [PIANO.id, GUITAR.id],
    });
    expect(component.hasInstrument(component.musicians()[0], GUITAR.id)).toBe(true);
  });
});
