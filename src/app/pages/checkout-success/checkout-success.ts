declare var paypal: any;
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectorRef,
  AfterViewInit,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { Header } from '../../shared-components/header/header';
import { Footer } from '../../shared-components/footer/footer';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { AuthService } from '../../services/auth.service/auth.service';
import { CartService } from '../../services/cart.service/cart.service';
import { environment } from '../../environment/environments/environments';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-checkout-success',
  standalone: true,
  imports: [Header, Footer, CommonModule, FormsModule],
  templateUrl: './checkout-success.html',
  styleUrl: './checkout-success.css',
})
export class CheckoutSuccess implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('paypalButtonContainer', { static: false }) paypalButtonContainer!: ElementRef;

  checkoutId = '';
  subtotal = 0;
  shipping = 0;
  total = 0;

  addresses: any[] = [];
  selectedAddress: any = null;
  selectedAddressId = '';

  userId = '';
  user: any = null;

  cartItems: any[] = [];
  imageBaseUrl = environment.image;

  loadingCheckout = false;
  isProcessingPayment = false;
  selectedPayment = 'paypal';

  private paypalButtonRendered = false;
  private paypalSDKLoaded = false;
  private paypalButtonInstance: any = null;

  constructor(
    private checkoutService: BackendapiService,
    private route: ActivatedRoute,
    private authService: AuthService,
    private router: Router,
    private cartService: CartService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.initUser();
    this.loadCartItems();
    this.calculateTotals();
    this.loadAddresses();

    // Get checkoutId from query params or localStorage
    this.route.queryParams.subscribe((params) => {
      const checkoutIdFromParams = params['checkoutId'] || '';
      const checkoutIdFromStorage = localStorage.getItem('checkoutId') || '';
      this.checkoutId = checkoutIdFromParams || checkoutIdFromStorage;
      
      // If we have a checkoutId, store it
      if (this.checkoutId) {
        localStorage.setItem('checkoutId', this.checkoutId);
      }
    });
  }


  async ngAfterViewInit() {
    // Try to get checkoutId from query params first
    this.route.queryParams.subscribe((params) => {
      const checkoutIdFromParams = params['checkoutId'] || '';
      if (checkoutIdFromParams && checkoutIdFromParams !== this.checkoutId) {
        this.checkoutId = checkoutIdFromParams;
      }
    });

    // If no checkoutId, try to create one
    if (!this.checkoutId) {
      try {
        await this.createCheckout();
      } catch (error) {
        // Still try to load PayPal button - user can retry
      }
    }

    // Load PayPal SDK and button regardless of checkout creation status
    // The button will handle errors when creating the order
    if (this.selectedPayment === 'paypal') {
      try {
        await this.loadPayPalSDK();
        this.loadPayPalButton();
      } catch (error) {
        Swal.fire({
          icon: 'error',
          title: 'Payment Error',
          text: 'Failed to load PayPal. Please refresh the page.',
          confirmButtonColor: '#f97316',
        });
      }
    }
  }

  ngOnDestroy(): void {
    // Clean up PayPal button instance
    if (this.paypalButtonInstance) {
      try {
        if (typeof this.paypalButtonInstance.close === 'function') {
          this.paypalButtonInstance.close();
        }
      } catch (e) {
        // Ignore cleanup errors
      }
      this.paypalButtonInstance = null;
    }
    
    // Clear PayPal button container
    const container = document.getElementById('paypal-button-container');
    if (container) {
      container.innerHTML = '';
    }
    
    this.paypalButtonRendered = false;
  }

  private initUser(): void {
    // Check if there's a logged-in user
    const authUser = this.authService.getUser();
    const userStr = localStorage.getItem('user');
    const isGuest = localStorage.getItem('isGuest') === 'true';

    if (authUser || (userStr && userStr !== 'null' && userStr !== 'undefined')) {
      // Regular user or guest user flow
      if (authUser) {
        this.user = authUser;
        this.userId = authUser?.userId || authUser?.id || authUser?.user_id || '';
      } else if (userStr) {
        try {
          this.user = JSON.parse(userStr);
          // Handle nested structure if user data was stored from nested response
          const userData = this.user?.data || this.user?.Data || this.user;
          this.userId = userData?.userId || userData?.id || userData?.user_id || 
                        this.user?.userId || this.user?.id || this.user?.user_id || '';
          
          // If we extracted from nested structure, update user object
          if (userData !== this.user && userData) {
            this.user = userData;
          }
          
          // console.log('User loaded from localStorage:', {
          //   userId: this.userId,
          //   user: this.user,
          //   isGuest: isGuest
          // });
        } catch (e) {
          console.error('Error parsing user from localStorage:', e);
          this.user = null;
          this.userId = '';
        }
      }

      if (!this.userId) {
        console.error('No userId found, redirecting to home');
        this.router.navigate(['/']);
        return;
      }
      
      // Load addresses for both regular and guest users
      this.loadAddresses();
    } else {
      // No user - redirect to home
      console.error('No user found in localStorage or AuthService, redirecting to home');
      this.router.navigate(['/']);
      return;
    }
  }

  private loadCartItems(): void {
    this.cartItems = this.cartService.getItems() || [];

    if (!this.cartItems.length) {
      const saved = localStorage.getItem('cartItems');
      this.cartItems = saved ? JSON.parse(saved) : [];
    }
  }

  private calculateTotals(): void {
    this.subtotal = this.cartItems.reduce(
      (sum, i) => sum + (i.price || i.perPieceRate || 0) * (i.quantity || 1),
      0,
    );

    this.shipping = 0;
    this.total = this.subtotal + this.shipping;
  }

  private loadAddresses(): void {
    if (!this.userId) return;

    this.checkoutService.getAddressByUserId(this.userId).subscribe({
      next: (res: any) => {
        this.addresses = res.data?.am_customer_shipping_addresses || [];

        if (this.addresses.length) {
          this.selectedAddress = this.addresses[0];
          this.selectedAddressId = this.selectedAddress.address_id;
          this.cdr.detectChanges();
        }
      },
    });
  }

  private loadPayPalSDK(): Promise<void> {
    return new Promise((resolve, reject) => {
      // Check if SDK is already loaded (from index.html or previous load)
      if (typeof paypal !== 'undefined' && paypal.Buttons) {
        this.paypalSDKLoaded = true;
        resolve();
        return;
      }

      // Check if script is already in DOM (from index.html)
      const existingScript = document.querySelector('script[src*="paypal.com/sdk"]');
      if (existingScript) {
        // Wait for SDK to load
        const checkInterval = setInterval(() => {
          if (typeof paypal !== 'undefined' && paypal.Buttons) {
            clearInterval(checkInterval);
            this.paypalSDKLoaded = true;
            resolve();
          }
        }, 100);

        // Timeout after 10 seconds
        setTimeout(() => {
          clearInterval(checkInterval);
          if (!this.paypalSDKLoaded) {
            reject(new Error('PayPal SDK failed to load'));
          }
        }, 10000);
        return;
      }

      // Load PayPal SDK dynamically from backend
      this.checkoutService.getPayPalClientId().subscribe({
        next: (res: any) => {
          const clientId = res.clientId || res.client_id || res.data?.clientId;

          if (!clientId) {
            // Fallback: try to extract from existing script tag if available
            const fallbackScript = document.querySelector(
              'script[src*="paypal.com/sdk"]',
            ) as HTMLScriptElement;
            if (fallbackScript && fallbackScript.src) {
              const urlMatch = fallbackScript.src.match(/client-id=([^&]+)/);
              if (urlMatch && urlMatch[1]) {
                // SDK already loading from index.html, just wait for it
                const checkInterval = setInterval(() => {
                  if (typeof paypal !== 'undefined' && paypal.Buttons) {
                    clearInterval(checkInterval);
                    this.paypalSDKLoaded = true;
                    resolve();
                  }
                }, 100);
                setTimeout(() => {
                  clearInterval(checkInterval);
                  if (!this.paypalSDKLoaded) {
                    reject(new Error('PayPal SDK failed to load'));
                  }
                }, 10000);
                return;
              }
            }
            reject(new Error('PayPal client ID not found'));
            return;
          }

          const script = document.createElement('script');
          script.src = `https://www.paypal.com/sdk/js?client-id=${clientId}&currency=USD`;
          script.async = true;
          script.onload = () => {
            this.paypalSDKLoaded = true;
            resolve();
          };
          script.onerror = () => {
            reject(new Error('Failed to load PayPal SDK'));
          };
          document.body.appendChild(script);
        },
        error: (error) => {
          // Fallback: check if SDK is already loaded from index.html
          const checkInterval = setInterval(() => {
            if (typeof paypal !== 'undefined' && paypal.Buttons) {
              clearInterval(checkInterval);
              this.paypalSDKLoaded = true;
              resolve();
            }
          }, 100);
          setTimeout(() => {
            clearInterval(checkInterval);
            if (!this.paypalSDKLoaded) {
              reject(new Error('PayPal SDK failed to load'));
            }
          }, 10000);
        },
      });
    });
  }

  private loadPayPalButton(): void {
    // Prevent duplicate renders
    if (this.paypalButtonRendered || !this.paypalSDKLoaded) {
      return;
    }

    // Clear container first
    const container = document.getElementById('paypal-button-container');
    if (container) {
      container.innerHTML = '';
    }

    try {
      this.paypalButtonInstance = paypal.Buttons({
        style: {
          layout: 'vertical',
          color: 'gold',
          shape: 'rect',
          label: 'paypal',
        },

        createOrder: async () => {
          // Ensure checkout exists before creating PayPal order
          if (!this.checkoutId) {
            try {
              await this.createCheckout();
            } catch (error: any) {
              throw new Error('Failed to create checkout. Please try again.');
            }
          }

          if (!this.checkoutId) {
            throw new Error('Checkout ID is required. Please try refreshing the page.');
          }

          // Verify checkout exists in backend before creating PayPal order
          // Backend will handle validation

          // Send checkoutId in PascalCase to match C# DTO
          const payload = {
            CheckoutId: this.checkoutId,
            SuccessUrl: `${window.location.origin}/order-success?checkoutId=${this.checkoutId}`,
            CancelUrl: `${window.location.origin}/checkout`,
            UserId: this.userId,
          };

          try {
            const res: any = await this.checkoutService.createPayPalOrder(payload).toPromise();

            // Handle different response structures
            const orderId = res?.orderId || res?.data?.orderId || res?.order_id || res?.data?.order_id;
            
            if (!orderId) {
              throw new Error('Failed to create PayPal order: No orderId in response');
            }

            return orderId;
          } catch (error: any) {

            // Extract detailed error message
            let errorMessage = 'Failed to create PayPal order. Please try again.';
            if (error?.error) {
              if (error.error.message) {
                errorMessage = error.error.message;

                // Check for specific backend errors
                if (error.error.message.includes('Value cannot be null')) {
                  errorMessage =
                    'Checkout data is incomplete. Please try creating a new checkout or contact support.';
                } else if (error.error.message.includes('Checkout not found')) {
                  errorMessage = 'Checkout not found. Please create a new checkout.';
                } else if (error.error.message.includes('Amount must be greater than zero')) {
                  errorMessage = 'Invalid order amount. Please refresh and try again.';
                }
              } else if (error.error.error) {
                errorMessage = error.error.error;
              } else if (error.error.errors) {
                // Format validation errors
                const validationErrors = Object.keys(error.error.errors)
                  .map((key) => `${key}: ${error.error.errors[key].join(', ')}`)
                  .join('\n');
                errorMessage = `Validation errors:\n${validationErrors}`;
              } else if (error.error.title) {
                errorMessage = error.error.title;
              } else if (typeof error.error === 'string') {
                errorMessage = error.error;
              }
            } else if (error?.message) {
              errorMessage = error.message;
            }

            Swal.fire({
              icon: 'error',
              title: 'Order Creation Failed',
              text: errorMessage,
              confirmButtonColor: '#f97316',
              footer: this.checkoutId ? `Checkout ID: ${this.checkoutId}` : 'No checkout ID',
            });
            throw error;
          }
        },

        onApprove: async (data: any, actions: any) => {
          this.isProcessingPayment = true;
          Swal.fire({
            title: 'Processing Payment...',
            text: 'Please wait while we process your payment.',
            allowOutsideClick: false,
            allowEscapeKey: false,
            showConfirmButton: false,
            didOpen: () => {
              Swal.showLoading();
            },
          });

          try {
            // PayPal returns orderID (capital ID) in the data object
            const orderId = data.orderID || data.orderId;
            
            if (!orderId) {
              throw new Error('PayPal order ID not found in approval data');
            }

            // Capture PayPal order
            const captureResult = await this.checkoutService.capturePayPalOrder(orderId).toPromise();
            
            // Update checkout payment status in database
            if (this.checkoutId) {
              try {
                const paymentData = {
                  payment_status: 'complete',  // This is critical - must be 'complete'
                  transaction_id: orderId,
                  card_brand: 'PayPal',
                  card_last4: '',
                  currency: 'USD',
                  pay_amount: this.total
                };
                
                // console.log('Updating checkout payment status:', {
                //   checkoutId: this.checkoutId,
                //   paymentData: paymentData
                // });
                
                const updateResult = await this.checkoutService.updateCheckout(this.checkoutId, paymentData).toPromise();
                
                // console.log('Checkout update result:', updateResult);
                
                // Verify the update was successful
                if (updateResult?.success === false && updateResult?.status === -2) {
                  // Checkout already paid - this is okay (idempotent)
                  // console.log('Checkout already marked as paid');
                } else if (updateResult?.success === false) {
                  console.warn('Checkout update may have failed:', updateResult);
                  // Don't block success - payment was captured
                } else {
                  // console.log('Checkout payment status updated successfully');
                }
                
                // Invoice is automatically created by the Update_chekout endpoint
                // The backend Update_chekout method calls AddInvoice internally
                // console.log('Invoice will be created automatically by Update_chekout endpoint');
              } catch (updateError: any) {
                // Don't block success. Webhook or capture endpoint may have already marked it paid.
                const backendMsg =
                  updateError?.error?.message ||
                  updateError?.error ||
                  updateError?.message ||
                  '';

                if (
                  typeof backendMsg === 'string' &&
                  backendMsg.toLowerCase().includes('already been paid')
                ) {
                  // Treat as success/idempotent update.
                  // console.log('Checkout already marked as paid (idempotent)');
                } else {
                  // Error updating checkout payment status
                  console.error('Error updating checkout:', updateError);
                }
              }
            }

            // Store checkout data in localStorage for fallback (like Stripe implementation)
            this.storeCheckoutDataForSuccessPage();

            // Notify rest of app (e.g., order history/header) that payment succeeded
            try {
              window.dispatchEvent(new CustomEvent('paymentCompleted', { detail: { checkoutId: this.checkoutId } }));
            } catch {}

            Swal.close();

            // Redirect — payment captured and checkout updated
            this.router.navigate(['/order-success'], {
              queryParams: {
                checkoutId: this.checkoutId,
                paymentMethod: 'paypal',
                orderId: orderId,
              },
            });
          } catch (error: any) {
            this.isProcessingPayment = false;
            Swal.close();

            // Extract detailed error message
            let errorMessage = 'Failed to capture payment. Please contact support if payment was deducted.';
            if (error?.error) {
              if (error.error.message) {
                errorMessage = error.error.message;
              } else if (error.error.error) {
                errorMessage = error.error.error;
              } else if (typeof error.error === 'string') {
                errorMessage = error.error;
              }
            } else if (error?.message) {
              errorMessage = error.message;
            }

            Swal.fire({
              icon: 'error',
              title: 'Payment Capture Failed',
              text: errorMessage,
              confirmButtonColor: '#f97316',
              footer: this.checkoutId ? `Checkout ID: ${this.checkoutId}` : 'No checkout ID',
            });
          }
        },

        onCancel: (data: any) => {
          this.isProcessingPayment = false;

          Swal.fire({
            icon: 'info',
            title: 'Payment Cancelled',
            text: 'You cancelled the PayPal payment. You can try again when ready.',
            confirmButtonColor: '#f97316',
            footer: this.checkoutId ? `Checkout ID: ${this.checkoutId}` : '',
          });
        },

        onError: (err: any) => {
          this.isProcessingPayment = false;

          // Suppress common PayPal SDK errors that are non-critical
          const errorMessage = err?.message || err?.details || '';
          if (errorMessage.includes('Target window is closed') || 
              errorMessage.includes('postrobot_method') ||
              errorMessage.includes('Script error')) {
            // These are harmless errors from PayPal SDK, don't show to user
            return;
          }

          let userErrorMessage = 'PayPal payment failed. Please try again.';
          if (err?.message && !errorMessage.includes('Target window')) {
            userErrorMessage = err.message;
          } else if (err?.details && !errorMessage.includes('Target window')) {
            userErrorMessage = err.details;
          }

          Swal.fire({
            icon: 'error',
            title: 'Payment Failed',
            text: userErrorMessage,
            confirmButtonColor: '#f97316',
            footer: this.checkoutId ? `Checkout ID: ${this.checkoutId}` : 'No checkout ID',
          });
        },
      });

      this.paypalButtonInstance
        .render('#paypal-button-container')
        .then(() => {
          this.paypalButtonRendered = true;
        })
        .catch((error: any) => {
          // Suppress PayPal SDK render errors that are non-critical
          const errorMessage = error?.message || error?.toString() || '';
          if (errorMessage.includes('Target window is closed') || 
              errorMessage.includes('postrobot_method') ||
              errorMessage.includes('Script error')) {
            // These are harmless errors, don't show to user
            return;
          }
          
          Swal.fire({
            icon: 'error',
            title: 'Payment Button Error',
            text: 'Failed to load PayPal button. Please refresh the page.',
            confirmButtonColor: '#f97316',
          });
        });
    } catch (error: any) {
      // Suppress PayPal SDK initialization errors that are non-critical
      const errorMessage = error?.message || error?.toString() || '';
      if (errorMessage.includes('Target window is closed') || 
          errorMessage.includes('postrobot_method') ||
          errorMessage.includes('Script error')) {
        // These are harmless errors, don't show to user
        return;
      }
      
      Swal.fire({
        icon: 'error',
        title: 'Payment Error',
        text: 'Failed to initialize PayPal. Please refresh the page.',
        confirmButtonColor: '#f97316',
      });
    }
  }

  onAddressChange(): void {
    this.selectedAddress =
      this.addresses.find((a) => a.address_id === this.selectedAddressId) || null;
  }

  onUserProfile(): void {
    this.router.navigate(['/user-profile']);
  }

  selectPayment(method: string): void {
    this.selectedPayment = method;

    // If PayPal is selected and SDK is loaded, render button
    if (method === 'paypal' && this.paypalSDKLoaded && !this.paypalButtonRendered) {
      setTimeout(() => {
        this.loadPayPalButton();
      }, 300);
    }
  }

  async completePurchase(): Promise<void> {
    if (!this.selectedAddressId) {
      Swal.fire({
        icon: 'warning',
        title: 'Missing Information',
        text: 'Please select shipping address',
        confirmButtonColor: '#f97316',
      });
      return;
    }

    if (!this.selectedPayment) {
      Swal.fire({
        icon: 'warning',
        title: 'Missing Information',
        text: 'Please select payment method',
        confirmButtonColor: '#f97316',
      });
      return;
    }

    if (!this.cartItems.length) {
      Swal.fire({
        icon: 'warning',
        title: 'Missing Information',
        text: 'Your cart is empty',
        confirmButtonColor: '#f97316',
      });
      return;
    }

    this.loadingCheckout = true;
    this.isProcessingPayment = true;

    try {
      if (!this.checkoutId) {
        await this.createCheckout();
      }

      this.finishCheckout();
    } catch {
      Swal.fire({
        icon: 'error',
        title: 'Checkout Failed',
        text: 'Something went wrong. Please try again.',
        confirmButtonColor: '#f97316',
      });
    }

    this.loadingCheckout = false;
    this.isProcessingPayment = false;
  }

  private createCheckout(): Promise<void> {
    return new Promise((resolve, reject) => {
      // Validate that address is selected
      if (!this.selectedAddressId) {
        Swal.fire({
          icon: 'warning',
          title: 'Address Required',
          text: 'Please select or add a shipping address before proceeding.',
          confirmButtonColor: '#f97316'
        });
        reject(new Error('No address selected'));
        return;
      }

      // Ensure userId is correct - re-check from localStorage if needed
      if (!this.userId) {
        const userStr = localStorage.getItem('user');
        if (userStr) {
          try {
            const user = JSON.parse(userStr);
            const userData = user?.data || user?.Data || user;
            this.userId = userData?.userId || userData?.id || userData?.user_id || 
                         user?.userId || user?.id || user?.user_id || '';
            if (userData !== user && userData) {
              this.user = userData;
            }
          } catch (e) {
            console.error('Error re-parsing user:', e);
          }
        }
      }

      if (!this.userId) {
        Swal.fire({
          icon: 'error',
          title: 'User Error',
          text: 'User ID not found. Please log in again.',
          confirmButtonColor: '#f97316'
        });
        reject(new Error('No userId available'));
        return;
      }

      const userIdForCheckout = this.userId;
      const addressIdForCheckout = this.selectedAddressId;
      
      // console.log('Creating checkout with:', {
      //   userId: userIdForCheckout,
      //   addressId: addressIdForCheckout,
      //   cartItemsCount: this.cartItems.length
      // });

      // CRITICAL: Always create a NEW checkout for a NEW payment.
      // Reusing an old checkoutId causes the backend to UPDATE (and possibly delete) previous checkoutlists.
      const createdAt = new Date().toISOString();

      // Get address for checkoutlist items
      let addressForItems = '';
      if (this.selectedAddress) {
        addressForItems = this.selectedAddress.address_1 || this.selectedAddress.Address || '';
      }

      const payload = {
        checkout_id: null,
        userId: userIdForCheckout,
        address_id: addressIdForCheckout,
        seller_id: this.cartItems[0]?.seller_id || '',
        im_Checkoutlists: this.cartItems.map((i) => {
          // Ensure we use the correct userId for each checkoutlist item
          const perPieceRate = i.price || i.perPieceRate || 0;
          const image = i.image || i.image_url || '';
          const title = i.title || i.name || '';
          const isDigital = (i.isdigital === 'T' || i.isdigital === true || i.isDigital === true) ? 'T' : 'F';
          
          // Always create new checkoutlist rows for a new checkout
          const checkoutlistId = '';

          return {
            checkoutlist_id: checkoutlistId,
            userId: userIdForCheckout, // CRITICAL: Use the same userId for all items
            product_id: i.product_id || i.id,
            seller_id: i.seller_id || '',
            checkout_id: '',
            price: perPieceRate * (i.quantity || 1),
            stock_quantity: i.quantity || 1,
            created_at: createdAt,
            address: addressForItems,
            digital_key: '',
            url: '',
            isdigital: isDigital,
            status: 'N',
            title: title,
            image_url: image,
            Each_qty_price: perPieceRate
          };
        })
      };

      this.checkoutService.postCheckout(payload).subscribe({
        next: (res: any) => {
          // Handle different response structures
          const checkoutId = res.data?.checkout_id || res.data?.checkoutId || res.checkout_id || res.checkoutId;
          
          if (!checkoutId) {
            reject(new Error('Checkout created but no checkout ID returned'));
            return;
          }

          // Verify the checkout was created with the correct userId
          const returnedUserId = res.data?.userId || res.data?.user_id || res.userId || res.user_id;
          if (returnedUserId && returnedUserId !== userIdForCheckout) {
            console.warn('WARNING: Checkout created with different userId!', {
              expected: userIdForCheckout,
              actual: returnedUserId,
              checkoutId: checkoutId
            });
            // Still proceed, but log the warning
          }

          // console.log('Checkout created successfully:', {
          //   checkoutId: checkoutId,
          //   userId: userIdForCheckout,
          //   returnedUserId: returnedUserId
          // });

          this.checkoutId = checkoutId;
          
          // Store checkout ID and checkoutlist IDs
          localStorage.setItem('checkoutId', checkoutId);
          
          const returnedLists = res.data?.im_Checkoutlists || [];
          if (returnedLists.length > 0) {
            let storedIds = JSON.parse(localStorage.getItem('checkout_ids') || '{}');
            returnedLists.forEach((item: any) => {
              storedIds[item.product_id] = item.checkoutlist_id;
            });
            localStorage.setItem('checkout_ids', JSON.stringify(storedIds));
          }

          resolve();
        },
        error: (error) => {
          let errorMessage = 'Failed to create checkout. Please try again.';
          
          if (error?.error?.message) {
            errorMessage = error.error.message;
          } else if (error?.error?.error) {
            errorMessage = error.error.error;
          } else if (typeof error?.error === 'string') {
            errorMessage = error.error;
          } else if (error?.message) {
            errorMessage = error.message;
          }
          
          Swal.fire({
            icon: 'error',
            title: 'Checkout Failed',
            text: errorMessage,
            confirmButtonColor: '#f97316',
          });
          
          reject(error);
        },
      });
    });
  }

  private finishCheckout(): void {
    this.storeCheckoutDataForSuccessPage();
    this.cartService.clearCart();

    this.router.navigate(['/order-success'], {
      queryParams: {
        checkoutId: this.checkoutId,
        paymentMethod: 'paypal',
      },
    });
  }

  private storeCheckoutDataForSuccessPage(): void {
    // Store checkout totals
    localStorage.setItem(
      'checkoutTotals',
      JSON.stringify({
        subtotal: this.subtotal,
        shipping: this.shipping,
        total: this.total,
      }),
    );

    // Store checkout payload (like Stripe implementation)
    const checkoutPayload = {
      checkout_id: this.checkoutId,
      checkoutId: this.checkoutId,
      subtotal: this.subtotal,
      shipping: this.shipping,
      total: this.total,
      products: this.cartItems,
      userId: this.userId,
    };
    localStorage.setItem('checkoutPayload', JSON.stringify(checkoutPayload));

    // Store cart items for order display
    localStorage.setItem('cartItems', JSON.stringify(this.cartItems));
  }
}
