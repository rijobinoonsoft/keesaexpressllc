import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface CartItem {
  product_id: string;
  seller_id?: string;
  title?: string;
  name?: string;
  price?: number;
  perPieceRate: number;
  quantity: number;
  totalPrice: number;
  image?: string;
  image_url?: string;
  description?: string;
  brand?: string;
  model?: string;
  stock_quantity?: number;
  digital_key?: string;
  url?: string;
  isdigital?: string;
  [key: string]: any;
}

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private cartItems: CartItem[] = [];
  private cartSubject = new BehaviorSubject<CartItem[]>([]);
  public cart$: Observable<CartItem[]> = this.cartSubject.asObservable();

  constructor() {
    this.loadCartFromStorage();
  }

  private loadCartFromStorage() {
    const stored = localStorage.getItem('cart');
    if (stored) {
      try {
        this.cartItems = JSON.parse(stored);
        this.cartSubject.next([...this.cartItems]);
      } catch (e) {
        this.cartItems = [];
        this.cartSubject.next([]);
      }
    }
  }

  private saveCartToStorage() {
    localStorage.setItem('cart', JSON.stringify(this.cartItems));
    this.cartSubject.next([...this.cartItems]);
  }

  addToCart(product: any): void {
    const productId = product.product_id || product.oonsoft_product_id || product.id;
    
    if (!productId) {
      return;
    }

    const existingItem = this.cartItems.find(item => item.product_id === productId);

    if (existingItem) {
      existingItem.quantity += 1;
      existingItem.totalPrice = existingItem.perPieceRate * existingItem.quantity;
    } else {
      const price = product.price || product.perPieceRate || 0;
      const image = product.im_ProductImages?.[0]?.image_url || product.image_url || product.image || '';
      const title = product.title || product.name || 'Product';
      const sellerId = product.seller_id || product.sellerId || '';

      const newItem: CartItem = {
        product_id: productId,
        seller_id: sellerId,
        title: title,
        name: title,
        perPieceRate: price,
        price: price,
        quantity: 1,
        totalPrice: price,
        image: image,
        image_url: image,
        description: product.description || '',
        brand: product.brand || '',
        model: product.model || '',
        stock_quantity: product.stock_quantity || 0,
        digital_key: product.digital_key || product.digitalKey || '',
        url: product.url || '',
        isdigital: product.isdigital || product.isDigital || 'F',
        ...product
      };

      this.cartItems.push(newItem);
    }

    this.saveCartToStorage();
    
    // Show toast notification
    this.showToast('✅ Product added to cart!');
  }

  removeItem(productId: string): void {
    this.cartItems = this.cartItems.filter(item => item.product_id !== productId);
    this.saveCartToStorage();
  }

  increment(productId: string): void {
    const item = this.cartItems.find(i => i.product_id === productId);
    if (item) {
      item.quantity += 1;
      item.totalPrice = item.perPieceRate * item.quantity;
      this.saveCartToStorage();
    }
  }

  decrement(productId: string): void {
    const item = this.cartItems.find(i => i.product_id === productId);
    if (item && item.quantity > 1) {
      item.quantity -= 1;
      item.totalPrice = item.perPieceRate * item.quantity;
      this.saveCartToStorage();
    }
  }

  updateQuantity(productId: string, quantity: number): void {
    const item = this.cartItems.find(i => i.product_id === productId);
    if (item && quantity > 0) {
      item.quantity = quantity;
      item.totalPrice = item.perPieceRate * item.quantity;
      this.saveCartToStorage();
    }
  }

  getItems(): CartItem[] {
    return [...this.cartItems];
  }

  getSubtotal(): number {
    return this.cartItems.reduce((sum, item) => sum + item.totalPrice, 0);
  }

  clearCart(): void {
    this.cartItems = [];
    this.saveCartToStorage();
  }

  getCartCount(): number {
    return this.cartItems.length;
  }

  private showToast(message: string): void {
    const toast = document.createElement('div');
    toast.innerText = message;
    toast.className = 'fixed top-20 right-5 bg-green-600 text-white px-4 py-2 rounded-lg shadow-lg z-50 animate-fade-in';
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }
}
