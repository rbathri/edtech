import type { Metadata, Viewport } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';
import { currentUserId } from '@/lib/session';
import { db } from '@/lib/db';
import { isAdmin } from '@/lib/admin';
import { logoutAction } from './actions';

export const metadata: Metadata = { title: 'Sets Ladder', description: 'Sets, Relations and Functions practice, from Class 6 to JEE.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const userId = await currentUserId(), signedIn = !!userId;
  const admin = userId ? await isAdmin(db(), userId).catch(() => false) : false;
  return (
    <html lang="en">
      <body>
        <header className="top">
          <a href="/">Sets Ladder</a>
          {signedIn && (
            <nav>
              <a href="/today">Today</a><a href="/plan">Plan</a><a href="/mocks">Mocks</a><a href="/report">Report</a>{admin && <a href="/admin">Team</a>}
              <form action={logoutAction}><button type="submit">Log out</button></form>
            </nav>
          )}
        </header>
        <main>{children}</main>
        <footer className="small mute" style={{ textAlign: 'center', padding: '0 16px 32px' }}><a href="/privacy">Privacy notice</a></footer>
      </body>
    </html>
  );
}
