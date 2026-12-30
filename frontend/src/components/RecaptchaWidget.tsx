"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    grecaptcha?: {
      render: (container: HTMLElement, options: Record<string, any>) => number;
      reset: (widgetId?: number) => void;
    };
    __tlRecaptchaCallbacks?: Array<() => void>;
    onTLRecaptchaLoad?: () => void;
  }
}

export function RecaptchaWidget({
  siteKey,
  onChange,
  resetSignal = 0,
}: {
  siteKey: string;
  onChange: (token: string | null) => void;
  resetSignal?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;

    function renderWidget() {
      if (!containerRef.current || !window.grecaptcha) return;
      if (widgetIdRef.current !== null) return;
      widgetIdRef.current = window.grecaptcha.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token: string) => onChange(token),
        "expired-callback": () => onChange(null),
        "error-callback": () => onChange(null),
      });
    }

    if (window.grecaptcha?.render) {
      renderWidget();
      return;
    }

    window.__tlRecaptchaCallbacks = window.__tlRecaptchaCallbacks || [];
    window.__tlRecaptchaCallbacks.push(renderWidget);
    window.onTLRecaptchaLoad = () => {
      (window.__tlRecaptchaCallbacks || []).forEach((fn) => fn());
      window.__tlRecaptchaCallbacks = [];
    };

    const existing = document.getElementById("tl-recaptcha-script");
    if (!existing) {
      const s = document.createElement("script");
      s.id = "tl-recaptcha-script";
      s.src = "https://www.google.com/recaptcha/api.js?onload=onTLRecaptchaLoad&render=explicit";
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
  }, [siteKey]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current !== null && window.grecaptcha?.reset) {
      window.grecaptcha.reset(widgetIdRef.current);
      onChange(null);
    }
  }, [resetSignal]);

  if (!siteKey) {
    return (
      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
        reCAPTCHA is required by the server, but <code>NEXT_PUBLIC_RECAPTCHA_SITE_KEY</code> is not set in <code>frontend/.env.local</code>.
      </div>
    );
  }

  return <div ref={containerRef} className="flex justify-center py-1" />;
}
