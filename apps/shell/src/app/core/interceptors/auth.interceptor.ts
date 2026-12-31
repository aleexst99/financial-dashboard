import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';
import { catchError, switchMap, throwError } from 'rxjs';
import { TokenRefreshService, isUnauthorized } from '../services/token-refresh.service';
import { TokenStorageService } from '../services/token-storage.service';

/**
 * Adds the access token to API requests. If the API rejects it, renews it and repeats the request
 * once. The /auth requests are left alone: they bring their own credentials.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE_URL) || req.url.startsWith(`${API_BASE_URL}/auth/`)) {
    return next(req);
  }

  const injector = inject(Injector);
  const token = inject(TokenStorageService).accessToken;

  return next(token ? withToken(req, token) : req).pipe(
    catchError((error: unknown) => {
      if (!isUnauthorized(error)) {
        return throwError(() => error);
      }
      return injector
        .get(TokenRefreshService)
        .refresh(token)
        .pipe(
          // Callers expect the API error, not the reason why the refresh failed.
          catchError(() => throwError(() => error)),
          switchMap((newToken) => next(withToken(req, newToken))),
        );
    }),
  );
};

function withToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}
