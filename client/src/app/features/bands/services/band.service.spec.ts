import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BandEvent, BandInstrument, BandMusician } from '../models/band.models';
import { BandService } from './band.service';

const PIANO: BandInstrument = { id: 1, name: 'Piano', sort_order: 1 };
const GUITAR: BandInstrument = {
  id: 2,
  name: 'Guitarra eléctrica',
  sort_order: 2,
};

const JUAN: BandMusician = {
  id: 9,
  name: 'Juan',
  email: 'juan@example.com',
  instruments: [PIANO, GUITAR],
};

const EVENT: BandEvent = {
  id: 4,
  name: 'Ensayo general',
  event_date: '2026-12-20',
  event_time: '19:30:00',
  instruments: [PIANO],
  assignments: [],
};

describe('BandService', () => {
  let service: BandService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BandService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('loads the instrument columns and tolerates an empty response', async () => {
    const instrumentsPromise = service.listInstruments();

    const request = httpTesting.expectOne('/api/bands/instruments/');
    expect(request.request.method).toBe('GET');
    request.flush([PIANO, GUITAR]);

    await expect(instrumentsPromise).resolves.toEqual([PIANO, GUITAR]);
  });

  it('creates a musician with the selected instrument ids', async () => {
    const createdPromise = service.createMusician({
      name: 'Juan',
      email: 'juan@example.com',
      instrument_ids: [1, 2],
    });

    const request = httpTesting.expectOne('/api/bands/musicians/');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Juan',
      email: 'juan@example.com',
      instrument_ids: [1, 2],
    });
    request.flush(JUAN);

    await expect(createdPromise).resolves.toEqual(JUAN);
  });

  it('updates the quick matrix toggle through the musician endpoint', async () => {
    const updatedPromise = service.updateMusician(9, { instrument_ids: [2] });

    const request = httpTesting.expectOne('/api/bands/musicians/9');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ instrument_ids: [2] });
    request.flush({ ...JUAN, instruments: [GUITAR] });

    await expect(updatedPromise).resolves.toMatchObject({ id: 9 });
  });

  it('saves an event lineup with instrument and musician ids', async () => {
    const savedPromise = service.saveAssignments(4, [{ instrument_id: 1, musician_id: 9 }]);

    const request = httpTesting.expectOne('/api/bands/events/4/assignments');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      assignments: [{ instrument_id: 1, musician_id: 9 }],
    });
    request.flush({ ...EVENT, assignments: [] });

    await expect(savedPromise).resolves.toMatchObject({ id: 4 });
  });

  it('previews and sends band notifications', async () => {
    const previewPromise = service.previewNotifications(4);
    const previewRequest = httpTesting.expectOne('/api/bands/events/4/notifications/preview');
    expect(previewRequest.request.method).toBe('GET');
    previewRequest.flush({
      mode: 'preview',
      smtp_configured: false,
      warning: 'Modo simulación activo',
      messages: [],
    });
    await expect(previewPromise).resolves.toMatchObject({ mode: 'preview' });

    const notifyPromise = service.notifyBand(4);
    const notifyRequest = httpTesting.expectOne('/api/bands/events/4/notifications');
    expect(notifyRequest.request.method).toBe('POST');
    expect(notifyRequest.request.body).toEqual({});
    notifyRequest.flush({
      mode: 'preview',
      smtp_configured: false,
      warning: null,
      messages: [],
      sent: 0,
      simulated: 1,
      failed: 0,
    });

    await expect(notifyPromise).resolves.toMatchObject({ simulated: 1 });
  });
});
