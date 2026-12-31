import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service/auth.service';

@Component({
  selector: 'app-add-address',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './add-address.html',
  styleUrls: ['./add-address.css']
})
export class AddAddress implements OnInit {
  @Input() user: any;
  @Input() existingAddress: any = null;
  @Output() close = new EventEmitter<void>();
  @Output() addressSaved = new EventEmitter<any>();

  countries: any[] = [];
  countryError = '';
  saveError = '';
  isSavingAddress = false;

  address = {
    email: '',
    country: '',
    city: '',
    state: '',
    address_1: '',
    address_2: '',
    postalCode: '',
    contactPerson: '',
    contactNumber: ''
  };

  constructor(private auth: AuthService, private backend: BackendapiService, private cdr: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.loadCountries();

    // Get user from AuthService or from input
    const user = this.user ?? this.auth.getProfileSession()?.user;

    if (this.existingAddress) {
      this.address = {
        email: user?.email || '',
        country: this.existingAddress.country || '',
        city: this.existingAddress.city || '',
        state: this.existingAddress.state || '',
        address_1: this.existingAddress.address_1 || '',
        address_2: this.existingAddress.address_2 || '',
        postalCode: this.existingAddress.postal_code || '',
        contactPerson: this.existingAddress.contact_person || '',
        contactNumber: this.existingAddress.contact_no || ''
      };
    } else if (user) {
      this.address.email = user.email || '';
    }
  }

  loadCountries() {
    this.countryError = '';
    this.backend.getCountryList().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: res => {
        this.countries = res?.data ?? [];
        if (!this.countries.length) {
          this.countryError = 'No countries are currently available.';
        }
      },
      error: () => {
        this.countryError = 'Could not load countries. Try again.';
      },
    });
  }

  isContactNumberInvalid(): boolean {
    const number = this.address.contactNumber.replace(/[\s().-]/g, '');
    return !/^\+?\d{7,15}$/.test(number);
  }

  saveAddress(addressForm: NgForm) {
    if (this.isSavingAddress) return;
    this.saveError = '';
    if (!addressForm.valid || this.isContactNumberInvalid()) {
      this.saveError = 'Check the country, city, street address, and phone number.';
      return;
    }

    // Get user from AuthService or from input
    const session = this.auth.getProfileSession();
    const user = this.user ?? session?.user;
    const userId = user?.userId || user?.id || user?.user_id || user?.customer_id || session?.userId;

    if (!userId) {
      this.saveError = 'Sign in again before saving an address.';
      return;
    }

    const payload = {
      user_id: userId,
      email: user?.email || '',
      country: this.address.country,
      city: this.address.city,
      state: this.address.state,
      address_1: this.address.address_1,
      address_2: this.address.address_2,
      postal_code: this.address.postalCode,
      contact_person: this.address.contactPerson,
      contact_no: this.address.contactNumber
    };

    this.isSavingAddress = true;
    this.backend.postAddressByUserId(userId, payload)
      .pipe(finalize(() => {
        this.isSavingAddress = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: res => {
          if (!res?.success || !res.data) {
            this.saveError = res?.message || 'Could not save the address.';
            return;
          }
          this.addressSaved.emit(res.data);
        },
        error: () => {
          this.saveError = 'Could not save the address. Try again.';
        }
      });

  }

  closeModal() {
    this.close.emit();
  }
}
