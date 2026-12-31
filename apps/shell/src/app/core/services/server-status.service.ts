import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';

@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly http = inject(HttpClient);
  private readonly waiting = signal(0);

  /** True while at least one request has been waiting for the API for too long. */
  readonly waking = computed(() => this.waiting() > 0);

  /** Wakes the API up before the user needs it. The result does not matter. */
  wakeUp(): void {
    this.http.get(API_BASE_URL).subscribe({ error: () => undefined });
  }

  startWaiting(): void {
    this.waiting.update((count) => count + 1);
  }

  stopWaiting(): void {
    this.waiting.update((count) => count - 1);
  }
}
