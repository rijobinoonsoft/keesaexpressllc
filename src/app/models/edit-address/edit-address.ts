import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { AuthService } from '../../services/auth.service/auth.service';
import { FormsModule, NgForm } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-edit-address',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './edit-address.html',
  styleUrls: ['./edit-address.css']
})
export class EditAddress implements OnInit {
  @Input() user: any;
  @Input() addressToEdit: any;
  @Output() close = new EventEmitter<void>();
  @Output() addressUpdated = new EventEmitter<any>();

  countries: any[] = [];
  countryError = '';
  saveError = '';
  isSaving = false;

  address = {
    email: '',
    country: '',
    city: '',
    state: '',
    postalCode: '',
    contactPerson: '',
    contactNumber: '',
    address_1: '',
    address_2: ''
  };

  constructor(private auth: AuthService, private backend: BackendapiService, private cdr: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.loadCountries();

    // Get user from AuthService or from input
    const user = this.user ?? this.auth.getProfileSession()?.user;

    if (this.addressToEdit) {
      this.address = {
        email: user?.email || '',
        country: this.addressToEdit.country || '',
        city: this.addressToEdit.city || '',
        state: this.addressToEdit.state || '',
        postalCode: this.addressToEdit.postal_code || '',
        contactPerson: this.addressToEdit.contact_person || '',
        contactNumber: this.addressToEdit.contact_no || '',
        address_1: this.addressToEdit.address_1 || '',
        address_2: this.addressToEdit.address_2 || ''
      };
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

  updateAddress(editForm: NgForm) {
    if (this.isSaving) return;
    this.saveError = '';
    if (!editForm.valid || this.isContactNumberInvalid()) {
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
      address_id: this.addressToEdit.address_id,
      user_id: userId,
      email: this.addressToEdit.email ?? user?.email ?? '',
      address_Name: this.addressToEdit.address_Name,
      status: this.addressToEdit.status,
      edit_user_id: this.addressToEdit.edit_user_id,
      land_mark: this.addressToEdit.land_mark,
      country: this.address.country,
      city: this.address.city,
      state: this.address.state,
      postal_code: this.address.postalCode,
      contact_person: this.address.contactPerson,
      contact_no: this.address.contactNumber,
      address_1: this.address.address_1,
      address_2: this.address.address_2
    };


    this.isSaving = true;
    this.backend.postEditedAddressByAddressId(this.addressToEdit.address_id, payload)
      .pipe(finalize(() => {
        this.isSaving = false;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: res => {
          if (!res?.success || !res.data) {
            this.saveError = res?.message || 'Could not update the address.';
            return;
          }
          this.addressUpdated.emit(res.data);
        },
        error: () => {
          this.saveError = 'Could not update the address. Try again.';
        }
      });
  }

  closeModal() {
    this.close.emit();
  }
}
