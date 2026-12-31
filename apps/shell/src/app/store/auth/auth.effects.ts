import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { EMPTY, map, catchError, switchMap, of, tap, throwError } from 'rxjs';
import { AuthActions } from './auth.actions';
import { AuthApiService } from '../../core/services/auth-api.service';
import { TokenRefreshService, isUnauthorized } from '../../core/services/token-refresh.service';
import { TokenStorageService } from '../../core/services/token-storage.service';

@Injectable()
export class AuthEffects {
  private readonly actions$ = inject(Actions);
  private readonly authApi = inject(AuthApiService);
  private readonly storage = inject(TokenStorageService);
  private readonly tokenRefresh = inject(TokenRefreshService);
  private readonly router = inject(Router);

  login$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.login),
      switchMap(({ email, password }) =>
        this.authApi.login(email, password).pipe(
          switchMap((tokens) =>
            this.authApi.me(tokens.accessToken).pipe(
              tap(() => this.storage.save(tokens)),
              map((user) => AuthActions.loginSuccess({ user })),
            ),
          ),
          catchError((error) =>
            of(AuthActions.loginFailure({ error: error.error?.message ?? 'Login failed' })),
          ),
        ),
      ),
    ),
  );

  restoreSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.restoreSession),
      switchMap(() => {
        const token = this.storage.accessToken;
        if (!token) {
          return of(AuthActions.sessionCheckFailed());
        }
        return this.loadSession(token).pipe(
          catchError((error: unknown) =>
            isUnauthorized(error)
              ? this.tokenRefresh
                  .refresh(token)
                  .pipe(switchMap((newToken) => this.loadSession(newToken)))
              : throwError(() => error),
          ),
          catchError(() => of(AuthActions.sessionCheckFailed())),
        );
      }),
    ),
  );

  sessionExpired$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.sessionExpired),
        tap(() => {
          this.storage.clear();
          this.router.navigateByUrl('/login');
        }),
      ),
    { dispatch: false },
  );

  logout$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.logout),
        switchMap(() => {
          // Read before clearing: the API needs the token to know which session to close.
          const token = this.storage.accessToken;
          this.storage.clear();
          return token ? this.authApi.logout(token).pipe(catchError(() => EMPTY)) : EMPTY;
        }),
      ),
    { dispatch: false },
  );

  private loadSession(token: string) {
    return this.authApi.me(token).pipe(map((user) => AuthActions.loginSuccess({ user })));
  }
}
