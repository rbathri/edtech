import type { Metadata, Viewport } from 'next';
import './globals.css';
import { currentUserId } from '@/lib/session';
import { logoutAction } from './actions';

export const metadata: Metadata = { title: 'Sets Ladder', description: 'Sets, Relations and Functions practice, from Class 6 to JEE.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const signedIn = !!(await currentUserId());
  return (
    <html lang="en">
      <body>
        <header className="top">
          <a href="/">Sets Ladder</a>
          {signedIn && (
            <nav>
              <a href="/today">Today</a><a href="/plan">Plan</a><a href="/mocks">Mocks</a><a href="/report">Report</a>
              <form action={logoutAction}><button type="submit">Log out</button></form>
            </nav>
          )}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
