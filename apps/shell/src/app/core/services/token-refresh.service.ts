import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Observable, catchError, finalize, map, of, shareReplay, throwError } from 'rxjs';
import { AuthActions } from '../../store/auth/auth.actions';
import { AuthApiService } from './auth-api.service';
import { TokenStorageService } from './token-storage.service';

/**
 * Renews the access token. The API accepts each refresh token only once, so requests that fail
 * at the same time must share one refresh: a second one would be rejected.
 */
@Injectable({ providedIn: 'root' })
export class TokenRefreshService {
  private readonly authApi = inject(AuthApiService);
  private readonly storage = inject(TokenStorageService);
  private readonly store = inject(Store);
  private inFlight: Observable<string> | null = null;

  /** Emits a token to use instead of `rejectedToken`, or fails if the session cannot continue. */
  refresh(rejectedToken: string | null): Observable<string> {
    if (this.inFlight) {
      return this.inFlight;
    }

    const renewed = this.renewedElsewhere(rejectedToken);
    if (renewed) {
      return of(renewed);
    }

    const refreshToken = this.storage.refreshToken;
    if (!refreshToken) {
      return this.expire();
    }

    this.inFlight = this.authApi.refresh(refreshToken).pipe(
      map((tokens) => {
        // The user logged out while the request was pending: do not bring the session back.
        if (this.storage.refreshToken !== refreshToken) {
          throw new Error('The session changed during the refresh');
        }
        this.storage.save(tokens);
        return tokens.accessToken;
      }),
      catchError((error: unknown) => {
        const fromAnotherTab = this.renewedElsewhere(rejectedToken);
        if (fromAnotherTab) {
          return of(fromAnotherTab);
        }
        // Only a rejected token ends the session. A network failure can be temporary.
        return isUnauthorized(error) ? this.expire() : throwError(() => error);
      }),
      finalize(() => (this.inFlight = null)),
      shareReplay(1),
    );
    return this.inFlight;
  }

  /** The stored token, if an earlier request or another tab has already replaced the rejected one. */
  private renewedElsewhere(rejectedToken: string | null): string | null {
    const stored = this.storage.accessToken;
    return stored !== rejectedToken ? stored : null;
  }

  private expire(): Observable<never> {
    this.store.dispatch(AuthActions.sessionExpired());
    return throwError(() => new Error('Session expired'));
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 401;
}
