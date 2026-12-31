import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AddAddress } from './add-address';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';

describe('AddAddress', () => {
  let component: AddAddress;
  let fixture: ComponentFixture<AddAddress>;
  const api = {
    getCountryList: () => of({ data: [{ name: 'Maldives' }] }),
    postAddressByUserId: vi.fn(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddAddress],
      providers: [{ provide: BackendapiService, useValue: api }],
    })
    .compileComponents();

    fixture = TestBed.createComponent(AddAddress);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('user', { userId: 'C123', email: 'customer@example.test' });
    api.postAddressByUserId.mockReset();
    await fixture.whenStable();
  });

  async function submitAddress() {
    Object.assign(component.address, {
      country: 'Maldives',
      city: 'Malé',
      address_1: 'Example Street',
      contactNumber: '+960 1234567',
    });
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();
  }

  it('submits an address with no state or second address line', async () => {
    const savedAddress = { address_id: 'CA123' };
    api.postAddressByUserId.mockReturnValue(of({ success: true, data: savedAddress }));
    const save = vi.spyOn(component.addressSaved, 'emit');
    await submitAddress();

    expect(api.postAddressByUserId).toHaveBeenCalledWith('C123', expect.objectContaining({
      country: 'Maldives',
      state: '',
      address_2: '',
    }));
    expect(save).toHaveBeenCalledWith(savedAddress);
  });

  it('keeps the form open and displays the server error when saving fails', async () => {
    api.postAddressByUserId.mockReturnValue(of({ success: false, message: 'Customer not found' }));
    const save = vi.spyOn(component.addressSaved, 'emit');
    await submitAddress();

    expect(save).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Customer not found');
    expect(component.isSavingAddress).toBe(false);
  });
});
