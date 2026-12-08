export interface TimeMark {
  time: number;
  label: string;
  subLabel?: string;
  measure?: number;
}

export interface GridLine {
  time: number;
  isBar?: boolean;
}

export interface RulerView {
  pixelsPerSecond: number;
  scrollOffset: number;
  visibleDuration: number;
  projectDuration: number;
  tempo?: number;
  timeSignature?: string;
}

const MARK_INTERVALS = [0.125, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
const GRID_INTERVALS = [0.0625, 0.125, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
const BAR_STEPS = [1, 2, 4, 8, 16, 32, 64, 128, 256];

export function parseTimeSignature(sig: string | undefined): { beats: number; unit: number } {
  const match = /^(\d+)\s*\/\s*(\d+)$/.exec((sig ?? '4/4').trim());
  if (!match) return { beats: 4, unit: 4 };
  const beats = Math.max(1, Math.min(16, Number(match[1]) || 4));
  const unit = Number(match[2]) === 8 ? 8 : 4;
  return { beats, unit };
}

export function getTimingMetrics(tempo = 120, timeSignature = '4/4'): {
  beatsPerBar: number;
  beatSec: number;
  barSec: number;
} {
  const safeTempo = Math.max(20, Math.min(300, Number.isFinite(tempo) ? tempo : 120));
  const { beats, unit } = parseTimeSignature(timeSignature);
  const beatSec = (60 / safeTempo) * (unit === 8 ? 0.5 : 1);
  return {
    beatsPerBar: beats,
    beatSec,
    barSec: beatSec * beats,
  };
}

export function formatMeasureBeat(seconds: number, tempo = 120, timeSignature = '4/4'): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const { beatsPerBar, beatSec, barSec } = getTimingMetrics(tempo, timeSignature);
  const barIndex = Math.floor((safe + 1e-6) / barSec);
  const rem = Math.max(0, safe - barIndex * barSec);
  const beatIndex = Math.min(beatsPerBar - 1, Math.floor((rem + 1e-6) / beatSec));
  return `${String(barIndex + 1).padStart(3, '0')}.${beatIndex + 1}`;
}

export function measureToSeconds(measure: number, tempo = 120, timeSignature = '4/4'): number {
  const { barSec } = getTimingMetrics(tempo, timeSignature);
  return Math.max(0, (Math.max(1, measure) - 1) * barSec);
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const total = Math.floor(safe);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}

function formatRulerTime(seconds: number, interval: number): string {
  if (interval >= 1) return formatTime(seconds);
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const whole = Math.floor(safe + 1e-8);
  const milliseconds = Math.round((safe - whole) * 1000);
  if (milliseconds <= 0) return formatTime(whole);
  return `${formatTime(whole)}.${String(milliseconds).padStart(3, '0').replace(/0+$/, '')}`;
}

function pickInterval(intervals: number[], pixelsPerSecond: number, desiredPixels: number, fallback: number): number {
  return intervals.find((interval) => interval * pixelsPerSecond >= desiredPixels) ?? fallback;
}

/** Calcula marcas de compás/tiempo y líneas de cuadrícula, reutilizando el resultado si el rango no cambia. */
export class TimelineRuler {
  private marksCache: { key: string; value: TimeMark[] } | null = null;
  private gridCache: { key: string; value: GridLine[] } | null = null;

  invalidate(): void {
    this.marksCache = null;
    this.gridCache = null;
  }

  marks(view: RulerView): TimeMark[] {
    if (view.tempo && view.tempo > 0) {
      return this.measureMarks(view);
    }
    const interval = pickInterval(MARK_INTERVALS, view.pixelsPerSecond, 72, 14400);
    const { first, last } = this.visibleRange(view, interval);
    const key = `t|${interval}|${first}|${last}`;
    if (this.marksCache?.key === key) return this.marksCache.value;
    const marks: TimeMark[] = [];
    for (let time = first; time <= last && marks.length < 1200; time += interval) {
      const normalized = Number(time.toFixed(4));
      marks.push({ time: normalized, label: formatRulerTime(normalized, interval) });
    }
    this.marksCache = { key, value: marks };
    return marks;
  }

  private measureMarks(view: RulerView): TimeMark[] {
    const { barSec } = getTimingMetrics(view.tempo, view.timeSignature);
    const stepBars = BAR_STEPS.find((bars) => bars * barSec * view.pixelsPerSecond >= 58) ?? 256;
    const interval = stepBars * barSec;
    const { first, last } = this.visibleRange(view, interval);
    const key = `m|${view.tempo}|${view.timeSignature}|${stepBars}|${first.toFixed(3)}|${last.toFixed(3)}`;
    if (this.marksCache?.key === key) return this.marksCache.value;

    const marks: TimeMark[] = [];
    for (let time = first; time <= last && marks.length < 1200; time += interval) {
      const normalized = Number(time.toFixed(4));
      const measure = Math.round(normalized / barSec) + 1;
      marks.push({
        time: normalized,
        measure,
        label: String(measure),
        subLabel: formatTime(normalized),
      });
    }
    this.marksCache = { key, value: marks };
    return marks;
  }

  grid(view: RulerView): GridLine[] {
    if (view.tempo && view.tempo > 0) {
      return this.measureGrid(view);
    }
    const interval = pickInterval(GRID_INTERVALS, view.pixelsPerSecond, 30, 14400);
    const { first, last } = this.visibleRange(view, interval);
    const key = `t|${interval}|${first}|${last}`;
    if (this.gridCache?.key === key) return this.gridCache.value;
    const lines: GridLine[] = [];
    for (let time = first; time <= last && lines.length < 2400; time += interval) {
      lines.push({ time: Number(time.toFixed(4)) });
    }
    this.gridCache = { key, value: lines };
    return lines;
  }

  private measureGrid(view: RulerView): GridLine[] {
    const { beatsPerBar, beatSec, barSec } = getTimingMetrics(view.tempo, view.timeSignature);
    const showBeats = beatSec * view.pixelsPerSecond >= 18;
    const stepSec = showBeats
      ? beatSec
      : (BAR_STEPS.find((bars) => bars * barSec * view.pixelsPerSecond >= 24) ?? 64) * barSec;
    const { first, last } = this.visibleRange(view, stepSec);
    const key = `m|${view.tempo}|${view.timeSignature}|${stepSec.toFixed(4)}|${first.toFixed(3)}|${last.toFixed(3)}`;
    if (this.gridCache?.key === key) return this.gridCache.value;

    const lines: GridLine[] = [];
    for (let time = first; time <= last && lines.length < 2400; time += stepSec) {
      const normalized = Number(time.toFixed(4));
      const beatIndex = Math.round(normalized / beatSec);
      const isBar = !showBeats || beatIndex % beatsPerBar === 0;
      lines.push({ time: normalized, isBar });
    }
    this.gridCache = { key, value: lines };
    return lines;
  }

  private visibleRange(view: RulerView, interval: number): { first: number; last: number } {
    const duration = Math.max(view.projectDuration, view.visibleDuration, 30);
    const first = Math.floor((view.scrollOffset + 1e-9) / interval) * interval;
    const last = Math.min(duration + interval, view.scrollOffset + view.visibleDuration + interval * 2);
    return { first, last };
  }
}
