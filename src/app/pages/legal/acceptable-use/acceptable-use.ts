import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import { ActivatedRoute } from '@angular/router';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-acceptable-use',
  standalone: true,
  imports: [CommonModule, Header, Footer],
  templateUrl: './acceptable-use.html',
  styleUrl: './acceptable-use.css',
})
export class AcceptableUse implements OnInit {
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
      this.route.snapshot.paramMap.get('traccp_code') || 'acceptable-use';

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
          // Try alternative traccp_code if first one fails
          const altCode = 'acceptable-use-policy';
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
                this.isLoading = false;
                this.cdr.detectChanges();
              }
            },
            error: () => {
              this.isLoading = false;
              this.cdr.detectChanges();
            }
          });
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
