import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../environment/environments/environments';
import { CartItem, CartService } from '../../../services/cart.service/cart.service';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';
import { AuthService } from '../../../services/auth.service/auth.service';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import Swal from 'sweetalert2';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, Header, Footer],
  templateUrl: './cart.html',
  styleUrls: ['./cart.css']
})
export class Cart implements OnInit, OnDestroy {
  imageURl = environment.image;
  cartItems: CartItem[] = [];
  shippingCost = 0;
  loadingCheckout = false;
  isLoggedIn = false;
  selectedAddressId: string = '';
  addresses: any[] = [];
  checkoutIdFromAPI: any;
  private loginEventListener?: () => void;
  
  constructor(
    private cartService: CartService,
    private backendApi: BackendapiService,
    private router: Router,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.cartItems = this.cartService.getItems();

    this.cartService.cart$.subscribe(items => this.cartItems = items);

    // Check initial login state immediately
    this.checkUserLogin();
    this.cdr.detectChanges();

    // Also check after a short delay (in case login just happened)
    setTimeout(() => {
      this.checkUserLogin();
      this.cdr.detectChanges();
    }, 100);

    // Listen to AuthService user$ observable
    this.authService.user$.subscribe(user => {
      this.isLoggedIn = !!user;
      if (user) {
        const userId = user.id || user.userId || user.user_id;
        if (userId) {
          this.loadAddresses(userId);
        }
      }
      this.cdr.detectChanges();
    });

    // Listen for login events (when user logs in via signin modal)
    this.loginEventListener = () => {
      setTimeout(() => {
        this.checkUserLogin();
        this.cdr.detectChanges();
      }, 50);
    };
    window.addEventListener('userLoggedIn', this.loginEventListener);
    window.addEventListener('storage', this.loginEventListener);

    // Also listen for focus event (when user returns to tab after login)
    window.addEventListener('focus', () => {
      this.checkUserLogin();
      this.cdr.detectChanges();
    });

    // Periodic check as fallback (every 500ms for first 5 seconds after init)
    let checkCount = 0;
    const intervalId = setInterval(() => {
      this.checkUserLogin();
      this.cdr.detectChanges();
      checkCount++;
      if (checkCount >= 10) {
        clearInterval(intervalId);
      }
    }, 500);

    const existing = localStorage.getItem('checkoutStatus');

    if (!existing) {
      // Only set default ONCE
      localStorage.setItem('checkoutStatus', JSON.stringify({
        success: false,
        status: '-1',
        checkoutId: ''
      }));
    }
  }

  ngOnDestroy() {
    if (this.loginEventListener) {
      window.removeEventListener('userLoggedIn', this.loginEventListener);
      window.removeEventListener('storage', this.loginEventListener);
    }
  }

  checkUserLogin() {
    // Check localStorage for 'user' (used by signin component)
    const userStr = localStorage.getItem('user');
    let wasLoggedIn = this.isLoggedIn;
    
    if (userStr && userStr !== 'null' && userStr !== 'undefined') {
      try {
        const user = JSON.parse(userStr);
        if (user && typeof user === 'object') {
          this.isLoggedIn = true;
          const userId = user.id || user.userId || user.user_id;
          if (userId) {
            this.loadAddresses(userId);
          }
        } else {
          this.isLoggedIn = false;
        }
      } catch (e) {
        this.isLoggedIn = false;
      }
    } else {
      // Also check AuthService
      const authUser = this.authService.currentUser;
      if (authUser) {
        this.isLoggedIn = true;
        const userId = authUser.id || authUser.userId || authUser.user_id;
        if (userId) {
          this.loadAddresses(userId);
        }
      } else {
        // Also check 'currentUser' in localStorage (used by AuthService)
        const currentUserStr = localStorage.getItem('currentUser');
        if (currentUserStr && currentUserStr !== 'null' && currentUserStr !== 'undefined') {
          try {
            const currentUser = JSON.parse(currentUserStr);
            if (currentUser && typeof currentUser === 'object') {
              this.isLoggedIn = true;
              const userId = currentUser.id || currentUser.userId || currentUser.user_id;
              if (userId) {
                this.loadAddresses(userId);
  }
            } else {
              this.isLoggedIn = false;
            }
          } catch (e) {
            this.isLoggedIn = false;
          }
        } else {
          this.isLoggedIn = false;
        }
      }
    }
    
    // If login state changed, trigger change detection
    if (wasLoggedIn !== this.isLoggedIn) {
      this.cdr.detectChanges();
    }
  }

  loadAddresses(userId: string) {
    this.backendApi.getAddressByUserId(userId).subscribe({
      next: (res: any) => {
        this.addresses = res.data?.am_customer_shipping_addresses || [];
        if (this.addresses.length > 0) {
          this.selectedAddressId = this.addresses[0].address_id;
        }
      }
    });
  }

  get subtotal(): number {
    return this.cartService.getSubtotal();
  }

  get total(): number {
    return this.subtotal + this.shippingCost;
  }

