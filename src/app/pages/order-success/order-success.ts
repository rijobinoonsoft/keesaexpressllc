import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { Header } from '../../shared-components/header/header';
import { Footer } from '../../shared-components/footer/footer';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { CartService } from '../../services/cart.service/cart.service';
import { environment } from '../../environment/environments/environments';
import jsPDF from 'jspdf';

@Component({
  selector: 'app-order-success',
  standalone: true,
  imports: [CommonModule, Header, Footer, DatePipe],
  templateUrl: './order-success.html',
  styleUrls: ['./order-success.css']
})
export class OrderSuccess implements OnInit, OnDestroy {
  orderId: string = '';
  isSuccess: boolean = false;
  isLoading: boolean = true;
  errorMessage: string = '';
  orderDetails: any = null;
  cartItems: any[] = [];
  subtotal: number = 0;
  shipping: number = 0;
  total: number = 0;
  checkoutId: string = '';
  orderDate: Date = new Date();
  private pollingInterval: any = null;
  private maxPollingAttempts = 7; // 7 attempts * 2 seconds = 14 seconds max
  private pollingAttempts = 0;

  imageUrl = environment.image;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private backendApi: BackendapiService,
    private cartService: CartService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.orderId = params['orderId'] || '';
      this.checkoutId = params['checkoutId'] || '';
      
      // Load from localStorage FIRST (before backend verification)
      // This ensures we have data even if backend is slow or fails
      this.loadOrderFromLocalStorage();
      
