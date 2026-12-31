import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import { ActivatedRoute } from '@angular/router';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-cancelling-billing',
  standalone: true,
  imports: [CommonModule, Header, Footer],
  templateUrl: './cancelling-billing.html',
  styleUrl: './cancelling-billing.css',
})
export class CancellingBilling implements OnInit {
  traccpCode: string = '';
  policyData: any = null;
  isLoading: boolean = true;

  constructor(
    private route: ActivatedRoute,
    private api: BackendapiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.traccpCode =
      this.route.snapshot.paramMap.get('traccp_code') || 'cancelling-billing';

    this.api.gettraccp(this.traccpCode).subscribe({
      next: (res) => {
        // Handle different response structures
        if (res?.success && res.data) {
          this.policyData = res.data;
          if (this.policyData.traccp_description) {
            this.policyData.traccp_description = this.processHtmlContent(
              this.policyData.traccp_description
            );
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        } else if (res && !res.success) {
          // Try alternative traccp_code variations if first one fails
          const altCodes = [
            'cancellation-billing',
            'cancellations-billing',
            'cancelling-and-billing',
            'cancellation-and-billing',
            'cancellations-and-billing',
            'cancelling-billing-policy'
          ];
          
          let attemptIndex = 0;
          const tryNextCode = () => {
            if (attemptIndex >= altCodes.length) {
              this.isLoading = false;
              this.cdr.detectChanges();
              return;
            }
            
            const altCode = altCodes[attemptIndex];
            this.api.gettraccp(altCode).subscribe({
              next: (altRes) => {
                if (altRes?.success && altRes.data) {
                  this.policyData = altRes.data;
                  if (this.policyData.traccp_description) {
                    this.policyData.traccp_description = this.processHtmlContent(
                      this.policyData.traccp_description
                    );
                  }
                  this.isLoading = false;
                  this.cdr.detectChanges();
                } else {
                  attemptIndex++;
                  tryNextCode();
                }
              },
              error: () => {
                attemptIndex++;
                tryNextCode();
              }
            });
          };
          
          tryNextCode();
        } else {
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private processHtmlContent(html: string): string {
    html = html.replace(
      /<p>(\d+\.\s*(?:&nbsp;|\s)+[^<]+)<\/p>/g,
      '<p class="section-heading">$1</p>'
    );
    html = html.replace(
      /<p class="([^"]+)">(\d+\.\s*(?:&nbsp;|\s)+[^<]+)<\/p>/g,
      '<p class="$1 section-heading">$2</p>'
    );
    return html;
  }
}
