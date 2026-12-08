import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

export type UserRole = 'bandleader' | 'user';

interface TokenResponse {
  access_token: string;
  token_type: string;
  role?: UserRole;
}

const TOKEN_KEY = 'access_token';
const ROLE_KEY = 'user_role';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly token = signal(this.readStoredToken());
  private readonly roleSignal = signal<UserRole>(this.readStoredRole());
  readonly isAuthenticated = computed(() => this.token() !== null);
  readonly role = computed(() => this.roleSignal());
  readonly isBandleader = computed(() => this.roleSignal() === 'bandleader');

  constructor(private readonly http: HttpClient) {}

  get accessToken(): string | null {
    return this.token();
  }

  updateStoredToken(accessToken: string): void {
    this.storeToken(accessToken, this.roleSignal());
  }

  login(username: string, password: string): Observable<void> {
    const body = new HttpParams()
      .set('username', username)
      .set('password', password);

    return this.http.post<TokenResponse>('/api/auth/token', body).pipe(
      tap(response => {
        this.storeToken(response.access_token, response.role ?? 'bandleader');
      }),
      map(() => undefined),
    );
  }

  logout(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(ROLE_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
    this.token.set(null);
    this.roleSignal.set('bandleader');
  }

  private readStoredToken(): string | null {
    try {
      const stored = localStorage.getItem(TOKEN_KEY);
      if (stored) return stored;
      // Migra tokens guardados por versiones anteriores (sessionStorage).
      const legacy = sessionStorage.getItem(TOKEN_KEY);
      if (legacy) {
        localStorage.setItem(TOKEN_KEY, legacy);
        sessionStorage.removeItem(TOKEN_KEY);
        return legacy;
      }
      return null;
    } catch {
      return null;
    }
  }

  private readStoredRole(): UserRole {
    try {
      const stored = localStorage.getItem(ROLE_KEY);
      return stored === 'user' ? 'user' : 'bandleader';
    } catch {
      return 'bandleader';
    }
  }

  private storeToken(token: string, role: UserRole = 'bandleader'): void {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(ROLE_KEY, role);
    } catch {
      // Keep the token in memory for this application session.
    }
    this.token.set(token);
    this.roleSignal.set(role);
  }
}
