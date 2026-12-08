import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth.service';
import { BandService } from '../../features/bands/services/band.service';
import { AppIconComponent, StudioIconName } from '../../shared/components/icon/icon.component';
import { CommandPaletteService } from '../command-palette/command-palette.service';

interface RailItem {
  label: string;
  short: string;
  path: string;
  icon: StudioIconName;
  bandleaderOnly?: boolean;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterModule, AppIconComponent],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss',
})
export class MenuComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly bandService = inject(BandService);
  private readonly palette = inject(CommandPaletteService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pendingSubstitutions = this.bandService.pendingSubstitutions;
  readonly substitutionModalOpen = signal(false);
  readonly respondingAssignmentId = signal<number | null>(null);

  readonly items: RailItem[] = [
    { label: 'Inicio', short: 'Inicio', path: '/', icon: 'home' },
    { label: 'Visualizador de canciones', short: 'Canciones', path: '/visualizador', icon: 'music' },
    { label: 'Modificar canciones', short: 'Editor', path: '/modificar', icon: 'edit', bandleaderOnly: true },
    { label: 'Metrónomo', short: 'Tempo', path: '/metronomo', icon: 'gauge' },
    { label: 'Estudio · DAW', short: 'Estudio', path: '/daw', icon: 'sliders' },
    { label: 'Agenda', short: 'Agenda', path: '/agenda', icon: 'calendar' },
    { label: 'Gestión de Bandas', short: 'Bandas', path: '/bandas', icon: 'users', bandleaderOnly: true },
  ];

  readonly visibleItems = computed(() =>
    this.auth.isBandleader() ? this.items : this.items.filter((item) => !item.bandleaderOnly),
  );

  readonly activeIndex = signal(0);

  constructor() {
    this.syncActive(this.router.url);
    if (this.auth.isAuthenticated()) {
      void this.bandService.refreshPendingSubstitutions();
    }

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.syncActive(event.urlAfterRedirects);
        if (this.auth.isAuthenticated()) {
          void this.bandService.refreshPendingSubstitutions();
        }
      });
  }

  openSubstitutions(): void {
    this.substitutionModalOpen.set(true);
  }

  closeSubstitutions(): void {
    if (this.respondingAssignmentId() !== null) return;
    this.substitutionModalOpen.set(false);
  }

  async respondSubstitution(assignmentId: number, accept: boolean): Promise<void> {
    if (this.respondingAssignmentId() !== null) return;
    this.respondingAssignmentId.set(assignmentId);
    try {
      await this.bandService.respondToSubstitution(assignmentId, accept);
      if (!this.pendingSubstitutions().length) {
        this.substitutionModalOpen.set(false);
      }
    } finally {
      this.respondingAssignmentId.set(null);
    }
  }

  openPalette(): void {
    this.palette.open();
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private syncActive(url: string): void {
    const clean = url.split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '');
    const index = this.visibleItems().findIndex((item) => item.path.replace(/^\/+/, '') === clean);
    this.activeIndex.set(index < 0 ? 0 : index);
  }
}
