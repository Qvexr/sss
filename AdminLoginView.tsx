import { useState } from 'react';
import type { AdminSession } from './archiveTypes';
import { SittingBunny } from './BunnyDecor';

interface AdminLoginViewProps {
  session: AdminSession;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCancel: () => void;
}

export function AdminLoginView({
  session,
  onGoogleSignIn,
  onSignOut,
  onCancel,
}: AdminLoginViewProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in window was closed before completing.');
      } else if (msg.includes('popup-blocked')) {
        setError('Please allow pop-ups in your browser to sign in with Google.');
      } else {
        setError('Sign-in failed. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  if (session.authenticated && !session.isAuthorizedAdmin) {
    return (
      <main className="min-h-screen px-5 py-16 flex items-center justify-center">
        <div className="w-full max-w-sm bunny-shell p-2.5">
          <div className="bunny-inner p-7 text-center">
            <SittingBunny className="w-16 h-16 mx-auto mb-2" />
            <h1 className="font-display text-2xl font-semibold text-[#b45ec9]">not an admin</h1>
            <p className="mt-3 text-sm font-semibold text-[#6a569e] leading-relaxed">
              signed in as <span className="text-[#4a3775] break-all">{session.email}</span>, which does not have permission to edit this site.
            </p>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="mt-6 w-full py-2.5 px-4 text-sm font-semibold bunny-pill-solid"
            >
              sign out
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="mt-2.5 w-full py-2 px-4 text-sm font-semibold bunny-pill-plain"
            >
              ← back
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-5 py-16 flex items-center justify-center">
      <div className="w-full max-w-sm bunny-shell p-2.5">
        <div className="bunny-inner p-7 text-center">
          <SittingBunny className="w-16 h-16 mx-auto mb-2" />
          <h1 className="font-display text-2xl font-semibold text-[#b45ec9]">owner sign in</h1>
          <p className="mt-2 text-sm font-semibold text-[#6a569e] leading-relaxed">
            sign in with your Google account to upload photos from your phone, paste photo URLs, and customize your albums and vinyl playlist.
          </p>

          {error && (
            <p role="alert" className="mt-4 text-xs font-bold text-[#9b2c68] bg-[#ffeef5] border-2 border-[#e08bb6] rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleSignIn()}
            className="mt-6 w-full py-2.5 px-4 text-sm font-semibold bunny-pill-solid disabled:opacity-60"
          >
            {signingIn ? 'opening google sign-in...' : 'sign in with google'}
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="mt-2.5 w-full py-2 px-4 text-sm font-semibold bunny-pill-plain"
          >
            ← back
          </button>
        </div>
      </div>
    </main>
  );
}
