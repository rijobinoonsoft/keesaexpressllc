import { Component, EventEmitter, Input, Output, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BackendapiService, RegistrationPayload } from '../../services/backendapi.service/backendapi.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-auth-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './auth-modal.html',
  styleUrl: './auth-modal.css',
})
export class AuthModal implements OnInit, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() initialMode: 'signin' | 'signup' = 'signin';
  @Output() closeModal = new EventEmitter<void>();
  @Output() loginSuccess = new EventEmitter<any>();

  currentMode: 'signin' | 'signup' = 'signin';
  isLoading: boolean = false;

  // Sign In Form
  signinForm = {
    email: '',
    password: '',
    rememberMe: false
  };

  // Sign Up Form
  signupForm = {
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    address: '',
    agreeToTerms: false
  };

  errorMessage: string = '';
  successMessage: string = '';

  constructor(private api: BackendapiService) {}

  ngOnInit() {
    this.currentMode = this.initialMode;
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['isOpen'] && this.isOpen) {
      this.currentMode = this.initialMode;
      this.resetForms();
    }
    if (changes['initialMode']) {
      this.currentMode = this.initialMode;
    }
  }

  resetForms() {
    this.signinForm = {
      email: '',
      password: '',
      rememberMe: false
    };
    this.signupForm = {
      firstName: '',
      lastName: '',
      email: '',
      username: '',
      password: '',
      confirmPassword: '',
      address: '',
      agreeToTerms: false
    };
    this.errorMessage = '';
    this.successMessage = '';
  }

  switchMode() {
    this.currentMode = this.currentMode === 'signin' ? 'signup' : 'signin';
    this.resetForms();
  }

  close() {
    this.resetForms();
    this.closeModal.emit();
  }

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close();
    }
  }

  onSignIn(event: Event) {
    event.preventDefault();
    this.errorMessage = '';
    this.successMessage = '';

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
          // Store user data
          if (res.data) {
            localStorage.setItem('user', JSON.stringify(res.data));
            this.loginSuccess.emit(res.data);
          }
          
          Swal.fire({
            icon: 'success',
            title: 'Success!',
            text: 'Login successful!',
            confirmButtonColor: '#f97316',
            timer: 1500,
            showConfirmButton: false
          }).then(() => {
            this.close();
            window.location.reload();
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
      error: (err) => {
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

  onSignUp(event: Event) {
    event.preventDefault();
    this.errorMessage = '';
    this.successMessage = '';

    // Validation
    if (!this.signupForm.firstName || !this.signupForm.lastName || !this.signupForm.email || 
        !this.signupForm.username || !this.signupForm.password || !this.signupForm.address) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    if (this.signupForm.password !== this.signupForm.confirmPassword) {
      Swal.fire({
        icon: 'error',
        title: 'Password Mismatch',
        text: 'Passwords do not match',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    if (this.signupForm.password.length < 6) {
      Swal.fire({
        icon: 'warning',
        title: 'Weak Password',
        text: 'Password must be at least 6 characters long',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    if (!this.signupForm.agreeToTerms) {
      Swal.fire({
        icon: 'warning',
        title: 'Terms Required',
        text: 'Please agree to the Terms & Privacy Policy',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    this.isLoading = true;

    const payload: RegistrationPayload = {
      firstName: this.signupForm.firstName,
      lastName: this.signupForm.lastName,
      fullName: `${this.signupForm.firstName} ${this.signupForm.lastName}`,
      email: this.signupForm.email,
      username: this.signupForm.username,
      password: this.signupForm.password,
      address: this.signupForm.address
    };

    this.api.postRegistration(payload).subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res?.success) {
          Swal.fire({
            icon: 'success',
            title: 'Success!',
            text: 'Account created successfully! Please sign in.',
            confirmButtonColor: '#f97316'
          }).then(() => {
            this.switchMode(); // Switch to sign in
          });
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Registration Failed',
            text: res?.message || 'Registration failed. Please try again.',
            confirmButtonColor: '#f97316'
          });
        }
      },
      error: (err) => {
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
}
