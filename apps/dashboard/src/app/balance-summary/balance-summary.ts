import { Component, computed, signal, inject, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Transaction, TransactionsApiService } from '@financial-dashboard/shared-transactions';

// The API returns 10 transactions by default, which is not enough to compute the totals.
const SUMMARY_LIMIT = 1000;

@Component({
  selector: 'app-balance-summary',
  standalone: true,
  imports: [DecimalPipe, MatCardModule, MatProgressBarModule],
  templateUrl: './balance-summary.html',
  styleUrl: './balance-summary.scss',
})
export class BalanceSummary implements OnInit {
  private readonly transactionsApi = inject(TransactionsApiService);
  private readonly transactions = signal<Transaction[]>([]);

  protected readonly currency = signal('EUR');
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  protected readonly income = computed(() => this.sum('income'));
  protected readonly expenses = computed(() => this.sum('expense'));
  protected readonly balance = computed(() => this.income() - this.expenses());

  protected readonly expensesByCategory = computed(() => {
    const totals = new Map<string, number>();
    for (const t of this.transactions()) {
      if (t.type === 'expense') {
        totals.set(t.category, (totals.get(t.category) ?? 0) + parseFloat(t.amount));
      }
    }

    const sorted = [...totals].sort(([, a], [, b]) => b - a);
    const max = sorted[0]?.[1] ?? 0;
    return sorted.map(([category, amount]) => ({
      category,
      amount,
      percent: (amount / max) * 100,
    }));
  });

  ngOnInit(): void {
    this.transactionsApi.getAll({ limit: SUMMARY_LIMIT }).subscribe({
      next: (response) => {
        this.transactions.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  private sum(type: Transaction['type']): number {
    return this.transactions()
      .filter((t) => t.type === type)
      .reduce((total, t) => total + parseFloat(t.amount), 0);
  }
}
