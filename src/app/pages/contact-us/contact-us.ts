import { Component, OnInit } from '@angular/core';
import { Header } from "../../shared-components/header/header";
import { Footer } from "../../shared-components/footer/footer";
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { BackendapiService } from '../../services/backendapi.service/backendapi.service';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-contact-us',
  standalone: true,
  imports: [Header, Footer, ReactiveFormsModule, CommonModule],
  templateUrl: './contact-us.html',
  styleUrl: './contact-us.css',
})
export class ContactUs implements OnInit {
 productTitle: string | null = null;
  contactForm!: FormGroup;
  isLoading = false;

  constructor(
    private fb: FormBuilder,
    private backendApi: BackendapiService,
    private route: ActivatedRoute
  ) { }

  ngOnInit(): void {
    this.contactForm = this.fb.group({
      fullName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      subject: ['', Validators.required],
      message: ['', Validators.required],
    });

    this.route.queryParams.subscribe(params => {
      this.productTitle = params['title'] || null;
    });
  }

  onSubmit(): void {
    if (this.contactForm.invalid) return;

    this.isLoading = true;

    // Backend expects Name (capital N), email, subject, message
    const payload = {
      Name: this.contactForm.value.fullName,  // Backend expects capital N
      email: this.contactForm.value.email,
      subject: this.contactForm.value.subject,
      message: this.contactForm.value.message,
    };

    // console.log('Submitting contact form:', payload);

    this.backendApi.postContactDetails(payload).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        // console.log('Contact form response:', res);
        
        // Handle nested response structure
        const responseValue = res?.value || res;
        const isSuccess = responseValue?.success === true || responseValue?.Success === true || 
                         responseValue?.status === 1 || responseValue?.Status === 1 ||
                         res?.success === true || res?.Success === true || 
                         res?.status === 1 || res?.Status === 1;
        
        if (isSuccess) {
          this.contactForm.reset();
          
          Swal.fire({
            icon: 'success',
            title: 'Message Sent!',
            text: 'Thank you for contacting us. We will get back to you soon.',
            confirmButtonColor: '#f97316',
            timer: 3000,
            showConfirmButton: true
          });
        } else {
          // Show error if not successful
          const errorMessage = responseValue?.message || responseValue?.Message || 
                              res?.message || res?.Message || 
                              'Failed to send message. Please try again.';
          
          Swal.fire({
            icon: 'error',
            title: 'Failed to Send',
            text: errorMessage,
            confirmButtonColor: '#f97316'
          });
        }
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Contact form error:', err);
        
        // Extract error message
        let errorMessage = 'Failed to send message. Please try again.';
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
          title: 'Error',
          text: errorMessage,
          confirmButtonColor: '#f97316'
        });
      },
    });
  }

}