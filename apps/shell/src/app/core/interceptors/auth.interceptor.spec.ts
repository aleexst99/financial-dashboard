import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { Store, provideStore } from '@ngrx/store';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';
import { AuthActions } from '../../store/auth/auth.actions';
import { AuthEffects } from '../../store/auth/auth.effects';
import { authReducer } from '../../store/auth/auth.reducer';
import { selectAuthState } from '../../store/auth/auth.selectors';
import { authInterceptor } from './auth.interceptor';

const LIST = `${API_BASE_URL}/transactions`;
const ME = `${API_BASE_URL}/auth/me`;
const REFRESH = `${API_BASE_URL}/auth/refresh`;
const LOGOUT = `${API_BASE_URL}/auth/logout`;
const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };
const user = { id: '1', email: 'demo@example.com', name: 'Demo' };

describe('session renewal', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let store: Store;
  const navigateByUrl = jest.fn();

  const session = () => store.selectSignal(selectAuthState)();
  const saveTokens = (access: string, refresh: string) => {
    localStorage.setItem('access_token', access);
    localStorage.setItem('refresh_token', refresh);
  };
  const expectToken = (url: string, token: string) => {
    const { request } = httpMock.expectOne(url);
    expect(request.headers.get('Authorization')).toBe(`Bearer ${token}`);
  };

  beforeEach(() => {
    localStorage.clear();
    navigateByUrl.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideStore({ auth: authReducer }),
        provideEffects([AuthEffects]),
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    store = TestBed.inject(Store);
  });

  afterEach(() => httpMock.verify());

  describe('with an open session', () => {
    beforeEach(() => {
      saveTokens('old', 'refresh-1');
      store.dispatch(AuthActions.loginSuccess({ user }));
    });

    it('renews the token and repeats the request', () => {
      const next = jest.fn();
      http.get(LIST).subscribe(next);

      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      const refresh = httpMock.expectOne(REFRESH);
      expect(refresh.request.headers.get('Authorization')).toBe('Bearer refresh-1');
      refresh.flush({ accessToken: 'new', refreshToken: 'refresh-2' });

      const repeated = httpMock.expectOne(LIST);
      expect(repeated.request.headers.get('Authorization')).toBe('Bearer new');
      repeated.flush('ok');

      expect(next).toHaveBeenCalledWith('ok');
      expect(localStorage.getItem('access_token')).toBe('new');
      expect(localStorage.getItem('refresh_token')).toBe('refresh-2');
    });

    it('shares one refresh between requests that fail together', () => {
      http.get(LIST).subscribe();
      http.get(`${LIST}/1`).subscribe();
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      httpMock.expectOne(`${LIST}/1`).flush(null, UNAUTHORIZED);

      httpMock.expectOne(REFRESH).flush({ accessToken: 'new', refreshToken: 'refresh-2' });

      expectToken(LIST, 'new');
      expectToken(`${LIST}/1`, 'new');
    });

    it('uses the token that another tab renewed while the request was pending', () => {
      http.get(LIST).subscribe();
      const pending = httpMock.expectOne(LIST);
      saveTokens('from-other-tab', 'refresh-2');
      pending.flush(null, UNAUTHORIZED);

      httpMock.expectNone(REFRESH);
      expectToken(LIST, 'from-other-tab');
    });

    it('renews again if the token from another tab has expired too', () => {
      saveTokens('from-other-tab', 'refresh-2');
      http.get(LIST).subscribe();
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).flush({ accessToken: 'new', refreshToken: 'refresh-3' });

      expectToken(LIST, 'new');
    });

    it('goes to the login if another tab has logged out', () => {
      localStorage.clear();
      http.get(LIST).subscribe({ error: jest.fn() });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);

      expect(session().isAuthenticated).toBe(false);
      expect(navigateByUrl).toHaveBeenCalledWith('/login');
    });

    it('recovers when another tab uses the refresh token first', () => {
      http.get(LIST).subscribe();
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      saveTokens('from-other-tab', 'refresh-2');
      httpMock.expectOne(REFRESH).flush(null, UNAUTHORIZED);

      expectToken(LIST, 'from-other-tab');
      expect(session().isAuthenticated).toBe(true);
    });

    it('repeats the request only once and keeps the session if the new token is also rejected', () => {
      // For example, the API answers 401 when the current password is wrong.
      const error = jest.fn();
      http.put(LIST, {}).subscribe({ error });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).flush({ accessToken: 'new', refreshToken: 'refresh-2' });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);

      httpMock.expectNone(REFRESH);
      expect(error).toHaveBeenCalledTimes(1);
      expect(session().isAuthenticated).toBe(true);
    });

    it('closes the session when the refresh token is rejected', () => {
      const error = jest.fn();
      http.get(LIST).subscribe({ error });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).flush(null, UNAUTHORIZED);

      expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 401, url: LIST }));
      expect(session().isAuthenticated).toBe(false);
      expect(session().error).toContain('caducado');
      expect(localStorage.getItem('refresh_token')).toBeNull();
      expect(navigateByUrl).toHaveBeenCalledWith('/login');
    });

    it('keeps the session when the refresh fails because of the network', () => {
      http.get(LIST).subscribe({ error: jest.fn() });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).error(new ProgressEvent('error'));

      expect(session().isAuthenticated).toBe(true);
      expect(localStorage.getItem('refresh_token')).toBe('refresh-1');
    });

    it('does not refresh on other errors', () => {
      http.get(LIST).subscribe({ error: jest.fn() });
      httpMock.expectOne(LIST).flush(null, { status: 500, statusText: 'Server Error' });
      httpMock.expectNone(REFRESH);
    });

    it('does not send the token to other servers', () => {
      http.get('https://example.com/data').subscribe();
      const { request } = httpMock.expectOne('https://example.com/data');
      expect(request.headers.has('Authorization')).toBe(false);
    });

    it('closes the session in the API on logout', () => {
      store.dispatch(AuthActions.logout());

      expectToken(LOGOUT, 'old');
      expect(localStorage.getItem('access_token')).toBeNull();
    });

    it('does not bring the session back if the user logs out during a refresh', () => {
      http.get(LIST).subscribe({ error: jest.fn() });
      httpMock.expectOne(LIST).flush(null, UNAUTHORIZED);
      store.dispatch(AuthActions.logout());
      httpMock.expectOne(LOGOUT).flush(null);
      httpMock.expectOne(REFRESH).flush({ accessToken: 'new', refreshToken: 'refresh-2' });

      expect(localStorage.getItem('access_token')).toBeNull();
      expect(session().error).toBeNull();
    });
  });

  describe('when the app starts', () => {
    it('renews an expired token instead of asking for the password', () => {
      saveTokens('old', 'refresh-1');
      store.dispatch(AuthActions.restoreSession());

      httpMock.expectOne(ME).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).flush({ accessToken: 'new', refreshToken: 'refresh-2' });
      httpMock.expectOne(ME).flush(user);

      expect(session()).toMatchObject({ isAuthenticated: true, user });
    });

    it('goes to the login when the refresh token has expired too', () => {
      saveTokens('old', 'refresh-1');
      store.dispatch(AuthActions.restoreSession());

      httpMock.expectOne(ME).flush(null, UNAUTHORIZED);
      httpMock.expectOne(REFRESH).flush(null, UNAUTHORIZED);

      expect(session()).toMatchObject({ isAuthenticated: false, sessionChecked: true });
      expect(localStorage.getItem('access_token')).toBeNull();
    });
  });
});
