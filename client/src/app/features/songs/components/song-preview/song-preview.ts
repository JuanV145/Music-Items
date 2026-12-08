import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { SongPreviewStats } from '../../models/song-preview-stats.model';
import { CommonModule } from '@angular/common';

import { PreviewRendererService } from '../../services/preview-renderer.service';
import { SongPreviewData, SongTextViewMode } from '../../models/song-preview.model';
import { AppIconComponent } from '../../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-song-preview',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './song-preview.html',
  styleUrls: ['./song-preview.scss']
})
export class SongPreviewComponent implements AfterViewInit, OnChanges {
  @Input() data: SongPreviewData | null = null;
  @Input() showViewControls = false;
  @Input() viewMode: SongTextViewMode = 'all';
  @Output() viewModeChange = new EventEmitter<SongTextViewMode>();
  @Output() statsChanged = new EventEmitter<SongPreviewStats>();

  @ViewChild('chartPage')
  chartPage!: ElementRef<HTMLElement>;

  readonly minZoom = 0.5;
  readonly maxZoom = 2;
  zoomLevel = 1;

  private viewReady = false;
  private renderedView: SongTextViewMode | null = null;

  get zoomPercent(): number {
    return Math.round(this.zoomLevel * 100);
  }

  get hasContent(): boolean {
    return !!this.data && [this.data.title, this.data.artist, this.data.structure, this.data.songText]
      .some(value => String(value ?? '').trim().length > 0);
  }

  constructor(private previewRenderer: PreviewRendererService) { }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.viewReady) return;
    const dataChanged = !!changes['data'];
    const viewChanged = !!changes['viewMode'] && this.viewMode !== this.renderedView;
    if (dataChanged || viewChanged) {
      this.render();
    }
  }

  changeZoom(amount: number): void {
    this.zoomLevel = Math.min(
      this.maxZoom,
      Math.max(this.minZoom, Math.round((this.zoomLevel + amount) * 10) / 10)
    );
  }

  resetZoom(): void {
    this.zoomLevel = 1;
  }

  get baseViewMode(): 'all' | 'lyrics' | 'chords' {
    if (this.viewMode === 'lyrics' || this.viewMode === 'lyrics-complete') return 'lyrics';
    if (this.viewMode === 'chords' || this.viewMode === 'chords-complete') return 'chords';
    return 'all';
  }

  get isCompleteView(): boolean {
    return (
      this.viewMode === 'complete' ||
      this.viewMode === 'lyrics-complete' ||
      this.viewMode === 'chords-complete'
    );
  }

  selectBaseView(base: 'all' | 'lyrics' | 'chords'): void {
    const complete = this.isCompleteView;
    const next: SongTextViewMode =
      base === 'all'
        ? complete
          ? 'complete'
          : 'all'
        : base === 'lyrics'
          ? complete
            ? 'lyrics-complete'
            : 'lyrics'
          : complete
            ? 'chords-complete'
            : 'chords';
    this.setViewMode(next);
  }

  toggleCompleteView(): void {
    const base = this.baseViewMode;
    const complete = !this.isCompleteView;
    const next: SongTextViewMode =
      base === 'all'
        ? complete
          ? 'complete'
          : 'all'
        : base === 'lyrics'
          ? complete
            ? 'lyrics-complete'
            : 'lyrics'
          : complete
            ? 'chords-complete'
            : 'chords';
    this.setViewMode(next);
  }

  setViewMode(mode: SongTextViewMode): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    this.viewModeChange.emit(mode);
    this.render();
  }

  private render(): void {
    if (!this.data || !this.chartPage) {
      return;
    }

    const stats = this.previewRenderer.renderPreview(
      this.data,
      this.chartPage.nativeElement,
      this.viewMode
    );

    this.renderedView = this.viewMode;
    this.statsChanged.emit(stats);
  }
}