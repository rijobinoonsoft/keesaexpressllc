import { Component, OnInit, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Header } from '../../shared-components/header/header';
import { Footer } from '../../shared-components/footer/footer';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { AddAddress } from '../../models/add-address/add-address';
import { EditAddress } from '../../models/edit-address/edit-address';
import { environment } from '../../environment/environments/environments';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import jsPDF from 'jspdf';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, Header, Footer, AddAddress, EditAddress],
  templateUrl: './user-profile.html',
  styleUrl: './user-profile.css',
})
export class UserProfile implements OnInit, OnDestroy {
  user: any = null;
  userData: any = null;
  userAddress: any[] = [];
  OrderHistory: any[] = [];
  isLoading = true;
  showAddressModal = false;
  showEditAddressModal = false;
  selectedAddress: any = null;
  isAddressLoading = true;
  imageBaseUrl = environment.image;
  private routerSubscription?: Subscription;
  private paymentCompletedListener?: () => void;

  constructor(
    private router: Router,
    private backendApi: BackendapiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadUserData();
    
    // Listen for navigation events to refresh order history
    this.routerSubscription = this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => {
        // Refresh order history when navigating to this page
        if (this.router.url === '/user-profile') {
          this.loadUserData();
         
        }
      });
    
    // Listen for payment completed events
    this.paymentCompletedListener = () => {
      this.loadUserData();
    };
    window.addEventListener('paymentCompleted', this.paymentCompletedListener);
    window.addEventListener('userLoggedIn', this.paymentCompletedListener);
  }

  ngOnDestroy(): void {
    if (this.routerSubscription) {
      this.routerSubscription.unsubscribe();
    }
    if (this.paymentCompletedListener) {
      window.removeEventListener('paymentCompleted', this.paymentCompletedListener);
      window.removeEventListener('userLoggedIn', this.paymentCompletedListener);
    }
  }

  private loadUserData(): void {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const parsedUser = JSON.parse(userStr);
        // Handle nested structure if user data was stored from nested response
        const userData = parsedUser?.data || parsedUser?.Data || parsedUser;
        this.user = userData;
        this.userData = userData;
        
        // Try multiple userId fields - check in same order as checkout-success uses
        const userId = userData?.userId || userData?.id || userData?.user_id || userData?.customer_id ||
                       parsedUser?.userId || parsedUser?.id || parsedUser?.user_id || parsedUser?.customer_id;
        
        // console.log('User profile - loaded user data:', {
        //   userId: userId,
        //   user: this.user,
        //   isGuest: localStorage.getItem('isGuest') === 'true'
        // });
        
        if (userId) {
          this.loadAddress(userId);
          this.getOrderHistory(userId);
        } else {
          console.error('No userId found in user data');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      } catch (e) {
        console.error('Error parsing user data:', e);
        this.router.navigate(['/']);
      }
    } else {
      this.router.navigate(['/']);
    }
  }

  loadAddress(userId: string) {
    this.isAddressLoading = true;
    this.backendApi.getAddressByUserId(userId).subscribe({
      next: (res: any) => {
        this.userAddress = res?.data?.am_customer_shipping_addresses || res?.data?.address;
        this.isAddressLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isAddressLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  getOrderHistory(userId: string) {
    if (!userId) {
      this.isLoading = false;
      this.OrderHistory = [];
      this.cdr.detectChanges();
      return;
    }
    
    this.isLoading = true;
    
    // console.log('Fetching order history for userId:', userId);
    
    this.backendApi.getOrderHistoryByUserId(userId).subscribe({
      next: (res: any) => {
        // Log response for debugging
        // console.log('Order history response for userId', userId, ':', res);
        
        // Handle nested response structure: res.value.data (similar to guest signup)
        const responseValue = res?.value || res;
        
        // Handle different response structures
        let ordersList = [];
        
        // Check nested structure first (res.value.data)
        if (responseValue?.data && Array.isArray(responseValue.data)) {
          ordersList = responseValue.data;
        } else if (responseValue?.Data && Array.isArray(responseValue.Data)) {
          ordersList = responseValue.Data;
        }
        // getcheckout endpoint returns direct array or ServiceResult with data array
        else if (Array.isArray(res)) {
          ordersList = res;
        } else if (Array.isArray(responseValue)) {
          ordersList = responseValue;
        } else if (res?.success && res?.data && Array.isArray(res.data)) {
          ordersList = res.data;
        } else if (res?.data && Array.isArray(res.data)) {
          ordersList = res.data;
        } else if (responseValue?.success && responseValue?.data && Array.isArray(responseValue.data)) {
          ordersList = responseValue.data;
        } else if (responseValue?.data && Array.isArray(responseValue.data)) {
          ordersList = responseValue.data;
        } else if (res?.success && res?.data && !Array.isArray(res.data)) {
          // Single order wrapped in ServiceResult
          ordersList = [res.data];
        } else if (res?.data && !Array.isArray(res.data)) {
          // Single order object
          ordersList = [res.data];
        } else if (responseValue?.data && !Array.isArray(responseValue.data)) {
          // Single order in nested structure
          ordersList = [responseValue.data];
        } else {
          ordersList = [];
        }
        
        // console.log('Extracted orders list:', ordersList);

        // Filter to only show paid orders (payment_status = "T")
        // Also handle the case where checkouts might be in a simplified format
        const paidOrders = ordersList.filter((order: any) => {
          // Check if this is a simplified checkout object or full checkout object
          if (order.payment_status !== undefined) {
            return order.payment_status === 'T';
          }
          // If no payment_status field, assume it's a paid order (for backward compatibility)
          return true;
        });

        // Process orders and ensure im_Checkoutlists have images
        this.OrderHistory = paidOrders.map((order: any) => {
          // Handle different order structures:
          // 1. Full checkout object with im_Checkoutlists
          // 2. Simplified checkout object from getcheckout-all endpoint
          
          // Get date from order
          const rawDate = order.created_at || order.created_date || order.date || 
            (order.im_Checkoutlists && order.im_Checkoutlists.length > 0 
              ? order.im_Checkoutlists[0].created_at 
              : null);
          const parsedDate = rawDate ? new Date(rawDate) : new Date();
          
          // Calculate total items and price
          let totalItems = 0;
          let totalPrice = 0;
          
          // Ensure im_Checkoutlists exists and has proper image URLs
          let checkoutlists = order.im_Checkoutlists || [];
          
          // If checkoutlists exist, ensure each item has image
          if (checkoutlists.length > 0) {
            checkoutlists = checkoutlists.map((item: any) => {
              // Ensure image_url is properly set
              const imageUrl = item.image_url || item.image || item.Image || item.ImageUrl || '';
              return {
                ...item,
                image_url: imageUrl,
                image: imageUrl
              };
            });
            
            // Full checkout object with checkoutlists
            totalItems = checkoutlists.reduce((sum: number, item: any) =>
              sum + (item.stock_quantity || 0), 0);
            totalPrice = order.price || checkoutlists.reduce((sum: number, item: any) =>
              sum + ((item.price || item.Each_qty_price || 0) * (item.stock_quantity || 0)), 0);
          } else {
            // Simplified checkout object from getcheckout-all
            totalItems = order.stock_quantity || order.item_count || 0;
            totalPrice = order.price || 0;
          }
          
          const processedOrder = {
            ...order,
            im_Checkoutlists: checkoutlists, // Ensure checkoutlists with images
            totalItems,
            totalPrice,
            orderDate: parsedDate,
            // Ensure checkout_id is available
            checkout_id: order.checkout_id || order.checkoutId || order.id,
          };
          
          return processedOrder;
        });
        
        this.isLoading = false;
        
        // Use setTimeout to avoid change detection errors
        setTimeout(() => {
          this.cdr.detectChanges();
        }, 0);
      },
      error: (err) => {
        this.isLoading = false;
        this.OrderHistory = [];
        console.error('Order history error:', err);
        this.cdr.detectChanges();
      }
    });
  }

  getTotalItems(order: any): number {
    if (order.totalItems !== undefined) return order.totalItems;
    if (order.im_Checkoutlists) {
      return order.im_Checkoutlists.reduce((sum: number, item: any) =>
        sum + (item.stock_quantity || 0), 0);
    }
    return order.stock_quantity || 0;
  }

  getTotalPrice(order: any): number {
    if (order.totalPrice !== undefined) return order.totalPrice;
    if (order.price) return order.price;
    if (order.im_Checkoutlists) {
      return order.im_Checkoutlists.reduce((sum: number, item: any) =>
        sum + ((item.price || 0) * (item.stock_quantity || 0)), 0);
    }
    return 0;
  }

  getOrderDate(order: any): Date {
    return order.orderDate instanceof Date
      ? order.orderDate
      : new Date(order.orderDate || order.created_at || new Date());
  }

  onShop() {
    this.router.navigate(['/shop']);
  }

  openAddressModal() {
    this.showAddressModal = true;
  }

  closeAddressModal() {
    this.showAddressModal = false;
    const userId = this.user?.id || this.user?.userId || this.user?.user_id;
    if (userId) {
      this.loadAddress(userId);
    }
  }

  openEditAddressModal(address: any) {
    this.selectedAddress = address;
    this.showEditAddressModal = true;
  }

  closeEditAddressModal() {
    this.showEditAddressModal = false;
    this.selectedAddress = null;
    const userId = this.user?.id || this.user?.userId || this.user?.user_id;
    if (userId) {
      this.loadAddress(userId);
    }
  }

  onAddressSaved(addressData: any) {
    if (addressData) this.userAddress.unshift(addressData);
    this.closeAddressModal();
  }

  onAddressUpdated(updatedAddress: any) {
    const index = this.userAddress.findIndex(
      addr => addr.address_id === updatedAddress.address_id
    );
    if (index !== -1) this.userAddress[index] = updatedAddress;
    this.closeEditAddressModal();
  }

  downloadInvoice(order: any) {
    if (!order) {
      alert("Order details are missing. Please try again.");
      return;
    }

    try {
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
      doc.text(`#${order.checkout_id || order.invoice_no || 'N/A'}`, 70, yPosition);

      yPosition += 7;
      doc.setFont('helvetica', 'bold');
      doc.text('Invoice Date:', 20, yPosition);
      doc.setFont('helvetica', 'normal');
      const orderDate = this.getOrderDate(order);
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
      const user = this.userData || {};
      doc.text(user.fullName || user.firstName || 'Customer', 20, yPosition);
      yPosition += 6;
      doc.text(user.email || '', 20, yPosition);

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

      if (order.im_Checkoutlists && order.im_Checkoutlists.length > 0) {
        order.im_Checkoutlists.forEach((product: any, index: number) => {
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

          if (index < order.im_Checkoutlists.length - 1) {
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

      const totalPrice = this.getTotalPrice(order);
      const totalItems = this.getTotalItems(order);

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

      const fileName = `invoice_${order.checkout_id || 'order'}_${new Date().getTime()}.pdf`;
      doc.save(fileName);

    } catch (error) {
      alert('Failed to generate invoice. Please try again.');
    }
  }

  getImageUrl(imageUrl: string): string {
    if (!imageUrl) return 'https://via.placeholder.com/100';
    if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      return imageUrl;
    }
    return this.imageBaseUrl + imageUrl;
  }

}
