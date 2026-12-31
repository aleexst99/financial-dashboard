import { Component, inject } from '@angular/core';
import { RouterModule, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Store } from '@ngrx/store';
import { ServerStatusService } from './core/services/server-status.service';
import { AuthActions } from './store/auth/auth.actions';
import { selectIsAuthenticated } from './store/auth/auth.selectors';
import { EventBusService } from '@financial-dashboard/shared-core';

@Component({
  imports: [RouterModule, MatButtonModule, MatIconModule, MatProgressBarModule, MatToolbarModule],
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly eventBus = inject(EventBusService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly links = [
    { path: '/dashboard', label: 'Resumen', icon: 'dashboard' },
    { path: '/transactions', label: 'Transacciones', icon: 'receipt_long' },
    { path: '/profile', label: 'Perfil', icon: 'person' },
  ];
  protected readonly waking = inject(ServerStatusService).waking;
  protected readonly isAuthenticated = this.store.selectSignal(selectIsAuthenticated);

  constructor() {
    this.eventBus.on('transaction-created').subscribe(() => {
      this.snackBar.open('Transacción creada correctamente', undefined, { duration: 3000 });
    });
  }

  logout(): void {
    this.store.dispatch(AuthActions.logout());
    this.router.navigateByUrl('/login');
  }
}