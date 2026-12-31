import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BackendapiService);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  protected readonly token = computed(() => this.params().get('token') ?? '');
  protected readonly resetEmail = computed(() => this.params().get('email') ?? '');
  protected readonly pending = signal(false);
  protected readonly complete = signal(false);
  protected readonly message = signal('');
  protected readonly failed = signal(false);
  protected email = '';
  protected password = '';
  protected confirmation = '';

  protected submit(): void {
    if (this.pending()) {
      return;
    }
    if (this.token() && this.password !== this.confirmation) {
      this.failed.set(true);
      this.message.set('The passwords must match.');
      return;
    }
    const request = this.token()
      ? this.api.resetPassword(this.token(), this.resetEmail(), this.password)
      : this.api.postResetPassword(this.email.trim());

    this.pending.set(true);
    this.message.set('');
    request.pipe(finalize(() => this.pending.set(false))).subscribe({
      next: result => {
        this.failed.set(!result.success);
        this.complete.set(result.success);
        this.message.set(result.message);
        if (result.success) {
          this.password = '';
          this.confirmation = '';
        }
      },
      error: () => {
        this.failed.set(true);
        this.message.set('The request failed. Please try again.');
      },
    });
  }
}
