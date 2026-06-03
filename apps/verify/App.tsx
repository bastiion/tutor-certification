import { useEffect, useState, type ReactElement } from "react";
import { cryptoPackageStatus, ready, type PackageStatus } from "@bastiion/crypto";
import "./index.css";
import { AppVersionFooter } from "./src/components/AppVersionFooter.tsx";
import { rawCertificateJsonFromQrPayload } from "./src/lib/enrollmentQrPayload.ts";
import { VerifyById } from "./src/pages/VerifyById.tsx";
import { VerifyDrop } from "./src/pages/VerifyDrop.tsx";
import { useVerifyRoute } from "./src/useVerifyRoute.ts";

/**
 * Last JSON decoded from `#cert=` this module load. When the hash is already stripped
 * (e.g. React Strict Mode remount), we still return this so the drop view can bootstrap.
 */
let lastDecodedFromVerifyHash: string | null = null;

/** Read/consume `/verify/#cert=…` once; safe if an SSR pass ran with `window` undefined. */
function consumeVerifyHashBootstrap(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const h = window.location.hash.trim();
  if (!h.startsWith("#cert=")) {
    return lastDecodedFromVerifyHash;
  }

  const pathOnly = `${window.location.pathname}${window.location.search}`;
  try {
    const decoded = rawCertificateJsonFromQrPayload(h);
    window.history.replaceState(null, "", pathOnly);
    lastDecodedFromVerifyHash = decoded;
    return decoded;
  } catch {
    window.history.replaceState(null, "", pathOnly);
    return lastDecodedFromVerifyHash;
  }
}

export function App(): ReactElement {
  const route = useVerifyRoute();
  const [status, setStatus] = useState<PackageStatus | null>(null);
  const [bootstrapJson, setBootstrapJson] = useState<string | null>(() => consumeVerifyHashBootstrap());

  useEffect(() => {
    void ready().then(() => setStatus(cryptoPackageStatus()));
  }, []);

  useEffect(() => {
    const onNav = (): void => {
      setBootstrapJson(consumeVerifyHashBootstrap());
    };
    window.addEventListener("hashchange", onNav);
    window.addEventListener("popstate", onNav);
    return () => {
      window.removeEventListener("hashchange", onNav);
      window.removeEventListener("popstate", onNav);
    };
  }, []);

  const cryptoLine = status
    ? `@bastiion/crypto: ready (sodium ${status.sodiumVersion})`
    : "@bastiion/crypto: initialising…";

  let body: ReactElement;
  if (route.kind === "by-id") {
    body = <VerifyById certId={route.certId} />;
  } else {
    body = <VerifyDrop initialCertificateJson={bootstrapJson} />;
  }

  return (
    <div data-cy="verify-root" className="min-h-screen">
      {body}
      <footer className="no-print mx-auto max-w-xl space-y-1 px-8 pb-6 text-center text-xs text-stone-400">
        <AppVersionFooter />
        <p data-cy="crypto-package-status">{cryptoLine}</p>
      </footer>
    </div>
  );
}
