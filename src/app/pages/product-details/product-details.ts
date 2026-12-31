import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Header } from '../../shared-components/header/header';
import { Footer } from '../../shared-components/footer/footer';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { CartService } from '../../services/cart.service/cart.service';
import { environment } from '../../environment/environments/environments';

@Component({
  selector: 'app-product-details',
  imports: [Header, Footer, CommonModule],
  templateUrl: './product-details.html',
  styleUrl: './product-details.css',
})
export class ProductDetails implements OnInit {
  product: any = null;
  loading: boolean = true;
  imageBaseUrl = environment.image;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private backendApi: BackendapiService,
    private cartService: CartService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    const productId = this.route.snapshot.paramMap.get('id');
    if (productId) {
      this.loadProduct(productId);
    } else {
      this.loading = false;
    }
  }

  loadProduct(productId: string) {
    this.loading = true;
    this.backendApi.getProductById(productId).subscribe({
      next: (res: any) => {
        if (res && res.success && res.data) {
          this.product = res.data;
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

  addToCart() {
    if (!this.product) return;
    this.cartService.addToCart(this.product);
  }

  onCart() {
    this.router.navigate(['/cart']);
  }

  goToShop() {
    this.router.navigate(['/shop']);
  }

  getImageUrl(): string {
    if (!this.product) return '';
    const image = this.product.im_ProductImages?.[0]?.image_url || this.product.image_url || this.product.image || '';
    if (!image) return 'https://via.placeholder.com/500';
    if (image.startsWith('http://') || image.startsWith('https://')) {
      return image;
    }
    return this.imageBaseUrl + image;
  }
}
