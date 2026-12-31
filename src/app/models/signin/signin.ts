import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { AuthService } from '../../services/auth.service/auth.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-signin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './signin.html',
  styleUrl: './signin.css',
})
export class Signin {
  @Input() isOpen: boolean = false;
  @Output() closeModal = new EventEmitter<void>();
  @Output() loginSuccess = new EventEmitter<any>();

  signinForm = {
    email: '',
    password: '',
    rememberMe: false
  };
  isLoading: boolean = false;
  showPassword: boolean = false;

  constructor(
    private router: Router,
    private api: BackendapiService,
    private authService: AuthService
  ) { }

  close() {
    this.signinForm = {
      email: '',
      password: '',
      rememberMe: false
    };
    this.closeModal.emit();
  }

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close();
    }
  }

  onSignIn(event: Event) {
    event.preventDefault();
    
    if (!this.signinForm.email || !this.signinForm.password) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation Error',
        text: 'Please fill in all fields',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    this.isLoading = true;
    this.api.postLogin(this.signinForm.email, this.signinForm.password).subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res?.success) {
          const userData = res.data;
          
          if (userData) {
            // Store in both 'user' and 'currentUser' for compatibility
            localStorage.setItem('user', JSON.stringify(userData));
            localStorage.setItem('currentUser', JSON.stringify(userData));
            
            // Use AuthService to set user
            const token = userData.token || res.token || '';
            this.authService.setUser(userData, token);
            
            // Dispatch event for other components
            window.dispatchEvent(new Event('userLoggedIn'));
            this.loginSuccess.emit(userData);
          }

          // Guests are now regular customers (same userId), so no transfer step is needed.
          // If any guest flags exist from older sessions, clear them after successful login.
          localStorage.removeItem('isGuest');
          localStorage.removeItem('guest_id');
          localStorage.removeItem('guestIdForTransfer');
          localStorage.removeItem('guestUser');
          localStorage.removeItem('guestUserForSignup');
          localStorage.removeItem('guestAddress');
          localStorage.removeItem('orderSuccess');

          // Normal login flow
          Swal.fire({
            icon: 'success',
            title: 'Success!',
            text: 'Login successful!',
            confirmButtonColor: '#f97316',
            timer: 1500,
            showConfirmButton: false
          }).then(() => {
            this.close();
            // Check if there's a redirect path stored
            const redirectPath = localStorage.getItem('redirectAfterLogin');
            if (redirectPath) {
              localStorage.removeItem('redirectAfterLogin');
              this.router.navigate([redirectPath]);
            } else {
              window.location.reload();
            }
          });
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Login Failed',
            text: res?.message || 'Invalid credentials. Please try again.',
            confirmButtonColor: '#f97316'
          });
        }
        },
        error: (err: any) => {
          this.isLoading = false;
          Swal.fire({
            icon: 'error',
            title: 'Error',
            text: err?.error?.message || 'An error occurred. Please try again.',
            confirmButtonColor: '#f97316'
          });
        }
    });
  }

  onSignUp() {
    this.close();
    // Emit event to switch to signup
    window.dispatchEvent(new CustomEvent('openSignup'));
  }

  onForgotPassword() {
    this.close();
    this.router.navigate(['/forgot-password']);
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }
}
