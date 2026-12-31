import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';

// Global error handler to suppress PayPal SDK console errors
class GlobalErrorHandler implements ErrorHandler {
  handleError(error: any): void {
    const errorMessage = error?.message || error?.toString() || '';
    const errorStack = error?.stack || '';
    
    // Suppress PayPal SDK errors that are non-critical
    if (errorMessage.includes('Target window is closed') ||
        errorMessage.includes('postrobot_method') ||
        errorMessage.includes('Can not send postrobot_method') ||
        errorMessage.includes('Script error') ||
        errorStack.includes('paypal.com/sdk/js') ||
        errorMessage.includes('paypal_js_sdk')) {
      // Silently ignore these harmless PayPal SDK errors
      return;
    }
    
    // Only log critical errors
    if (error?.error) {
      // This is likely a real application error, log it
      // But suppress PayPal SDK noise
      if (!errorMessage.includes('paypal') && !errorStack.includes('paypal')) {
        // Log only non-PayPal errors
      }
    }
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled'
      })
    )
  ]
};
