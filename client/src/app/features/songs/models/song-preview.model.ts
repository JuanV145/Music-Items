export type SongTextViewMode =
  | 'all'
  | 'complete'
  | 'lyrics'
  | 'lyrics-complete'
  | 'chords'
  | 'chords-complete';

export interface SongPreviewData {
  title: string;
  artist: string;
  key: string;
  mode: string;
  tempo: string | number;
  time: string;
  structure: string;
  songText: string;
}