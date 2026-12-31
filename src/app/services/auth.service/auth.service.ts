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

  getProfileSession(): { user: any; userId: string } | null {
    const activeSession = this.toProfileSession(this.currentUser);
    if (activeSession) {
      return activeSession;
    }
    for (const key of ['currentUser', 'user']) {
      try {
        const storedUser = localStorage.getItem(key);
        const session = storedUser ? this.toProfileSession(JSON.parse(storedUser)) : null;
        if (session) {
          return session;
        }
      } catch {
        // A malformed storage entry can coexist with a valid session.
      }
    }
    return null;
  }

  private toProfileSession(savedUser: any): { user: any; userId: string } | null {
    const user = savedUser?.data || savedUser?.Data || savedUser;
    const userId = user?.userId || user?.id || user?.user_id || user?.customer_id ||
      savedUser?.userId || savedUser?.id || savedUser?.user_id || savedUser?.customer_id;
    return userId ? { user, userId } : null;
  }

  getToken(): string | null {
    try {
      return localStorage.getItem('token');
    } catch (error) {
      return null;
    }
  }
}