  incrementQuantity(index: number) {
    const id = this.cartItems[index].product_id;
    this.cartService.increment(id);
  }

  decrementQuantity(index: number) {
    const id = this.cartItems[index].product_id;
    this.cartService.decrement(id);
  }

  updateTotalPrice(index: number) {
    const item = this.cartItems[index];
    if (!item) return;

    const q = Math.max(1, Math.floor(Number(item.quantity) || 1));
    this.cartService.updateQuantity(item.product_id, q);
  }

  removeItem(index: number) {
    const id = this.cartItems[index].product_id;
    this.cartService.removeItem(id);

    if (this.cartItems.length === 0) {
      this.cartService.clearCart();
    }
  }

  onCheckoutAction() {
    if (!this.isLoggedIn) {
      this.goToLogin();
    } else {
      this.checkout();
    }
  }

  private goToLogin() {
    localStorage.setItem('redirectAfterLogin', 'cart');
    window.dispatchEvent(new CustomEvent('openSignin'));
  }

  private checkout() {
    if (this.cartItems.length === 0) return;

    const user = this.authService.currentUser;
    let userId = user?.id || user?.userId;

    // Fallback to localStorage
    if (!userId) {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        try {
          const parsedUser = JSON.parse(userStr);
          // Handle nested structure if user data was stored from nested response
          const userData = parsedUser?.data || parsedUser?.Data || parsedUser;
          userId = userData?.userId || userData?.id || userData?.user_id || 
                   parsedUser?.userId || parsedUser?.id || parsedUser?.user_id;
        } catch (e) {
          console.error('Error parsing user from localStorage in cart:', e);
        }
      }
    }

    if (!userId) {
      this.goToLogin();
      return;
    }

