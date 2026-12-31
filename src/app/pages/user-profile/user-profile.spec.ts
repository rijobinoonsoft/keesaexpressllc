import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { Header } from '../../shared-components/header/header';
import { UserProfile } from './user-profile';

describe('UserProfile', () => {
  const api = {
    getAddressByUserId: vi.fn(() => of({ data: { address: [] } })),
    getOrderHistoryByUserId: vi.fn(() => of({ data: [] })),
  };

  beforeEach(() => {
    api.getAddressByUserId.mockClear();
    api.getOrderHistoryByUserId.mockClear();
    localStorage.removeItem('user');
    localStorage.removeItem('currentUser');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'cart', component: Header },
          { path: 'user-profile', component: UserProfile },
        ]),
        { provide: BackendapiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem('user');
    localStorage.removeItem('currentUser');
  });

  it('opens the profile when only the current session is available', async () => {
    localStorage.setItem('currentUser', JSON.stringify({ userId: 'C123', firstName: 'Test' }));
    const harness = await RouterTestingHarness.create('/cart');
    const profileButton = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find(button => button.textContent.trim() === 'Profile');
    expect(profileButton).toBeDefined();
    profileButton!.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/user-profile');
    expect(harness.routeNativeElement?.textContent).toContain('User Profile');
    expect(api.getAddressByUserId).toHaveBeenCalledWith('C123');
    expect(api.getOrderHistoryByUserId).toHaveBeenCalledWith('C123');
  });

  it('loads a guest using the legacy session format', async () => {
    localStorage.setItem('user', JSON.stringify({ Data: { customer_id: 'G123' } }));
    await RouterTestingHarness.create('/user-profile');

    expect(api.getAddressByUserId).toHaveBeenCalledWith('G123');
  });

  it('offers sign-in on the profile page when the session is missing', async () => {
    const harness = await RouterTestingHarness.create('/user-profile');

    expect(TestBed.inject(Router).url).toBe('/user-profile');
    expect(harness.routeNativeElement?.textContent).toContain('Sign in to view your profile');
    expect(api.getAddressByUserId).not.toHaveBeenCalled();
  });
});
