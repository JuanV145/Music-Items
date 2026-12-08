import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AudioTrack } from '../../models/daw.models';
import * as fader from '../../daw-fader.utils';
import { AppIconComponent, StudioIconName } from '../../../../shared/components/icon/icon.component';

export interface TrackPanelItem {
  track: AudioTrack;
  index: number;
  name: string;
  color: string;
  muted: boolean;
  solo: boolean;
  pitchDraft: number;
  busy: boolean;
  pitchLabel: string;
}

@Component({
  selector: 'app-daw-track-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './daw-track-panel.component.html',
  styleUrl: './daw-track-panel.component.scss',
})
export class DawTrackPanelComponent {
  readonly faderSteps = fader.FADER_STEPS;

  @Input() items: TrackPanelItem[] = [];
  @Input() rulerHeight = 52;
  @Input() trackHeight = 78;
  @Input() minSemitones = -24;
  @Input() maxSemitones = 24;
  @Input() selectedTrackId: string | null = null;

  @ViewChild('trackList') private trackList?: ElementRef<HTMLDivElement>;

  @Output() readonly listScrolled = new EventEmitter<number>();
  @Output() readonly importRequested = new EventEmitter<void>();
  @Output() readonly trackSelected = new EventEmitter<string>();
  @Output() readonly colorChanged = new EventEmitter<{ trackId: string; color: string }>();
  @Output() readonly nameChanged = new EventEmitter<{ trackId: string; name: string }>();
  @Output() readonly muteToggle = new EventEmitter<string>();
  @Output() readonly soloToggle = new EventEmitter<string>();
  @Output() readonly removeTrack = new EventEmitter<string>();
  @Output() readonly volumeChanged = new EventEmitter<{ trackId: string; faderPos: number }>();
  @Output() readonly volumeReset = new EventEmitter<string>();
  @Output() readonly panChanged = new EventEmitter<{ trackId: string; pan: number }>();
  @Output() readonly panReset = new EventEmitter<string>();
  @Output() readonly pitchDraftChanged = new EventEmitter<{ trackId: string; value: number }>();
  @Output() readonly pitchApplied = new EventEmitter<string>();

  readonly trackByItem = (_: number, item: TrackPanelItem): string => item.track.id;

  onListScroll(event: Event): void {
    this.listScrolled.emit((event.target as HTMLDivElement).scrollTop);
  }

  setScrollTop(scrollTop: number): void {
    if (this.trackList) this.trackList.nativeElement.scrollTop = scrollTop;
  }

  instrumentIcon(name: string): StudioIconName {
    const n = (name || '').toLowerCase();
    if (/(voz|vocal|coro|lead|backing|mic|cant)/.test(n)) return 'mic';
    if (/(guitar|gtr|bajo|bass|acust|acúst|electr)/.test(n)) return 'guitar';
    if (/(piano|tecl|key|synth|pad|organ|órgan|rhodes)/.test(n)) return 'piano';
    if (/(drum|bater|perc|kick|bombo|snare|caja|loop|click)/.test(n)) return 'drum';
    return 'waves';
  }

  faderPos(track: AudioTrack): number {
    return fader.faderPosition(track.volume ?? 1);
  }

  volumeDbLabel(track: AudioTrack): string {
    const db = fader.faderDbValue(track.volume ?? 1);
    if (db <= -59.5) return '-∞';
    return `${db > 0 ? '+' : ''}${db.toFixed(1)}dB`;
  }

  panPercent(track: AudioTrack): number {
    return Math.round((track.pan ?? 0) * 100);
  }

  panText(track: AudioTrack): string {
    const p = track.pan ?? 0;
    if (Math.abs(p) < 0.01) return 'C';
    return `${p < 0 ? 'L' : 'R'}${Math.round(Math.abs(p) * 100)}`;
  }

  onVolumeInput(trackId: string, event: Event): void {
    const pos = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(pos)) {
      this.volumeChanged.emit({ trackId, faderPos: pos });
    }
  }

  onPanInput(trackId: string, event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(raw)) {
      const pan = Math.abs(raw) <= 3 ? 0 : Math.max(-1, Math.min(1, raw / 100));
      this.panChanged.emit({ trackId, pan });
    }
  }
}
