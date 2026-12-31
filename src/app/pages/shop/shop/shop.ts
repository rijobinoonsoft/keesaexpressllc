import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';
import { CartService } from '../../../services/cart.service/cart.service';

@Component({
  selector: 'app-shop',
  imports: [CommonModule, FormsModule, Header, Footer],
  templateUrl: './shop.html',
  styleUrl: './shop.css',
})
export class Shop implements OnInit {
  products: any[] = [];
  filteredProducts: any[] = [];
  categories: { category_id: string; category_name: string }[] = [];
  selectedCategoryId: string | null = null;
  loading: boolean = true;

  constructor(
    private router: Router,
    private apiService: BackendapiService,
    private cartService: CartService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadCategories();
  }

  loadProducts() {
    this.loading = true;
    this.apiService.getProductList().subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.products = res.data;
          this.filteredProducts = [...this.products];
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadCategories() {
    this.apiService.getCategory().subscribe({
      next: (res: any) => {
        if (res && res.data) {
          this.categories = res.data;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        // Category load error
      }
    });
  }

  filterByCategory(cat: any) {
    this.selectedCategoryId = cat.category_id;
    this.applyFilters();
  }

  applyFilters() {
    this.filteredProducts = this.products.filter(p =>
      !this.selectedCategoryId ||
      p.category_id === this.selectedCategoryId
    );
  }

  resetFilter() {
    this.selectedCategoryId = null;
    this.filteredProducts = [...this.products];
  }

  selectAll() {
    this.selectedCategoryId = null;
    this.filteredProducts = [...this.products];
  }

  onProductContact(title: string) {
    this.router.navigate(['/contact-us'], { queryParams: { title } });
  }

  onAddToCart(product: any) {
    this.cartService.addToCart(product);
  }

  onProductDetails(product: any) {
    const productId = product.product_id || product.oonsoft_product_id || product.id;
    if (productId) {
      this.router.navigate(['/product-details', productId]);
    }
  }
}
