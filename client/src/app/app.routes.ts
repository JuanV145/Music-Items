import { Routes } from '@angular/router';
import { authGuard, bandleaderGuard } from './core/auth/auth.guard';
import { LoginComponent } from './features/auth/pages/login/login.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: '', loadComponent: () => import('./features/home/pages/home/home.component').then(m => m.HomeComponent), canActivate: [authGuard] },
  { path: 'visualizador', loadComponent: () => import('./features/songs/pages/visualizador/visualizador.component').then(m => m.VisualizadorComponent), canActivate: [authGuard] },
  { path: 'visualizador/:id', loadComponent: () => import('./features/songs/pages/visualizador/visualizador.component').then(m => m.VisualizadorComponent), canActivate: [authGuard] },
  { path: 'modificar', loadComponent: () => import('./features/songs/pages/modificar/modificar.component').then(m => m.ModificarComponent), canActivate: [authGuard, bandleaderGuard] },
  { path: 'metronomo', loadComponent: () => import('./features/metronome/pages/metronome/metronome.component').then(m => m.MetronomeComponent), canActivate: [authGuard] },
  { path: 'daw', loadComponent: () => import('./features/daw/daw.component').then(m => m.DawComponent), canActivate: [authGuard] },
  { path: 'agenda', loadComponent: () => import('./features/agenda/pages/agenda/agenda.component').then(m => m.AgendaComponent), canActivate: [authGuard] },
  { path: 'bandas', loadComponent: () => import('./features/bands/pages/bands/bands.component').then(m => m.BandsComponent), canActivate: [authGuard, bandleaderGuard] },
  { path: '**', redirectTo: 'login', pathMatch: 'full' }
];