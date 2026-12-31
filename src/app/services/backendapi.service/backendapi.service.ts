import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { Subject } from 'rxjs';
import { tap } from 'rxjs';
import { environment } from '../../environment/environments/environments';

export interface ContactPayload {
  Name: string;  // Backend expects capital N
  email: string;
  subject: string;
  message: string;
}

export interface CheckoutPalyload {
  checkoutlist_id: string;
  userId: string;
  product_id: string;
  seller_id: string;
  price: number;
  stock_quantity: number;
  created_at: string;
  checkout_id: string;
  address: string;
  digital_key: string;
  url: string;
  isdigital: string;
  status: string;
}

export interface RegistrationPayload {
  firstName: string;
  lastName: string;
  fullName?: string;
  email: string;
  username: string;
  password: string;
  address: string;
  companyName?: string;
  phone?: string;
}

@Injectable({
  providedIn: 'root',
})
export class BackendapiService {
  apiUrl: string = environment.ApiUrl;

  private _refreshNeeded$ = new Subject<void>();

  get refreshNeeded$() {
    return this._refreshNeeded$;
  }

  constructor(
    private http: HttpClient,
    private routes: Router,
  ) {}

  postContactDetails(payload: ContactPayload): Observable<any> {
    return this.http.post(`${this.apiUrl}/Contactus/contact`, payload);
  }

  getProductList(): Observable<any> {
    return this.http.get(`${this.apiUrl}/Product/productlist`);
  }

  getCountryList(): Observable<any> {
    return this.http.get(`${this.apiUrl}/Seller/currency_list`);
  }

  postAddressByUserId(userId: string, payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/customer/add_address/${userId}`, payload);
  }

  getAddressByUserId(userId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/customer/customer_list/${userId}`);
  }

  postEditedAddressByAddressId(addressId: string, payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/customer/update_address/${addressId}`, payload);
  }

  getOrderHistoryByUserId(userId: string) {
    return this.http.get(`${this.apiUrl}/checkout/getcheckout/${userId}`);
  }

  postLogin(username: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/customer/login/${username}/${password}`, {});
  }

  postRegistration(payload: RegistrationPayload): Observable<any> {
    return this.http.post(`${this.apiUrl}/customer/create_customer`, payload);
  }

  postCheckout(payload: any) {
    return this.http.post(`${this.apiUrl}/checkout/checkout`, payload);
  }

  getProductById(product_id: string | number): Observable<any> {
    return this.http.get(`${this.apiUrl}/Product/product/${product_id}`);
  }

  getCustomerListById(userId: string | number): Observable<any> {
    return this.http.get(`${this.apiUrl}/customer/customer_list/${userId}`);
  }

  getCheckoutDetailsById(checkoutId: string): Observable<any> {
    // Try physical checkout first (most common)
    return this.http.get(`${this.apiUrl}/checkout/getchkout_checkout_id/${checkoutId}`);
  }

  getDigitalCheckoutDetailsById(checkoutId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/checkout/getchkout_Digitalcheckout_id/${checkoutId}`);
  }

  getProduct(): Observable<any> {
    return this.http.get(`${this.apiUrl}/Oonsoft/prodct_list_customer`);
  }

  gettraccp(traccp_code: any): Observable<any> {
    return this.http.get(`${this.apiUrl}/Traccp/getteaccpbycode/${traccp_code}`);
  }

  postResetPassword(email: string): Observable<any> {
    let headers = new HttpHeaders({
      accept: 'application/json',
    });

    return this.http.post(`${this.apiUrl}/customer/send_reset_password/${email}`, {}, { headers });
  }

  verifyPasswordToken(email: string, token: string): Observable<any> {
    const encodedEmail = encodeURIComponent(email); // URL-safe email

    return this.http.post(
      `${this.apiUrl}/customer/verify/${encodedEmail}`,
      {}, // empty body
      {
        headers: {
          Authorization: `Bearer ${token}`, // JWT in header
          accept: 'application/json',
        },
      },
    );
  }

  resetPassword(token: string, email: string, password: string) {
    const encodedEmail = encodeURIComponent(email);

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'x-password': password,
      accept: 'application/json',
    });

    return this.http.post(
      `${this.apiUrl}/customer/reset_password/${encodedEmail}`,
      {},
      { headers },
    );
  }

  completeCheckout(payload: any) {
    return this.http.post(`${this.apiUrl}/Seller/add_invoice`, payload);
  }

  updateCheckout(checkout_id: string, payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/checkout/update_chekout/${checkout_id}`, payload);
  }

  invoiceDetails(checkout_id: string): Observable<any> {
    return this.http
      .get(`${environment.ApiUrl}/Seller/get_invoice/${checkout_id}`)
      .pipe(tap(() => this._refreshNeeded$.next()));
  }

  getCategory(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/Category`);
  }


  createPayPalOrder(payload: any) {
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });
    return this.http.post(`${environment.ApiUrl}/paypal/create-order`, payload, { headers });
  }

  capturePayPalOrder(orderId: string) {
    return this.http.post(`${environment.ApiUrl}/paypal/capture-order/${orderId}`, {});
  }

  getPayPalClientId(): Observable<any> {
    return this.http.get(`${environment.ApiUrl}/paypal/client-id`);
  }

  // Add address method (alias for existing method, but with consistent naming)
  addAddress(userId: string, address: any): Observable<any> {
    return this.postAddressByUserId(userId, address);
  }

  // Upgrade guest to user
  upgradeGuestToUser(userId: string, userData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/customer/upgrade_guest/${userId}`, userData);
  }

}
