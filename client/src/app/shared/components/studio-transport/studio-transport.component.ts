import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AppIconComponent } from '../icon/icon.component';

/**
 * Barra de transporte unificada para metrónomo, DAW y visualizador.
 * Comparte controles de reproducción, tempo (BPM), compás y lectura temporal.
 */
@Component({
  selector: 'app-studio-transport',
  standalone: true,
  imports: [AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="transport-bar" [class.is-playing]="isPlaying()">
      <div class="transport-actions">
        <button
          type="button"
          class="t-btn t-play"
          [class.is-active]="isPlaying() && !isPaused()"
          [disabled]="disabled()"
          [attr.aria-label]="playLabel()"
          [title]="playLabel()"
          (click)="playToggle.emit()"
        >
          <app-icon [name]="isPlaying() && !isPaused() && !showPause() ? 'square' : 'play'" [size]="14" />
        </button>

        @if (showPause()) {
          <button
            type="button"
            class="t-btn"
            [class.is-active]="isPaused()"
            [disabled]="disabled() || (!isPlaying() && !isPaused())"
            aria-label="Pausar"
            title="Pausar"
            (click)="pauseClick.emit()"
          >
            <app-icon name="pause" [size]="14" />
          </button>
        }

        @if (showStop()) {
          <button
            type="button"
            class="t-btn"
            [disabled]="disabled() || (!isPlaying() && !isPaused())"
            [attr.aria-label]="stopLabel()"
            [title]="stopLabel()"
            (click)="stopClick.emit()"
          >
            <app-icon name="square" [size]="13" />
          </button>
        }
      </div>

      @if (bpm() !== null) {
        <div class="transport-divider" aria-hidden="true"></div>
        <div class="transport-metric" title="Tempo (BPM)">
          <span class="t-label">BPM</span>
          @if (bpmEditable()) {
            <button
              type="button"
              class="t-step"
              aria-label="Disminuir BPM"
              (click)="stepBpm(-1)"
            >
              <app-icon name="minus" [size]="12" />
            </button>
            <span class="t-value">{{ bpm() }}</span>
            <button
              type="button"
              class="t-step"
              aria-label="Aumentar BPM"
              (click)="stepBpm(1)"
            >
              <app-icon name="plus" [size]="12" />
            </button>
          } @else {
            <span class="t-value">{{ bpm() }}</span>
          }
        </div>
      }

      @if (timeSignature()) {
        <div class="transport-divider" aria-hidden="true"></div>
        <div class="transport-metric" title="Compás">
          <span class="t-label">COMPÁS</span>
          <span class="t-value">{{ timeSignature() }}</span>
        </div>
      }

      @if (timeDisplay()) {
        <div class="transport-divider" aria-hidden="true"></div>
        <div class="transport-time" title="Tiempo">
          {{ timeDisplay() }}
        </div>
      }
    </div>
  `,
  styleUrl: './studio-transport.component.scss',
})
export class StudioTransportComponent {
  readonly isPlaying = input<boolean>(false);
  readonly isPaused = input<boolean>(false);
  readonly showPause = input<boolean>(false);
  readonly showStop = input<boolean>(true);
  readonly bpm = input<number | null>(null);
  readonly bpmEditable = input<boolean>(false);
  readonly timeSignature = input<string | null>(null);
  readonly timeDisplay = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  readonly playLabel = input<string>('Reproducir');
  readonly stopLabel = input<string>('Detener');

  readonly playToggle = output<void>();
  readonly pauseClick = output<void>();
  readonly stopClick = output<void>();
  readonly bpmChange = output<number>();

  stepBpm(delta: number): void {
    const current = this.bpm();
    if (current === null) return;
    const next = Math.min(260, Math.max(30, current + delta));
    if (next !== current) {
      this.bpmChange.emit(next);
    }
  }
}
