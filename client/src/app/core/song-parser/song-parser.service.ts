import { Injectable } from '@angular/core';
import { SongTextViewMode } from '../../features/songs/models/song-preview.model';

@Injectable({
  providedIn: 'root'
})
export class SongParserService {

  private CHROMATIC_SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  private CHROMATIC_FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];

  private SEC_COLOR: Record<string, number> = {
    intro:0, verse:1, verso:1, 'pre-chorus':2, 'pre-coro':2,
    chorus:3, coro:3, 'post-chorus':4, 'post-coro':4,
    bridge:5, puente:5, outro:6, interlude:4, interludio:4,
  };

  private SEC_ABBREV: Record<string, string> = {
    intro:'I', verse:'V', verso:'V', 'pre-chorus':'PC', 'pre-coro':'PC',
    chorus:'C', coro:'C', 'post-chorus':'PC', 'post-coro':'PC',
    bridge:'B', puente:'P', outro:'O', interlude:'IL', interludio:'IL',
  };

  private CHORD_PAT = /^[A-G][b#]?((maj|min|m|M)\d*|dim7?|aug|sus[24]?|add\d+|[+\-°ø]|\d+|6\/9|\([^)]*\)|[b#](5|9|11|13)|\/[A-G][b#]?)*$/;

  constructor() {
    this.SEC_ABBREV['post-chorus'] = 'PC';
    this.SEC_ABBREV['post-coro'] = 'PC';
  }

  parseSong(text: string): any[] {
    const lines = text.split('\n');
    const sections: any[] = [];
    let cur: any = null;
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const sm = line.match(/^\[(.+?)\](?:\s*\|\s*(.+))?/);

      if (sm) {
        if (cur) sections.push(cur);
        cur = { label: sm[1].trim(), note: sm[2]?.trim() || '', blocks: [] };
        i++; continue;
      }

      if (!cur) { cur = { label:'', note:'', blocks:[] }; }

      if (line.trim() === '') {
        if (cur.blocks.length) cur.blocks.push({ type:'spacer' });
        i++; continue;
      }

      if (this.isChordLine(line)) {
        let ni = i + 1;
        while (ni < lines.length && lines[ni].trim() === '') ni++;
        const next = ni < lines.length ? lines[ni] : '';

        if (next && !next.match(/^\[/) && !this.isChordLine(next)) {
          cur.blocks.push({ type:'pair', chords: line, lyrics: next });
          i = ni + 1;
        } else {
          cur.blocks.push({ type:'chords-only', chords: line });
          i++;
        }
      } else {
        cur.blocks.push({ type:'lyrics', text: line });
        i++;
      }
    }
    if (cur) sections.push(cur);
    return sections.filter(s => s.label || s.blocks.length);
  }

  public isChordToken(t: string): boolean {
    return !!t && this.CHORD_PAT.test(t);
  }

  public isChordLine(line: string): boolean {
    const tokens = line.split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every(this.isChordToken.bind(this));
  }

  /** Une los acordes de una línea con separación uniforme (modo "solo acordes"). */
  public normalizeChordLine(line: string): string {
    return line.split(/\s+/).filter(Boolean).join('    ');
  }

  parseStructure(text: string): any[] {
    return text.split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(raw => {

        const secMatch = raw.match(/^(.+?)\s*\|\s*(.+)$/);
        let label = raw, note = '', reps = null;

        if (secMatch) {
          label = secMatch[1].trim();
          note = secMatch[2].trim();
        }

        const m = label.match(/^(.*?)\s*(?:\(\s*(?:[x×]\s*(\d+)|(\d+)\s*[x×])\s*\)|(?:[x×]\s*(\d+)|(\d+)\s*[x×]))\s*$/i);
        if (m && m[1].trim()) {
          const parsedReps = parseInt(m[2] || m[3] || m[4] || m[5], 10);
          if (Number.isInteger(parsedReps) && parsedReps >= 1 && parsedReps <= 8) {
            label = m[1].trim();
            reps = parsedReps;
          }
        }

        return {
          label,
          note,
          reps,
          ci: this.colorOf(label),
          abbrev: this.abbrevOf(label)
        };
      });
  }

  public colorOf(label: string): number {
    const key = label.toLowerCase().replace(/\s*\d+\s*$/, '').trim();
    for (const [k, v] of Object.entries(this.SEC_COLOR)) {
      if (key === k || key.startsWith(k)) return v;
    }

    return Object.keys(this.SEC_COLOR).length % 7;
  }

  public abbrevOf(label: string): string {
    const key = label.toLowerCase().replace(/\s*\d+\s*$/, '').trim();
    const num = (label.match(/\d+$/) || [''])[0];
    for (const [k, v] of Object.entries(this.SEC_ABBREV)) {
      if (key === k || key.startsWith(k)) return v + num;
    }
    return label.slice(0, 2).toUpperCase() + num;
  }

  transposeNote(note: string, semis: number, pref: 'sharp' | 'flat' | null): string {

    let outArr;
    if (pref === 'sharp') outArr = this.CHROMATIC_SHARP;
    else if (pref === 'flat') outArr = this.CHROMATIC_FLAT;
    else outArr = note.includes('b') ? this.CHROMATIC_FLAT : this.CHROMATIC_SHARP;
    let i = this.CHROMATIC_SHARP.indexOf(note);
    if (i === -1) i = this.CHROMATIC_FLAT.indexOf(note);
    return i === -1 ? note : outArr[((i + semis) % 12 + 12) % 12];
  }

  transposeChord(chord: string, semis: number, pref: 'sharp' | 'flat' | null): string {
    const parts = chord.split('/');
    const tx = (s: string) => s.replace(/^([A-G][b#]?)(.*)$/, (_, r, suf) => this.transposeNote(r, semis, pref) + suf);
    return parts.map(tx).join('/');
  }

  semisFromKeys(from: string, to: string): number {
    const af = from.includes('b') ? this.CHROMATIC_FLAT : this.CHROMATIC_SHARP;
    const at = to.includes('b')   ? this.CHROMATIC_FLAT : this.CHROMATIC_SHARP;
    const fi = af.indexOf(from), ti = at.indexOf(to);
    if (fi < 0 || ti < 0) return 0;
    let d = ti - fi;
    if (d < -6) d += 12; if (d > 6) d -= 12;
    return d;
  }

  transposeLine(line: string, semis: number, pref: 'sharp' | 'flat' | null): string {

    let out = '';
    let lastEnd = 0;
    let carry = 0;
    const tokenRe = /\S+/g;
    let m;
    while ((m = tokenRe.exec(line)) !== null) {
      const token = m[0];
      const start = m.index;
      let ws = line.slice(lastEnd, start);
      if (ws.length) {
        const newLen = Math.max(1, ws.length - carry);
        ws = ' '.repeat(newLen);
        carry = 0;
      }
      out += ws;
      const newToken = (this.isChordToken(token) && token.length) ? this.transposeChord(token, semis, pref) : token;
      out += newToken;
      carry += newToken.length - token.length;
      lastEnd = start + token.length;
    }
    out += line.slice(lastEnd);
    return out;
  }

  transposeText(text: string, semis: number, pref: 'sharp' | 'flat' | null): string {
    if (!semis) return text;
    return text.split('\n').map(line => {
      if (line.match(/^\[/)) return line;
      if (!this.isChordLine(line)) return line;
      return this.transposeLine(line, semis, pref);
    }).join('\n');
  }

  extractRepetition(raw: string): { text: string; reps: number | null } {
    const value = String(raw ?? '');
    const m = value.match(
      /^(.*?)\s*(?:\(\s*(?:[x×]\s*(\d+)|(\d+)\s*[x×])\s*\)|(?:[x×]\s*(\d+)|(\d+)\s*[x×]))\s*$/i,
    );
    if (!m || !m[1].trim()) {
      return { text: value, reps: null };
    }
    const n = parseInt(m[2] || m[3] || m[4] || m[5], 10);
    if (!Number.isInteger(n) || n < 1 || n > 8) {
      return { text: value, reps: null };
    }
    return { text: m[1].trimEnd(), reps: n };
  }

  private expandLineRepetitions(blocks: any[]): any[] {
    const out: any[] = [];
    for (const blk of blocks) {
      if (blk.type === 'pair') {
        const lyricRep = this.extractRepetition(blk.lyrics);
        const chordRep = lyricRep.reps ? null : this.extractRepetition(blk.chords);
        const reps = lyricRep.reps ?? chordRep?.reps ?? 1;
        const cleanBlock = lyricRep.reps
          ? { ...blk, lyrics: lyricRep.text }
          : chordRep?.reps
            ? { ...blk, chords: chordRep.text }
            : blk;
        for (let i = 0; i < reps; i++) {
          out.push({ ...cleanBlock });
        }
      } else if (blk.type === 'lyrics') {
        const rep = this.extractRepetition(blk.text);
        const reps = rep.reps ?? 1;
        for (let i = 0; i < reps; i++) {
          out.push({ ...blk, text: rep.text });
        }
      } else if (blk.type === 'chords-only') {
        const rep = this.extractRepetition(blk.chords);
        const reps = rep.reps ?? 1;
        for (let i = 0; i < reps; i++) {
          out.push({ ...blk, chords: rep.text });
        }
      } else {
        out.push(blk);
      }
    }
    return out;
  }

  buildSectionsForView(
    songText: string,
    structText: string,
    view: SongTextViewMode,
  ): { sections: any[]; missingStructure: boolean } {
    const rawSections = this.parseSong(songText).filter((s) => s.label || s.blocks.length);
    const structure = structText ? this.parseStructure(structText) : [];
    const isComplete =
      view === 'complete' || view === 'lyrics-complete' || view === 'chords-complete';
    const contentMode: 'all' | 'lyrics' | 'chords' = view.startsWith('lyrics')
      ? 'lyrics'
      : view.startsWith('chords')
        ? 'chords'
        : 'all';

    let missingStructure = false;
    let workingSections = rawSections;

    if (isComplete) {
      if (!structure.length) {
        missingStructure = true;
      } else {
        const normalizeLabel = (value: string) =>
          this.extractRepetition(String(value ?? '').trim().replace(/^\[|\]$/g, ''))
            .text.trim()
            .toLowerCase();

        const byLabel = new Map<string, any>();
        for (const sec of rawSections) {
          if (!sec.label) continue;
          const key = normalizeLabel(sec.label);
          if (key && !byLabel.has(key)) {
            byLabel.set(key, sec);
          }
        }

        const expanded: any[] = [];
        for (const item of structure) {
          const structReps =
            item.reps && Number.isInteger(item.reps) && item.reps >= 1 && item.reps <= 8
              ? item.reps
              : 1;
          const matched = byLabel.get(normalizeLabel(item.label));
          if (!matched) {
            for (let i = 0; i < structReps; i++) {
              expanded.push({
                label: item.label,
                note: item.note || (structReps > 1 ? `${i + 1}/${structReps}` : ''),
                blocks: [],
                missingContent: true,
              });
            }
            continue;
          }

          const titleRep = this.extractRepetition(matched.label || '');
          const secReps = titleRep.reps ?? 1;
          const totalReps = structReps * secReps <= 8 ? structReps * secReps : structReps;
          const expandedBlocks = this.expandLineRepetitions(matched.blocks);
          const cleanTitle = this.extractRepetition(item.label).text;

          for (let i = 0; i < totalReps; i++) {
            const repNote = totalReps > 1 ? `${i + 1}/${totalReps}` : '';
            const baseNote = item.note || matched.note || '';
            expanded.push({
              ...matched,
              label: cleanTitle,
              note: [baseNote, repNote].filter(Boolean).join(' · '),
              blocks: expandedBlocks,
              missingContent: false,
            });
          }
        }
        workingSections = expanded;
      }
    }

    if (contentMode === 'all') {
      return { sections: workingSections, missingStructure };
    }

    const filtered = workingSections
      .map((section) => {
        if (section.missingContent) return section;
        const blocks: any[] = [];
        for (const block of section.blocks) {
          if (block.type === 'pair') {
            blocks.push(
              contentMode === 'lyrics'
                ? { type: 'lyrics', text: block.lyrics }
                : { type: 'pair', chords: this.normalizeChordLine(block.chords), lyrics: null },
            );
          } else if (block.type === 'chords-only' && contentMode === 'chords') {
            blocks.push({
              type: 'chords-only',
              chords: this.normalizeChordLine(block.chords),
            });
          } else if (block.type === 'lyrics' && contentMode === 'lyrics') {
            blocks.push(block);
          } else if (block.type === 'spacer' && blocks.length > 0) {
            blocks.push(block);
          }
        }
        return { ...section, blocks };
      })
      .filter((section) => section.missingContent || section.blocks.some((b: any) => b.type !== 'spacer'));

    return { sections: filtered, missingStructure };
  }
}
