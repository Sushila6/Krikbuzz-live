import { useEffect, useRef, useState } from "react";

// "Sign in with Google" using Google's own button. The client id is public, so it is fine in VITE_ settings.
// If VITE_GOOGLE_CLIENT_ID is not set, nothing is shown and the page works with email and password only.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

interface GsiApi {
  accounts: {
    id: {
      initialize: (cfg: { client_id: string; callback: (r: { credential?: string }) => void }) => void;
      renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
    };
  };
}
declare global {
  interface Window {
    google?: GsiApi;
  }
}

let loader: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google) return Promise.resolve();
  loader ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loader = null; // allow a retry later
      reject(new Error("Google script blocked"));
    };
    document.head.appendChild(s);
  });
  return loader;
}

export default function GoogleButton({
  onCredential,
  signup = false,
}: {
  onCredential: (credential: string) => void;
  signup?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onCredential);
  handler.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    loadGsi().then(
      () => {
        if (cancelled || !box.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (r) => {
            if (r.credential) handler.current(r.credential);
          },
        });
        box.current.innerHTML = "";
        window.google.accounts.id.renderButton(box.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: signup ? "signup_with" : "signin_with",
          width: Math.max(200, Math.min(380, box.current.offsetWidth || 320)),
        });
      },
      () => !cancelled && setFailed(true)
    );
    return () => {
      cancelled = true;
    };
  }, [signup]);

  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <div className="google-wrap">
      <div ref={box} className="google-btn" />
      {failed && <p className="muted small">Google sign-in could not load. Use your email and password below.</p>}
      <div className="or-line"><span>or use your email</span></div>
    </div>
  );
}
