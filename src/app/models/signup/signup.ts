import { Component, EventEmitter, Input, Output, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BackendapiService, RegistrationPayload } from '../../services/backendapi.service/backendapi.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './signup.html',
  styleUrl: './signup.css',
})
export class Signup implements OnInit, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() guestUserData: any = null;
  @Input() isGuestUpgrade: boolean = false;
  @Output() closeModal = new EventEmitter<void>();
  @Output() registrationSuccess = new EventEmitter<void>();

  signupForm = {
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    address: '',
    companyName: '',
    phone: '',
    agreeToTerms: false
  };
  isLoading: boolean = false;
  showPassword: boolean = false;
  showConfirmPassword: boolean = false;

  constructor(
    private router: Router,
    private api: BackendapiService
  ) {
  }
  
  ngOnInit(): void {
    // If this is a guest upgrade, pre-fill the form
    if (this.isGuestUpgrade && this.guestUserData) {
      const nameParts = (this.guestUserData.fullName || '').split(' ');
      this.signupForm.firstName = nameParts[0] || '';
      this.signupForm.lastName = nameParts.slice(1).join(' ') || '';
      this.signupForm.email = this.guestUserData.email || '';
      this.signupForm.companyName = this.guestUserData.companyName || '';
      this.signupForm.address = this.guestUserData.Address || '';
    }
  }
  
  ngOnChanges(changes: SimpleChanges): void {
    // If guest user data changes, update form
    if (changes['guestUserData'] && this.isGuestUpgrade && this.guestUserData) {
      const nameParts = (this.guestUserData.fullName || '').split(' ');
      this.signupForm.firstName = nameParts[0] || '';
      this.signupForm.lastName = nameParts.slice(1).join(' ') || '';
      this.signupForm.email = this.guestUserData.email || '';
      this.signupForm.companyName = this.guestUserData.companyName || '';
      this.signupForm.address = this.guestUserData.Address || '';
    }
  }

  close() {
    this.signupForm = {
      firstName: '',
      lastName: '',
      email: '',
      username: '',
      password: '',
      confirmPassword: '',
      address: '',
      companyName: '',
      phone: '',
      agreeToTerms: false
    };
    this.closeModal.emit();
  }

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close();
    }
  }

  onSignUp(event: Event) {
    event.preventDefault();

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

    // If guest upgrade, use upgrade endpoint
    if (this.isGuestUpgrade && this.guestUserData?.userId) {
      const payload = {
        firstName: this.signupForm.firstName,
        lastName: this.signupForm.lastName,
        fullName: `${this.signupForm.firstName} ${this.signupForm.lastName}`,
        email: this.signupForm.email, // Email cannot be changed
        userName: this.signupForm.username,
        password: this.signupForm.password,
        address: this.signupForm.address,
        companyName: this.signupForm.companyName || undefined,
        phone: this.signupForm.phone || undefined
      };

      this.api.upgradeGuestToUser(this.guestUserData.userId, payload).subscribe({
        next: (res: any) => {
          this.isLoading = false;
          
          // Log response for debugging
          // console.log('Upgrade response:', res);
          
          // Handle nested response structure: res.value.data, res.value.success, res.value.status
          const responseValue = res?.value || res;
          const hasSuccessFlag = responseValue?.success === true || responseValue?.Success === true || 
                                 responseValue?.status === 1 || responseValue?.Status === 1 ||
                                 res?.success === true || res?.Success === true || 
                                 res?.status === 1 || res?.Status === 1;
          
          // Try multiple paths to get user data
          const userData = responseValue?.data || responseValue?.Data || res?.data || res?.Data || responseValue || res;
          
          // Check if user data exists and has a userId (indicates successful upgrade)
          const userId = userData?.userId || userData?.id || userData?.user_id || 
                         responseValue?.userId || responseValue?.id || responseValue?.user_id ||
                         res?.userId || res?.id || res?.user_id;
          const hasUserData = userId && (userData || responseValue || res);
          
          // Consider it successful if either success flag is true OR user data with userId exists
          const isSuccess = hasSuccessFlag || hasUserData;
          
          // console.log('Upgrade success detection:', { hasSuccessFlag, hasUserData, isSuccess, userId, userData });
          
          if (isSuccess && (userData || responseValue || res)) {
            // Use the userData if available, otherwise use the whole response
            const finalUserData = userData || responseValue || res;
            
            // Store updated user data
            localStorage.setItem('user', JSON.stringify(finalUserData));
            localStorage.removeItem('isGuest'); // Remove guest flag
            
            Swal.fire({
              icon: 'success',
              title: 'Success!',
              text: 'Account upgraded successfully! Please sign in.',
              confirmButtonColor: '#f97316'
            }).then(() => {
              this.close();
              // Open signin modal
              window.dispatchEvent(new CustomEvent('openSignin'));
            });
          } else {
            Swal.fire({
              icon: 'error',
              title: 'Upgrade Failed',
              text: responseValue?.message || responseValue?.Message || res?.message || res?.Message || 'Failed to upgrade account. Please try again.',
              confirmButtonColor: '#f97316'
            });
          }
        },
        error: (err: any) => {
          this.isLoading = false;
          const errorMessage = err?.error?.message || err?.error?.Message || err?.message || 'An error occurred. Please try again.';
          Swal.fire({
            icon: 'error',
            title: 'Error',
            text: errorMessage,
            confirmButtonColor: '#f97316'
          });
        }
      });
      return;
    }

    // Regular signup flow
    const payload: RegistrationPayload = {
      firstName: this.signupForm.firstName,
      lastName: this.signupForm.lastName,
      fullName: `${this.signupForm.firstName} ${this.signupForm.lastName}`,
      email: this.signupForm.email,
      username: this.signupForm.username,
      password: this.signupForm.password,
      address: this.signupForm.address,
      companyName: this.signupForm.companyName || undefined,
      phone: this.signupForm.phone || undefined
    };

    this.api.postRegistration(payload).subscribe({
      next: (res) => {
        this.isLoading = false;
        
        // Log response for debugging
        // console.log('Registration response:', res);
        
        // Handle nested response structure: res.value.data, res.value.success, res.value.status
        const responseValue = res?.value || res;
        const hasSuccessFlag = responseValue?.success === true || responseValue?.Success === true || 
                               responseValue?.status === 1 || responseValue?.Status === 1 ||
                               res?.success === true || res?.Success === true || 
                               res?.status === 1 || res?.Status === 1;
        
        // Try multiple paths to get user data
        const userData = responseValue?.data || responseValue?.Data || res?.data || res?.Data || responseValue || res;
        
        // Check if user data exists and has a userId (indicates successful registration)
        const userId = userData?.userId || userData?.id || userData?.user_id || 
                       responseValue?.userId || responseValue?.id || responseValue?.user_id ||
                       res?.userId || res?.id || res?.user_id;
        const hasUserData = userId && (userData || responseValue || res);
        
        // Consider it successful if either success flag is true OR user data with userId exists
        const isSuccess = hasSuccessFlag || hasUserData;
        
        // console.log('Registration success detection:', { hasSuccessFlag, hasUserData, isSuccess, userId, userData });
        
        if (isSuccess && (userData || responseValue || res)) {
          // Use the userData if available, otherwise use the whole response
          const finalUserData = userData || responseValue || res;
          
          // Store user data
          if (finalUserData) {
            localStorage.setItem('user', JSON.stringify(finalUserData));
          }
          
          // Show success message
          Swal.fire({
            icon: 'success',
            title: 'Success!',
            text: responseValue?.message || responseValue?.Message || res?.message || res?.Message || 'Account created successfully! Please sign in.',
            confirmButtonColor: '#f97316'
          }).then(() => {
            this.close();
            
            // Dispatch events to refresh UI
            window.dispatchEvent(new Event('userLoggedIn'));
            window.dispatchEvent(new Event('paymentCompleted'));
            
            // Emit event to switch to signin for new users
            window.dispatchEvent(new CustomEvent('openSignin'));
            this.registrationSuccess.emit();
          });
        } else {
          // Registration failed - show error
          const errorMessage = responseValue?.message || responseValue?.Message || res?.message || res?.Message || 'Registration failed. Please try again.';
          Swal.fire({
            icon: 'error',
            title: 'Registration Failed',
            text: errorMessage,
            confirmButtonColor: '#f97316'
          });
        }
        },
        error: (err) => {
          this.isLoading = false;
          
          // Check if registration actually succeeded but response format was unexpected
          // Sometimes backend saves but returns error format
          const errorMessage = err?.error?.message || err?.error?.Message || err?.message || 'An error occurred. Please try again.';
          
          // If error message suggests success (e.g., "already exists" but was created), treat as success
          if (errorMessage.toLowerCase().includes('already exists') || 
              errorMessage.toLowerCase().includes('duplicate') ||
              errorMessage.toLowerCase().includes('created')) {
            // Try to proceed with login - user might already exist
            Swal.fire({
              icon: 'info',
              title: 'Account May Already Exist',
              text: 'An account with this email may already exist. Please try signing in instead.',
              confirmButtonColor: '#f97316'
            }).then(() => {
              this.close();
              window.dispatchEvent(new CustomEvent('openSignin'));
            });
          } else {
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: errorMessage,
              confirmButtonColor: '#f97316'
            });
          }
        }
    });
  }


  onSignIn() {
    this.close();
    // Emit event to switch to signin
    window.dispatchEvent(new CustomEvent('openSignin'));
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  toggleConfirmPasswordVisibility() {
    this.showConfirmPassword = !this.showConfirmPassword;
  }
}
