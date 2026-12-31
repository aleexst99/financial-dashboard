import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';
import { LoginResponse } from '../models/auth-api.model';

export interface MeResponse {
  id: string;
  email: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/auth`;

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/login`, { email, password });
  }

  me(token: string): Observable<MeResponse> {
    return this.http.get<MeResponse>(`${this.baseUrl}/me`, bearer(token));
  }

  refresh(refreshToken: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/refresh`, {}, bearer(refreshToken));
  }

  logout(token: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/logout`, {}, bearer(token));
  }
}

function bearer(token: string) {
  return { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) };
}
