import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/icon/icon.component';
import { StudioTransportComponent } from '../../../../shared/components/studio-transport/studio-transport.component';

@Component({
  selector: 'app-song-header',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, AppIconComponent, StudioTransportComponent],
  templateUrl: './song-header.html',
  styleUrls: ['./song-header.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
})
export class SongHeaderComponent {
  @Input() form!: FormGroup;

  @Input() viewOnly = false;
  @Input() hideMetadata = false;

  @Input() isMetronomePlaying = false;
  @Input() hideMetronome = false;
  @Input() hideYoutube = false;
  @Input() hideSave = false;
  @Input() hasYoutubeUrl = false;
  @Input() canEditYoutube = false;
  @Input() currentSongId: number | null = null;

  @Output() toggleMetronome = new EventEmitter<void>();
  @Output() fileSelected = new EventEmitter<Event>();
  @Output() openTranspose = new EventEmitter<void>();
  @Output() exportTXT = new EventEmitter<void>();
  @Output() exportPDF = new EventEmitter<void>();
  @Output() showLoadSongDialog = new EventEmitter<void>();
  @Output() toggleYoutubePanel = new EventEmitter<void>();
  @Output() saveSong = new EventEmitter<void>();

  get numericTempo(): number {
    const val = Number(this.form?.value?.tempo);
    return Number.isFinite(val) && val > 0 ? val : 72;
  }
}
