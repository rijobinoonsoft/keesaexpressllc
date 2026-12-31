import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Header } from "../../../shared-components/header/header";
import { Footer } from "../../../shared-components/footer/footer";
import { ActivatedRoute } from '@angular/router';
import { BackendapiService } from '../../../services/backendapi.service/backendapi.service';

@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  imports: [CommonModule, Header, Footer],
  templateUrl: './privacy-policy.html',
  styleUrl: './privacy-policy.css',
})
export class PrivacyPolicy implements OnInit {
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
      this.route.snapshot.paramMap.get('traccp_code') || 'privacy-policy';

    this.api.gettraccp(this.traccpCode).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.policyData = res.data;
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