    this.proceedToCheckout(userId);
  }

  private proceedToCheckout(userId: string) {
    // Validate required fields before proceeding
    if (!this.selectedAddressId || this.selectedAddressId.trim() === '') {
      Swal.fire({
        icon: 'warning',
        title: 'Address Required',
        text: 'Please select a shipping address before proceeding to checkout.',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    if (this.cartItems.length === 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Cart Empty',
        text: 'Your cart is empty. Please add items to your cart before checkout.',
        confirmButtonColor: '#f97316'
      });
      return;
    }

    // Validate cart items have required data
    for (const item of this.cartItems) {
      if (!item.product_id || item.product_id.trim() === '') {
        Swal.fire({
          icon: 'error',
          title: 'Invalid Cart Item',
          text: 'One or more cart items are missing product information. Please refresh and try again.',
          confirmButtonColor: '#f97316'
        });
        return;
      }
    }

    this.loadingCheckout = true;
    // CRITICAL: start a fresh checkout every time user clicks Checkout
    localStorage.removeItem('checkoutId');
    localStorage.removeItem('checkout_ids');
    localStorage.removeItem('checkoutStatus');

    const createdAt = new Date().toISOString();
    
    const payload = {
      checkout_id: null,
      userId: userId,
      product_id: this.cartItems[0]?.product_id ?? '',
      address_id: this.selectedAddressId,
      price: this.subtotal,
      stock_quantity: this.cartItems.reduce((sum, item) => sum + item.quantity, 0),
      seller_id: this.cartItems[0]?.seller_id ?? '',
      im_Checkoutlists: this.cartItems.map(item => {
        const perPieceRate = item.perPieceRate || (item as any)['price'] || 0;
        const image = (item as any)['image'] || (item as any)['imageUrl'] || (item as any)['Image'] || (item as any)['ImageUrl'] || '';
        const title = (item as any)['title'] || (item as any)['name'] || (item as any)['Name'] || (item as any)['Title'] || 'Product';
        const isDigital = ((item as any)['isDigital'] || (item as any)['isdigital'] || (item as any)['IsDigital']) ? 'T' : 'F';

        return {
          // Always create new checkoutlist rows for a new checkout
          checkoutlist_id: '',
          userId: userId,
          product_id: item.product_id,
          seller_id: item.seller_id ?? '',  // Backend will get this from product if empty
          checkout_id: '',
          price: perPieceRate,
          stock_quantity: item.quantity,
          created_at: createdAt,
          // Don't send Address field - let backend get it from customer table
          // Address: '',  // Backend will populate from customer.Address if empty
          digital_key: (item as any)['digitalKey'] || (item as any)['digital_key'] || '',
          url: (item as any)['url'] || (item as any)['Url'] || '',
          isdigital: isDigital,
          status: 'N',  // New checkout should be 'N' (not processed)
          title: title,
          image_url: image,
          Each_qty_price: perPieceRate
        };
      })
    };

    const cartItemsForCheckout = this.cartItems.map(item => {
      const perPieceRate = item.perPieceRate || (item as any)['price'] || 0;
      const image = (item as any)['image'] || (item as any)['imageUrl'] || '';
      const title = (item as any)['title'] || (item as any)['name'] || '';
      const name = (item as any)['name'] || (item as any)['title'] || '';

      return {
        id: item.product_id,
        product_id: item.product_id,
        sellerId: item.seller_id,
        seller_id: item.seller_id,
        price: perPieceRate,
        quantity: item.quantity,
        stock_quantity: item.quantity,
        digitalKey: '',
        digital_key: '',
        url: '',
        isDigital: false,
        isdigital: 'F',
        image: image,
        image_url: image,
        name: name,
        title: title,
        eachQtyPrice: perPieceRate,
        Each_qty_price: perPieceRate
      };
    });

    // Log payload for debugging
    // console.log('Sending checkout payload:', {
    //   userId: userId,
    //   address_id: this.selectedAddressId,
    //   cartItemsCount: this.cartItems.length,
    //   subtotal: this.subtotal,
    //   payload: payload
    // });

    this.backendApi.postCheckout(payload).subscribe({
        next: (res: any) => {
          this.loadingCheckout = false;
          
          // Handle nested response structure (res.value or res)
          const responseValue = res?.value || res;
          
          // Extract success and status - check multiple possible locations
          const success = responseValue?.success === true || responseValue?.Success === true || 
                         res?.success === true || res?.Success === true;
          const status = responseValue?.status ?? responseValue?.Status ?? 
                        res?.status ?? res?.Status ?? null;
          
          // Extract data - check multiple possible locations
          const responseData = responseValue?.data || responseValue?.Data || 
                              res?.data || res?.Data || responseValue || res;
          
          const checkoutId = responseData?.checkout_id || responseData?.checkout_id || 
                            payload.checkout_id;
          this.checkoutIdFromAPI = checkoutId;
          
          // Extract checkoutlists - handle nested structure
          const returnedLists = responseData?.im_Checkoutlists || 
                               responseData?.im_Checkoutlists || 
                               responseValue?.im_Checkoutlists || 
                               res?.im_Checkoutlists || [];

          // Log full response for debugging
          // console.log('Checkout API Response:', {
          //   fullResponse: res,
          //   responseValue: responseValue,
          //   responseData: responseData,
          //   success: success,
          //   status: status,
          //   checkoutId: checkoutId,
          //   returnedLists: returnedLists.length,
          //   message: responseValue?.message || responseValue?.Message || res?.message || res?.Message
          // });

          // Check if request failed (status -500 or success false)
          if (status === -500 || status === -1 || !success) {
            const errorMessage = responseValue?.message || responseValue?.Message || 
                                res?.message || res?.Message || 
                                'Failed to create checkout. Please try again.';
            
            Swal.fire({
              icon: 'error',
              title: 'Checkout Failed',
              text: errorMessage,
              confirmButtonColor: '#f97316'
            });
            return;
          }

          // Check if checkout ID is missing
          if (!checkoutId) {
            Swal.fire({
              icon: 'error',
              title: 'Checkout Failed',
              text: 'Checkout was created but no checkout ID was returned. Please contact support.',
              confirmButtonColor: '#f97316'
            });
            return;
          }

          // Success - proceed with checkout
          let storedIds = JSON.parse(localStorage.getItem('checkout_ids') || '{}');

          returnedLists.forEach((item: any) => {
            storedIds[item.product_id] = item.checkoutlist_id;
          });

          localStorage.setItem('checkout_ids', JSON.stringify(storedIds));
          localStorage.setItem('lastCheckout', JSON.stringify(payload));
          localStorage.setItem('checkoutId', checkoutId);

          this.router.navigate(['/checkout-success'], {
            queryParams: { checkoutId: checkoutId }
          });
        },
        error: (err) => {
          this.loadingCheckout = false;
          
          // Log error for debugging
          console.error('Checkout creation error:', err);
          
          // Extract error message
          let errorMessage = 'Failed to create checkout. Please try again.';
          if (err?.error?.message) {
            errorMessage = err.error.message;
          } else if (err?.error?.error) {
            errorMessage = err.error.error;
          } else if (typeof err?.error === 'string') {
            errorMessage = err.error;
          } else if (err?.message) {
            errorMessage = err.message;
          }
          
          Swal.fire({
            icon: 'error',
            title: 'Checkout Failed',
            text: errorMessage,
            confirmButtonColor: '#f97316'
          });
        }
      });
    
    localStorage.setItem('cartItems', JSON.stringify(cartItemsForCheckout));
    localStorage.setItem('checkoutPayload', JSON.stringify(payload));
    localStorage.setItem('checkoutTotals', JSON.stringify({
      subtotal: this.subtotal,
      shipping: this.shippingCost,
      total: this.total
    }));
  }

  OnShop() {
    this.router.navigate(['/shop']);
  }

  continueAsGuest() {
    // Open guest signup modal
    window.dispatchEvent(new CustomEvent('openGuestSignup'));
  }

  getImageUrl(item: CartItem): string {
    const image = item.image_url || (item as any).image || '';
    if (!image) return 'https://via.placeholder.com/80';
    if (image.startsWith('http://') || image.startsWith('https://')) {
      return image;
    }
    return this.imageURl + image;
  }
}
