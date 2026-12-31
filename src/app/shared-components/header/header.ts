import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { CartService } from '../../services/cart.service/cart.service';
import { AuthService } from '../../services/auth.service/auth.service';
import { Signin } from '../../models/signin/signin';
import { Signup } from '../../models/signup/signup';
import { GuestSignup } from '../../models/guest-signup/guest-signup';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, Signin, Signup, GuestSignup],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header implements OnInit, OnDestroy {

  sticky_header = false;
  isMobileMenuOpen = false;
  mobileDropdown: string | null = null;
  isSigninModalOpen = false;
  isSignupModalOpen = false;
  isGuestSignupModalOpen = false;
  user: any = null;
  cartCount: number = 0;
  guestUserData: any = null;
  isGuestUpgrade = false;
  private loginEventListener?: () => void;
  private signinEventListener?: () => void;
  private signupEventListener?: () => void;
  private guestSignupEventListener?: () => void;
  private guestUpgradeEventListener?: () => void;

  constructor(
    private router: Router,
    private cartService: CartService,
    private authService: AuthService
  ) { }

  ngOnInit(): void {
    this.checkUserLogin();
    
    // Listen for login events
    this.loginEventListener = () => {
      this.checkUserLogin();
    };
    window.addEventListener('userLoggedIn', this.loginEventListener);
    window.addEventListener('storage', this.loginEventListener);
    window.addEventListener('paymentCompleted', this.loginEventListener);

    // Listen for signin/signup modal events
    this.signinEventListener = () => {
      this.isSigninModalOpen = true;
      this.isSignupModalOpen = false;
      this.isGuestSignupModalOpen = false;
    };
    this.signupEventListener = () => {
      this.isSignupModalOpen = true;
      this.isSigninModalOpen = false;
      this.isGuestSignupModalOpen = false;
    };
    
    // Listen for guest signup modal open
    this.guestSignupEventListener = () => {
      this.isGuestSignupModalOpen = true;
      this.isSigninModalOpen = false;
      this.isSignupModalOpen = false;
    };
    
    // Listen for guest upgrade signup
    this.guestUpgradeEventListener = () => {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        try {
          const guestUser = JSON.parse(userStr);
          this.guestUserData = guestUser;
          this.isGuestUpgrade = true;
          this.isSignupModalOpen = true;
          this.isSigninModalOpen = false;
          this.isGuestSignupModalOpen = false;
        } catch (e) {
          // Error parsing
        }
      }
    };
    
    window.addEventListener('openSignin', this.signinEventListener);
    window.addEventListener('openSignup', this.signupEventListener);
    window.addEventListener('openGuestSignup', this.guestSignupEventListener);
    window.addEventListener('openSignupForGuest', this.guestUpgradeEventListener);

    // Subscribe to cart changes
    this.cartService.cart$.subscribe(items => {
      this.cartCount = items.length;
    });

    setTimeout(() => {
      const loader = document.getElementById('page-loader');
      if (loader) {
        loader.style.opacity = '0';
        setTimeout(() => loader.style.display = 'none', 500);
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.loginEventListener) {
      window.removeEventListener('userLoggedIn', this.loginEventListener);
      window.removeEventListener('storage', this.loginEventListener);
      window.removeEventListener('paymentCompleted', this.loginEventListener);
    }
    if (this.signinEventListener) {
      window.removeEventListener('openSignin', this.signinEventListener);
    }
    if (this.signupEventListener) {
      window.removeEventListener('openSignup', this.signupEventListener);
    }
    if (this.guestSignupEventListener) {
      window.removeEventListener('openGuestSignup', this.guestSignupEventListener);
    }
    if (this.guestUpgradeEventListener) {
      window.removeEventListener('openSignupForGuest', this.guestUpgradeEventListener);
    }
  }

  checkUserLogin() {
    // Check both localStorage and AuthService
    const userStr = localStorage.getItem('user') || localStorage.getItem('currentUser');
    const authUser = this.authService.currentUser;
    
    // If regular user is logged in, clear guest status
    if (authUser || (userStr && userStr !== 'null' && userStr !== 'undefined')) {
      if (authUser) {
        this.user = authUser;
      } else if (userStr) {
        try {
          this.user = JSON.parse(userStr);
          // Sync with AuthService
          if (this.user && !authUser) {
            const token = localStorage.getItem('token') || '';
            this.authService.setUser(this.user, token);
          }
        } catch (e) {
          this.user = null;
          localStorage.removeItem('user');
          localStorage.removeItem('currentUser');
        }
      }
    } else {
      this.user = null;
    }
  }

  onProfile() {
    this.router.navigate(['/user-profile']);
  }

  onLogout() {
    // Clear user data
    localStorage.removeItem('user');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('token');
    this.authService.clearUser();
    this.user = null;
    window.dispatchEvent(new Event('userLoggedOut'));
    this.router.navigate(['/']);
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }

  toggleMobileDropdown(menu: string) {
    this.mobileDropdown = this.mobileDropdown === menu ? null : menu;
  }

  @HostListener('window:scroll')
  onScroll() {
    this.sticky_header = window.scrollY > 50;
  }

  onhome() {
    this.router.navigate([''])
  }

  onContact() {
    this.router.navigate(['contact-us'])
  }

  onSignIn() {
    this.isSigninModalOpen = true;
    this.isSignupModalOpen = false;
  }

  onSignUp() {
    this.isSignupModalOpen = true;
    this.isSigninModalOpen = false;
  }

  closeSigninModal() {
    this.isSigninModalOpen = false;
  }

  closeSignupModal() {
    this.isSignupModalOpen = false;
    this.guestUserData = null;
    this.isGuestUpgrade = false;
  }

  closeGuestSignupModal() {
    this.isGuestSignupModalOpen = false;
  }

  onGuestCreated() {
    this.closeGuestSignupModal();
    this.checkUserLogin();
  }

  onSigninSuccess() {
    this.checkUserLogin();
    this.closeSigninModal();
  }

  onSignupSuccess() {
    this.closeSignupModal();
    // Switch to signin after successful registration
    setTimeout(() => {
      this.onSignIn();
    }, 100);
  }

  // onSignUp() {
  //   this.router.navigate(['signup'])
  // }

  onForgotPassword() {
    this.router.navigate(['forgot-password'])
  }

  onAcceptableUse() {
    this.router.navigate(['acceptable-use'])
  }

  onCookiePolicy() {
    this.router.navigate(['cookie-policy'])
  }

  onCancellationsAndBilling() {
    this.router.navigate(['cancelling-billing'])

  }

  onPrivacyPolicy() {
    this.router.navigate(['privacy-policy'])
  }

  onReturnsPolicy() {
    this.router.navigate(['returns-policy'])
  }

  onTermsOfService() {
    this.router.navigate(['terms-of-service'])
  }

  onSoftwareDevelopemnt() {
    this.router.navigate(['software-development'])
  }

  onCart() {
    this.router.navigate(['cart'])
  }
  onShop() {
    this.router.navigate(['shop'])
  }
}
