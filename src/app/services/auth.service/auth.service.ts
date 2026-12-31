import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private userSubject: BehaviorSubject<any | null>;

  constructor() {
    let savedUser: any = null;

    try {
      const userStr = localStorage.getItem('currentUser');

      if (userStr && userStr !== 'undefined' && userStr !== 'null') {
        try {
          savedUser = JSON.parse(userStr);

          if (savedUser && typeof savedUser !== 'object') {
            savedUser = null;
          }
        } catch (parseError) {
          savedUser = null;
        }
      }
    } catch (e) {
      savedUser = null;
    }

    this.userSubject = new BehaviorSubject<any | null>(savedUser);
  }

  get user$(): Observable<any | null> {
    return this.userSubject.asObservable();
  }

  get currentUser(): any | null {
    return this.userSubject.value;
  }

  get userId(): string | null {
    const user = this.currentUser;
    if (!user) {
      return null;
    }
    return user.userId || user.id || null;
  }

  get id(): string | null {
    return this.userId;
  }

  get isLoggedIn(): boolean {
    return this.currentUser !== null && this.userId !== null;
  }

  setUser(user: any, token: string) {
    try {
      if (user && typeof user === 'object') {
        this.userSubject.next(user);
        localStorage.setItem('currentUser', JSON.stringify(user));
        localStorage.setItem('token', token);
      } else {
        this.clearUser();
      }
    } catch (error) {
      this.clearUser();
    }
  }

  clearUser() {
    try {
      this.userSubject.next(null);
      localStorage.removeItem('currentUser');
      localStorage.removeItem('token');
    } catch (error) {
      this.userSubject.next(null);
    }
  }

  getUser(): any | null {
    return this.currentUser;
  }

  getToken(): string | null {
    try {
      return localStorage.getItem('token');
    } catch (error) {
      return null;
    }
  }
}