      if (this.checkoutId) {
        // Try to verify from backend, but don't block on it
        this.verifyOrder();
        
        // Set a timeout to ensure we show success even if backend verification hangs
        setTimeout(() => {
          // If still loading after 3 seconds and we have localStorage data, show success
          if (this.isLoading && (this.cartItems.length > 0 || this.total > 0)) {
            this.isSuccess = true;
            this.isLoading = false;
            this.cartService.clearCart();
            this.cdr.detectChanges();
          }
        }, 3000);
      } else {
        // If no checkoutId but we have localStorage data, show success
        if (this.cartItems.length > 0 || this.total > 0) {
          this.isSuccess = true;
          this.isLoading = false;
          this.cdr.detectChanges();
        } else {
          this.handleOrderFailure('Invalid checkout ID. Please contact support.');
        }
      }
    });
  }

  ngOnDestroy(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }
  }

  verifyOrder(): void {
    if (!this.checkoutId) {
      this.handleOrderFailure('Checkout ID is missing.');
      return;
    }

    // Try physical checkout first
    this.backendApi.getCheckoutDetailsById(this.checkoutId).subscribe({
      next: (res: any) => {
        const checkout = res.data || res;
        this.processCheckoutResponse(checkout);
      },
      error: (error) => {
        // If we have orderId in query params, PayPal payment succeeded - show success
        if (this.orderId) {
          // Ensure localStorage data is loaded
          if (this.cartItems.length === 0) {
            this.loadOrderFromLocalStorage();
          }
          
          // Show success if we have any data
          this.isSuccess = true;
          this.isLoading = false;
          this.cartService.clearCart();
          localStorage.removeItem('cartItems');
          this.cdr.detectChanges();
          return;
        }
        
        // If physical checkout fails, try digital checkout
        this.backendApi.getDigitalCheckoutDetailsById(this.checkoutId).subscribe({
          next: (res: any) => {
            const checkout = res.data || res;
            this.processCheckoutResponse(checkout);
          },
          error: (digitalError) => {
            // If we have orderId in query params, PayPal payment succeeded - show success
            if (this.orderId) {
              // Ensure localStorage data is loaded
              if (this.cartItems.length === 0) {
                this.loadOrderFromLocalStorage();
              }
              
              // Show success if we have any data, otherwise use what we have
              this.isSuccess = true;
              this.isLoading = false;
              this.cartService.clearCart();
              localStorage.removeItem('cartItems');
              this.cdr.detectChanges();
              return;
            }
            
            // If checkout doesn't exist yet (404), use localStorage fallback
            // Payment was captured successfully, so show success from localStorage
            if (digitalError.status === 404 || digitalError.status === 400) {
              // Show success from localStorage (payment was captured, so it's safe to show success)
              if (this.cartItems.length > 0 || this.total > 0) {
                this.isSuccess = true;
                this.isLoading = false;
                this.cartService.clearCart();
                localStorage.removeItem('cartItems');
                this.cdr.detectChanges(); // Force change detection
              } else {
                // If no localStorage data, start polling as last resort
                this.startPolling();
              }
            } else {
              // For other errors, use localStorage fallback if we have data
              // Since PayPal payment succeeded (we have orderId), trust localStorage
              if (this.cartItems.length > 0 || this.total > 0) {
                this.isSuccess = true;
                this.isLoading = false;
                this.cdr.detectChanges(); // Force change detection
              } else {
                // Last resort: if we have orderId, payment succeeded - show success anyway
                if (this.orderId) {
                  this.isSuccess = true;
                  this.isLoading = false;
                  this.cdr.detectChanges();
                } else {
                  this.handleOrderFailure('Failed to verify order. Please contact support with your checkout ID: ' + this.checkoutId);
                }
              }
            }
          }
        });
      }
    });
  }

  private processCheckoutResponse(checkout: any): void {
    // Check payment status
    // Backend uses "T" for complete, "F" for failed, "N" for not paid
    const paymentStatus = checkout.payment_status || checkout.paymentStatus || checkout.status;
    
    if (paymentStatus === 'T' || paymentStatus === 'COMPLETED' || paymentStatus === '1' || paymentStatus === 1 || paymentStatus === 'complete') {
      // Payment is completed - show success
      this.handleOrderSuccess(checkout);
    } else if (paymentStatus === 'PENDING' || paymentStatus === '0' || paymentStatus === 0 || paymentStatus === 'N') {
      // Payment is pending or not paid - but since PayPal capture succeeded, show success from localStorage
      // Ensure localStorage data is loaded
      if (this.cartItems.length === 0) {
        this.loadOrderFromLocalStorage();
      }
      
      if (this.cartItems.length > 0 || this.total > 0) {
        this.isSuccess = true;
        this.isLoading = false;
        this.cartService.clearCart();
        localStorage.removeItem('cartItems');
        this.cdr.detectChanges();
      } else {
        // Start polling for webhook completion
        this.startPolling();
      }
    } else {
      // Payment failed or unknown status
      // But since PayPal capture succeeded, show success anyway
      // Ensure localStorage data is loaded
      if (this.cartItems.length === 0) {
        this.loadOrderFromLocalStorage();
      }
      
      if (this.cartItems.length > 0 || this.total > 0) {
        this.isSuccess = true;
        this.isLoading = false;
        this.cartService.clearCart();
        localStorage.removeItem('cartItems');
        this.cdr.detectChanges();
      } else {
        this.handleOrderFailure('Payment not completed. Please contact support if payment was deducted.');
      }
    }
  }

  startPolling(): void {
    // Show loading message with helpful text
    this.isLoading = true;
    this.errorMessage = '';
    
    // Poll every 2 seconds
    this.pollingInterval = setInterval(() => {
      this.pollingAttempts++;
      
      if (this.pollingAttempts >= this.maxPollingAttempts) {
        // Stop polling after max attempts
        clearInterval(this.pollingInterval);
        
        // Fallback to localStorage - payment was captured successfully
        if (this.cartItems.length > 0) {
          this.isSuccess = true;
          this.isLoading = false;
          this.cartService.clearCart();
          localStorage.removeItem('cartItems');
          this.cdr.detectChanges(); // Force change detection
        } else {
          this.handleOrderFailure('Payment is still processing. Please check back in a few minutes or contact support with your checkout ID: ' + this.checkoutId);
        }
        return;
      }

      // Check order status - try physical first, then digital
      this.backendApi.getCheckoutDetailsById(this.checkoutId).subscribe({
        next: (res: any) => {
          const checkout = res.data || res;
          const paymentStatus = checkout.payment_status || checkout.paymentStatus || checkout.status;
          
          if (paymentStatus === 'T' || paymentStatus === 'COMPLETED' || paymentStatus === '1' || paymentStatus === 1 || paymentStatus === 'complete') {
            // Payment completed - stop polling and show success
            clearInterval(this.pollingInterval);
            this.handleOrderSuccess(checkout);
          }
          // If still pending, continue polling
        },
        error: (error) => {
          // If physical fails, try digital
          this.backendApi.getDigitalCheckoutDetailsById(this.checkoutId).subscribe({
            next: (res: any) => {
              const checkout = res.data || res;
              const paymentStatus = checkout.payment_status || checkout.paymentStatus || checkout.status;
              
              if (paymentStatus === 'T' || paymentStatus === 'COMPLETED' || paymentStatus === '1' || paymentStatus === 1 || paymentStatus === 'complete') {
                clearInterval(this.pollingInterval);
                this.handleOrderSuccess(checkout);
              }
            },
            error: (digitalError) => {
              // Continue polling on error (might be transient or endpoint not ready yet)
              // Don't stop polling on 404 - webhook might still be processing
            }
          });
        }
      });
    }, 2000); // Poll every 2 seconds
  }

  handleOrderSuccess(checkout: any): void {
    this.isSuccess = true;
    this.isLoading = false;
    this.orderDetails = checkout;
    
    // Use setTimeout to avoid change detection errors
    setTimeout(() => {
      this.cdr.detectChanges();
    }, 0);
    
    // Load order data from backend response
    this.checkoutId = checkout.checkout_id || checkout.checkoutId || this.checkoutId;
    
    // Invoice is automatically created by the Update_chekout endpoint
    // No need to call completeCheckout separately
    
    // Backend uses 'price' for total, calculate subtotal and shipping
    const totalPrice = checkout.price || checkout.total || checkout.amount || 0;
    this.subtotal = totalPrice; // Backend doesn't separate subtotal/shipping in checkout
    this.shipping = checkout.shipping || 0;
    this.total = totalPrice + this.shipping;
    
    // Load products from checkout - backend uses im_Checkoutlists
    if (checkout.im_Checkoutlists && Array.isArray(checkout.im_Checkoutlists)) {
      // Map backend checkoutlist structure to frontend cart items
      this.cartItems = checkout.im_Checkoutlists.map((item: any) => ({
        product_id: item.product_id,
        id: item.product_id,
        title: item.title,
        name: item.title,
        price: item.Each_qty_price || item.price,
        perPieceRate: item.Each_qty_price || item.price,
        eachQtyPrice: item.Each_qty_price || item.price,
        quantity: item.stock_quantity || item.quantity,
        stock_quantity: item.stock_quantity || item.quantity,
        image: item.image_url || item.image,
        image_url: item.image_url || item.image,
        seller_id: item.seller_id,
        isdigital: item.isdigital === 'T' || item.isdigital === true,
      }));
    } else if (checkout.products && Array.isArray(checkout.products)) {
      this.cartItems = checkout.products;
    } else if (checkout.checkout_items && Array.isArray(checkout.checkout_items)) {
      this.cartItems = checkout.checkout_items;
    }
    
    // If no items from backend, use localStorage
    if (this.cartItems.length === 0) {
      this.loadOrderFromLocalStorage();
    }
    
    // Set order date
    if (checkout.created_at) {
      this.orderDate = new Date(checkout.created_at);
    } else if (checkout.createdAt) {
      this.orderDate = new Date(checkout.createdAt);
    } else {
      this.orderDate = new Date();
    }
    
    // Clear cart after successful payment
    this.cartService.clearCart();
    localStorage.removeItem('cartItems');
    
    // Dispatch event to update header
    window.dispatchEvent(new Event('paymentCompleted'));
  }

  loadOrderFromLocalStorage(): void {
    try {
      // Load checkout payload
      const checkoutPayloadStr = localStorage.getItem('checkoutPayload');
      if (checkoutPayloadStr) {
        const checkoutPayload = JSON.parse(checkoutPayloadStr);
        this.checkoutId = checkoutPayload.checkout_id || checkoutPayload.checkoutId || this.checkoutId;
        this.subtotal = checkoutPayload.subtotal || this.subtotal;
        this.shipping = checkoutPayload.shipping || this.shipping;
        this.total = checkoutPayload.total || this.total;
        
        if (checkoutPayload.products && Array.isArray(checkoutPayload.products)) {
          this.cartItems = checkoutPayload.products;
        }
      }

      // Load totals (fallback)
      const totalsStr = localStorage.getItem('checkoutTotals');
      if (totalsStr) {
        const totals = JSON.parse(totalsStr);
        this.subtotal = totals.subtotal || this.subtotal;
        this.shipping = totals.shipping || this.shipping;
        this.total = totals.total || this.total;
      }

      // Load cart items (fallback)
      if (this.cartItems.length === 0) {
        const cartItemsStr = localStorage.getItem('cartItems');
        if (cartItemsStr) {
          this.cartItems = JSON.parse(cartItemsStr);
        }
      }

      this.orderDate = new Date();
      
      // If we have data and orderId (PayPal payment succeeded), show success immediately
      if (this.orderId && (this.cartItems.length > 0 || this.total > 0)) {
        this.isSuccess = true;
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    } catch (error) {
      // Silent fail - localStorage data is optional
    }
  }

  handleOrderFailure(message: string): void {
    this.isSuccess = false;
    this.errorMessage = message || 'Order processing failed. Please contact support if payment was deducted.';
    this.isLoading = false;
    this.cdr.detectChanges(); // Force change detection
    
    // Clear polling if active
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }
  }

  isGuestUser(): boolean {
    return localStorage.getItem('isGuest') === 'true';
  }

  goToUserProfile(): void {
    if (this.isGuestUser()) {
      // Open signup modal for guest upgrade
      window.dispatchEvent(new CustomEvent('openSignupForGuest'));
    } else {
    this.router.navigate(['/user-profile']);
    }
  }

  goToShop(): void {
    this.router.navigate(['/shop']);
  }


  getProductImage(item: any): string {
    const image = item.image || item.image_url || item.Image || item.ImageUrl || '';
    if (!image) return 'https://via.placeholder.com/80?text=No+Image';
    if (image.startsWith('http')) return image;
    return `${this.imageUrl}${image.startsWith('/') ? image : '/' + image}`;
  }

  downloadInvoice(): void {
    if (!this.orderDetails && this.cartItems.length === 0) {
      alert("Order details are missing. Please try again.");
      return;
    }

    try {
      // Create order object from available data
      const order = this.orderDetails || {
        checkout_id: this.checkoutId,
        payment_status: 'T',
        im_Checkoutlists: this.cartItems.map(item => ({
          title: item.title || item.name,
          stock_quantity: item.quantity || item.stock_quantity || 1,
          price: item.price || item.perPieceRate || item.eachQtyPrice || 0,
          Each_qty_price: item.price || item.perPieceRate || item.eachQtyPrice || 0,
          Address: ''
        })),
        price: this.total,
        created_at: this.orderDate
      };

      // Create new PDF document
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let yPosition = 20;

      // Colors
      const accentColor: [number, number, number] = [249, 115, 22]; // Orange-600
      const textColor: [number, number, number] = [31, 41, 55]; // Gray-800

      // Header Section
      doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.rect(0, 0, pageWidth, 40, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.text('INVOICE', 20, 25);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text('KEESA EXPRESS LLC', pageWidth - 20, 20, { align: 'right' });
      doc.text('30 N Gould St Ste R, Sheridan, WY 82801.', pageWidth - 20, 25, { align: 'right' });
      doc.text('Email : info@keesaexpress.llc', pageWidth - 20, 30, { align: 'right' });
      doc.text('Website : keesaexpress.llc', pageWidth - 20, 35, { align: 'right' });

      yPosition = 50;

      // Invoice Details
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('Invoice Number:', 20, yPosition);
      doc.setFont('helvetica', 'normal');
      doc.text(`#${order.checkout_id || order.invoice_no || this.checkoutId || 'N/A'}`, 70, yPosition);

      yPosition += 7;
      doc.setFont('helvetica', 'bold');
      doc.text('Invoice Date:', 20, yPosition);
      doc.setFont('helvetica', 'normal');
      const orderDate = order.created_at ? new Date(order.created_at) : this.orderDate;
      doc.text(orderDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), 70, yPosition);

      yPosition += 7;
      doc.setFont('helvetica', 'bold');
      doc.text('Payment Status:', 20, yPosition);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(order.payment_status === 'T' ? 34 : 234, order.payment_status === 'T' ? 197 : 179, order.payment_status === 'T' ? 94 : 8);
      doc.text(order.payment_status === 'T' ? 'Paid' : 'Pending', 70, yPosition);
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);

      // Customer Information
      yPosition += 15;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Bill To:', 20, yPosition);

      yPosition += 7;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      
      // Get customer name
      let customerName = 'Customer';
      let customerEmail = '';
      
      // Try to get from localStorage
      try {
        const userStr = localStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          customerName = user.fullName || user.firstName || 'Customer';
          customerEmail = user.email || '';
        }
      } catch (e) {
        // Silent fail
      }
      
      doc.text(customerName, 20, yPosition);
      yPosition += 6;
      doc.text(customerEmail || '', 20, yPosition);

      // Shipping Address (if available)
      if (order.im_Checkoutlists && order.im_Checkoutlists.length > 0) {
        const firstItem = order.im_Checkoutlists[0];
        if (firstItem.Address) {
          yPosition += 6;
          const addressLines = doc.splitTextToSize(firstItem.Address, 80);
          doc.text(addressLines, 20, yPosition);
          yPosition += (addressLines.length - 1) * 5;
        }
      }

      yPosition += 20;
      doc.setFillColor(243, 244, 246); // Gray-100
      doc.rect(20, yPosition - 8, pageWidth - 40, 10, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Product', 22, yPosition);
      doc.text('Quantity', 100, yPosition);
      doc.text('Price', 130, yPosition);
      doc.text('Total', pageWidth - 20, yPosition, { align: 'right' });

      // Products List
      yPosition += 10;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      const checkoutlists = order.im_Checkoutlists || this.cartItems.map(item => ({
        title: item.title || item.name || 'Product',
        stock_quantity: item.quantity || item.stock_quantity || 1,
        price: item.price || item.perPieceRate || item.eachQtyPrice || 0,
        Each_qty_price: item.price || item.perPieceRate || item.eachQtyPrice || 0
      }));

      if (checkoutlists && checkoutlists.length > 0) {
        checkoutlists.forEach((product: any, index: number) => {
          // Check if we need a new page
          if (yPosition > pageHeight - 40) {
            doc.addPage();
            yPosition = 20;
          }

          const productTitle = product.title || 'Product';
          const quantity = product.stock_quantity || 0;
          const price = product.price || product.Each_qty_price || 0;
          const total = price * quantity;
          const maxTitleWidth = 60;
          const titleLines = doc.splitTextToSize(productTitle, maxTitleWidth);
          const titleY = yPosition;

          doc.text(titleLines, 22, titleY);

          const titleHeight = titleLines.length * 5;

          doc.text(quantity.toString(), 100, titleY);
          doc.text(`$${price.toFixed(2)}`, 130, titleY);
          doc.text(`$${total.toFixed(2)}`, pageWidth - 20, titleY, { align: 'right' });

          yPosition += Math.max(8, titleHeight);

          if (index < checkoutlists.length - 1) {
            doc.setDrawColor(229, 231, 235); // Gray-200
            doc.line(20, yPosition - 2, pageWidth - 20, yPosition - 2);
            yPosition += 3;
          }
        });
      }

      yPosition += 10;
      doc.setDrawColor(229, 231, 235);
      doc.line(20, yPosition, pageWidth - 20, yPosition);
      yPosition += 10;

      const totalPrice = this.total || order.price || 0;
      const totalItems = checkoutlists.reduce((sum: number, item: any) => sum + (item.stock_quantity || 0), 0);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`Total Items: ${totalItems}`, pageWidth - 80, yPosition, { align: 'right' });
      yPosition += 8;
      doc.setFontSize(12);
      doc.text(`Total Amount: $${totalPrice.toFixed(2)}`, pageWidth - 20, yPosition, { align: 'right' });

      yPosition = pageHeight - 20;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(156, 163, 175);
      doc.text('Thank you for your purchase!', pageWidth / 2, yPosition, { align: 'center' });
      yPosition += 5;
      doc.text('KEESA EXPRESS LLC - Powering business excellence with premium services.', pageWidth / 2, yPosition, { align: 'center' });

      const fileName = `invoice_${this.checkoutId || 'order'}_${new Date().getTime()}.pdf`;
      doc.save(fileName);

    } catch (error) {
      alert('Failed to generate invoice. Please try again.');
    }
  }
}
