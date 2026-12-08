import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { DawProjectService } from '../../../daw/services/daw-project.service';
import { ProjectResponse } from '../../../daw/models/daw.models';
import { Song } from '../../../songs/models/song.model';
import { SongService } from '../../../songs/services/song.service';
import { AppIconComponent, StudioIconName } from '../../../../shared/components/icon/icon.component';

interface QuickTool {
  label: string;
  desc: string;
  path: string;
  icon: StudioIconName;
  bandleaderOnly?: boolean;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements OnInit {
  private readonly songService = inject(SongService);
  private readonly dawProjectService = inject(DawProjectService);
  protected readonly auth = inject(AuthService);

  readonly songs = signal<Song[]>([]);
  readonly projects = signal<ProjectResponse[]>([]);
  readonly loadingSongs = signal(true);
  readonly loadingProjects = signal(true);
  readonly searchQuery = signal('');
  readonly visibleCount = signal(5);

  readonly filteredSongs = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.songs();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.artist ?? '').toLowerCase().includes(q) ||
        (s.key_root ?? '').toLowerCase().includes(q),
    );
  });

  readonly tools: QuickTool[] = [
    { label: 'Visualizador', desc: 'Atril de lectura y transporte de tono', path: '/visualizador', icon: 'music' },
    { label: 'Editor', desc: 'Cifrado, estructura y exportación PDF', path: '/modificar', icon: 'edit', bandleaderOnly: true },
    { label: 'Metrónomo', desc: 'Tempo, subdivisiones y acentos', path: '/metronomo', icon: 'gauge' },
    { label: 'Estudio DAW', desc: 'Multipista, mezclador y pitch', path: '/daw', icon: 'sliders' },
    { label: 'Bandas', desc: 'Plantilla, fechas y convocatorias', path: '/bandas', icon: 'users', bandleaderOnly: true },
  ];

  readonly visibleTools = computed(() =>
    this.auth.isBandleader() ? this.tools : this.tools.filter((t) => !t.bandleaderOnly),
  );

  ngOnInit(): void {
    void this.loadWorkspaceData();
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQuery.set(value);
    this.visibleCount.set(5);
  }

  verMas(): void {
    this.visibleCount.update((c) => c + 5);
  }

  getVisualizadorLink(song: Song): (string | number)[] {
    return song.id != null ? ['/visualizador', song.id] : ['/visualizador'];
  }

  private async loadWorkspaceData(): Promise<void> {
    try {
      const songs = await this.songService.getSongs();
      this.songs.set(songs);
    } catch {
      this.songs.set([]);
    } finally {
      this.loadingSongs.set(false);
    }

    try {
      const projects = await this.dawProjectService.listProjects();
      this.projects.set(projects.slice(0, 6));
    } catch {
      this.projects.set([]);
    } finally {
      this.loadingProjects.set(false);
    }
  }
}
