import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-editor-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './editor-panel.html',
  styleUrls: ['./editor-panel.scss']
})
export class EditorPanelComponent {
  @Input() structureContent = '';
  @Input() songContent = '';

  @Output() structureContentChange = new EventEmitter<string>();
  @Output() songContentChange = new EventEmitter<string>();
  @Output() contentChanged = new EventEmitter<void>();
  @Output() textChanged = new EventEmitter<void>();
  @Output() sectionInserted = new EventEmitter<string>();

  @ViewChild('songEditor')
  editorRef!: ElementRef<HTMLTextAreaElement>;

  onContentChanged(): void {
    this.structureContentChange.emit(this.structureContent);
    this.songContentChange.emit(this.songContent);
    this.contentChanged.emit();
    this.textChanged.emit();
  }

  private readonly sectionLabels: Record<string, string> = {
    intro: 'Intro',
    verse: 'Estrofa',
    'pre-chorus': 'Pre-Coro',
    chorus: 'Coro',
    'post-chorus': 'Post-Coro',
    bridge: 'Puente',
    outro: 'Salida',
    vamp: 'Vamp',
    refrain: 'Estribillo',
    solo: 'Solo',
    instrumental: 'Instrumental',
  };

  insertSection(sectionName: string): void {
    const label = this.sectionLabels[sectionName] ?? sectionName;
    if (!this.editorRef) {
      this.sectionInserted.emit(label);
      return;
    }

    const textarea = this.editorRef.nativeElement;
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\[${escaped}(?:\\s+(\\d+))?\\]`, 'gi');
    let maxNum = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(textarea.value)) !== null) {
      const num = match[1] ? Number(match[1]) : 1;
      if (num > maxNum) maxNum = num;
    }

    const numberedLabel = `${label} ${maxNum + 1}`;
    const insertText = `\n[${numberedLabel}]\n`;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;

    textarea.value =
      textarea.value.substring(0, startPos) +
      insertText +
      textarea.value.substring(endPos);

    textarea.selectionStart =
      textarea.selectionEnd =
      startPos + insertText.length;

    this.songContent = textarea.value;
    this.songContentChange.emit(this.songContent);

    textarea.focus();

    this.textChanged.emit();
    this.contentChanged.emit();
    this.sectionInserted.emit(sectionName);
  }
}