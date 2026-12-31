import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import { ActivatedRoute } from '@angular/router';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-terms-of-service',
  standalone: true,
  imports: [CommonModule, Header, Footer],
  templateUrl: './terms-of-service.html',
  styleUrl: './terms-of-service.css',
})
export class TermsOfService implements OnInit {
  traccpCode: string = '';
  termsData: any = null;
  isLoading: boolean = true;

  constructor(
    private route: ActivatedRoute,
    private api: BackendapiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.traccpCode =
      this.route.snapshot.paramMap.get('traccp_code') || 'terms-of-service';

    this.api.gettraccp(this.traccpCode).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.termsData = res.data;
          // Process HTML to add classes for better styling
          if (this.termsData.traccp_description) {
            this.termsData.traccp_description = this.processHtmlContent(
              this.termsData.traccp_description
            );
          }
          this.isLoading = false;
          this.cdr.detectChanges();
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
    // Add class to paragraphs that start with numbers (section headings)
    // Handle both regular spaces and &nbsp; entities, and also handle HTML entities like &nbsp;
    // Match patterns like: <p>1. Services Provided</p> or <p>1.&nbsp;Services&nbsp;Provided</p>
    html = html.replace(
      /<p>(\d+\.\s*(?:&nbsp;|\s)+[^<]+)<\/p>/g,
      '<p class="section-heading">$1</p>'
    );
    // Also handle paragraphs with existing classes like ql-align-center
    html = html.replace(
      /<p class="([^"]+)">(\d+\.\s*(?:&nbsp;|\s)+[^<]+)<\/p>/g,
      '<p class="$1 section-heading">$2</p>'
    );
    return html;
  }
}
