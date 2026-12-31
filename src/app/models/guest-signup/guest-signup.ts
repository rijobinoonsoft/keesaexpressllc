import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-guest-signup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './guest-signup.html',
  styleUrl: './guest-signup.css',
})
export class GuestSignup {
  @Input() isOpen: boolean = false;
  @Output() closeModal = new EventEmitter<void>();
  @Output() guestCreated = new EventEmitter<any>();

  guestForm = {
    companyName: '',
    contactPerson: '',
    address: '',
    email: '',
    phone: ''
  };
  isLoading: boolean = false;

  constructor(
    private router: Router,
    private api: BackendapiService
  ) {}

  close() {
    this.guestForm = {
      companyName: '',
      contactPerson: '',
      address: '',
      email: '',
      phone: ''
    };
    this.closeModal.emit();
  }

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close();
    }
  }

  onGuestSignup(event: Event) {
    event.preventDefault();

    // Validation
    if (!this.guestForm.companyName || !this.guestForm.contactPerson || 
        !this.guestForm.address || !this.guestForm.email || !this.guestForm.phone) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation Error',
        text: 'Please fill in all required fields',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.guestForm.email)) {
      Swal.fire({
        icon: 'warning',
        title: 'Invalid Email',
        text: 'Please enter a valid email address',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    this.isLoading = true;

    // Split contact person into first and last name
    // If only one name provided, use it as firstName and set lastName to empty string
    const nameParts = this.guestForm.contactPerson.trim().split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

    // Ensure lastName has a value (some backends require it)
    const finalLastName = lastName || firstName; // Use firstName as fallback if lastName is empty
    
    const payload: any = {
      firstName: firstName,
      lastName: finalLastName,
      fullName: this.guestForm.contactPerson,
      email: this.guestForm.email,
      username: this.guestForm.email.split('@')[0], // Use email prefix as username
      password: null, // Guest user - no password (backend supports null)
      address: this.guestForm.address,
      companyName: this.guestForm.companyName || undefined
    };

    this.api.postRegistration(payload).subscribe({
      next: (res: any) => {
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
        
        // Check if user data exists and has a userId (indicates successful creation)
        const userId = userData?.userId || userData?.id || userData?.user_id || 
                       responseValue?.userId || responseValue?.id || responseValue?.user_id ||
                       res?.userId || res?.id || res?.user_id;
        const hasUserData = userId && (userData || responseValue || res);
        
        // Consider it successful if either success flag is true OR user data with userId exists
        const isSuccess = hasSuccessFlag || hasUserData;
        
        // console.log('Success detection:', { hasSuccessFlag, hasUserData, isSuccess, userId, userData });
        
        if (isSuccess && (userData || res)) {
          // Use the userData if available, otherwise use the whole response
          const finalUserData = userData || res;
          const finalUserId = userId;
          
          // Store user data - ensure we store the actual user object, not nested structure
          if (finalUserData) {
            // Make sure we're storing the user object with userId at the root level
            const userToStore = {
              ...finalUserData,
              userId: finalUserId || finalUserData.userId || finalUserData.id || finalUserData.user_id,
              id: finalUserId || finalUserData.userId || finalUserData.id || finalUserData.user_id,
              user_id: finalUserId || finalUserData.userId || finalUserData.id || finalUserData.user_id
            };
            
            // console.log('Storing guest user data:', {
            //   userId: finalUserId,
            //   userToStore: userToStore
            // });
            
            // Clear any old checkout data to prevent using wrong userId
            localStorage.removeItem('checkoutId');
            localStorage.removeItem('checkout_ids');
            localStorage.removeItem('checkoutStatus');
            localStorage.removeItem('lastCheckout');
            
            // Store new user data
            localStorage.setItem('user', JSON.stringify(userToStore));
            localStorage.setItem('isGuest', 'true');
            
            // Dispatch event to notify other components
            window.dispatchEvent(new CustomEvent('userLoggedIn'));
          }
          
          // Create shipping address with phone number
          if (finalUserId) {
            const addressPayload = {
              user_id: userId,
              email: this.guestForm.email,
              address_1: this.guestForm.address,
              address_2: '',
              city: '',
              state: '',
              postal_code: '',
              country: '',
              contact_person: this.guestForm.contactPerson,
              contact_no: this.guestForm.phone
            };

            this.api.addAddress(finalUserId, addressPayload).subscribe({
              next: (addressRes: any) => {
                Swal.fire({
                  icon: 'success',
                  title: 'Success!',
                  text: 'Guest account created successfully!',
                  confirmButtonColor: '#f97316'
                }).then(() => {
                  this.close();
                  this.guestCreated.emit(finalUserData);
                  
                  // Navigate to checkout-success
                  this.router.navigate(['/checkout-success'], {
                    queryParams: { guest: 'true' }
                  });
                });
              },
              error: (err) => {
                // Address creation failed, but user is created - proceed anyway
                Swal.fire({
                  icon: 'success',
                  title: 'Account Created',
                  text: 'Guest account created. You can add address later.',
                  confirmButtonColor: '#f97316'
                }).then(() => {
                  this.close();
                  this.guestCreated.emit(finalUserData);
                  this.router.navigate(['/checkout-success'], {
                    queryParams: { guest: 'true' }
                  });
                });
              }
            });
          } else {
            // User created but no userId found - still proceed
            Swal.fire({
              icon: 'success',
              title: 'Account Created',
              text: 'Guest account created successfully!',
              confirmButtonColor: '#f97316'
            }).then(() => {
              this.close();
              this.guestCreated.emit(finalUserData);
              this.router.navigate(['/checkout-success'], {
                queryParams: { guest: 'true' }
              });
            });
          }
        } else {
          // Registration failed - show detailed error
          const errorMessage = res?.message || res?.Message || res?.error || 'Failed to create guest account. Please try again.';
          Swal.fire({
            icon: 'error',
            title: 'Registration Failed',
            text: errorMessage,
            confirmButtonColor: '#f97316'
          });
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        
        // Extract detailed error message from various possible locations
        let errorMessage = 'An error occurred. Please try again.';
        
        if (err?.error) {
          // Try different error message locations
          if (err.error.message) {
            errorMessage = err.error.message;
          } else if (err.error.Message) {
            errorMessage = err.error.Message;
          } else if (err.error.error) {
            errorMessage = err.error.error;
          } else if (err.error.title) {
            errorMessage = err.error.title;
          } else if (typeof err.error === 'string') {
            errorMessage = err.error;
          } else if (err.error.errors) {
            // Handle validation errors
            const validationErrors = Object.keys(err.error.errors)
              .map((key) => `${key}: ${err.error.errors[key].join(', ')}`)
              .join('\n');
            errorMessage = `Validation errors:\n${validationErrors}`;
          }
        } else if (err?.message) {
          errorMessage = err.message;
        }
        
        // Log error for debugging
        console.error('Guest registration error:', err);
        
        Swal.fire({
          icon: 'error',
          title: 'Registration Failed',
          text: errorMessage,
          confirmButtonColor: '#f97316',
          footer: 'Please check all fields and try again.'
        });
      }
    });
  }
}
