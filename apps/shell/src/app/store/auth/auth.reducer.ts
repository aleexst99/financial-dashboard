import { createReducer, on } from '@ngrx/store';
import { AuthActions } from './auth.actions';
import { initialAuthState } from './auth.model';

export const authReducer = createReducer(
  initialAuthState,

  on(AuthActions.login, (state) => ({
    ...state,
    loading: true,
    error: null,
  })),

  on(AuthActions.loginSuccess, (state, { user }) => ({
    ...state,
    user,
    isAuthenticated: true,
    loading: false,
    error: null,
    sessionChecked: true,
  })),

  on(AuthActions.loginFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),

  on(AuthActions.sessionCheckFailed, (state) => ({
    ...state,
    sessionChecked: true,
  })),

  on(AuthActions.sessionExpired, (state) =>
    // A late response can arrive after the user has logged out: that is not an expired session.
    state.sessionChecked && !state.isAuthenticated
      ? state
      : {
          ...initialAuthState,
          sessionChecked: true,
          error: 'Tu sesión ha caducado. Vuelve a entrar.',
        },
  ),

  on(AuthActions.logout, () => ({
    ...initialAuthState,
    sessionChecked: true,
  })),
);