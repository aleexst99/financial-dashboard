import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';
import { defer, finalize, retry, throwError, timer } from 'rxjs';
import { ServerStatusService } from '../services/server-status.service';

export const SLOW_REQUEST_MS = 2500;
export const RETRY_DELAY_MS = 5000;
export const MAX_RETRIES = 10;

/**
 * The API runs on a free plan that sleeps when nobody uses it. The first requests can be slow
 * or fail, so this interceptor tells the user what is happening and tries again.
 */
export const wakeUpInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE_URL)) {
    return next(req);
  }

  const injector = inject(Injector);

  return defer(() => {
    // Resolved here because the service needs HttpClient, which is still being created.
    const status = injector.get(ServerStatusService);
    let isWaiting = false;
    const slow = timer(SLOW_REQUEST_MS).subscribe(() => {
      isWaiting = true;
      status.startWaiting();
    });

    return next(req).pipe(
      retry({
        count: MAX_RETRIES,
        delay: (error) =>
          canRepeat(req) && isUnavailable(error) ? timer(RETRY_DELAY_MS) : throwError(() => error),
      }),
      finalize(() => {
        slow.unsubscribe();
        if (isWaiting) {
          status.stopWaiting();
        }
      }),
    );
  });
};

/** Repeating other requests could, for example, create a transaction twice. */
function canRepeat(req: HttpRequest<unknown>): boolean {
  return req.method === 'GET' || req.url === `${API_BASE_URL}/auth/login`;
}

function isUnavailable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status);
}
