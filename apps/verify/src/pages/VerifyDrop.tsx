import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import type { VerificationResult } from "../lib/verifier.ts";
import { verify } from "../lib/verifier.ts";
import {
  coerceVerifyClipboardOrQrText,
  rawCertificateJsonFromQrPayload,
} from "../lib/enrollmentQrPayload.ts";
import { readQrTextFromImageFile } from "../lib/qrImageScan.ts";
import {
  VERIFY_FILE_ACCEPT_ATTR,
  VERIFY_IMAGE_MAX_BYTES,
  VERIFY_JSON_MAX_BYTES,
  classifyVerifyFile,
} from "../lib/verifyInboundMime.ts";
import { VerificationVerdict } from "../VerificationVerdict.tsx";

export interface VerifyDropProps {
  /** Direct-open verifier via `/verify/#cert=…` (hash consumed in App; may arrive after mount). */
  initialCertificateJson?: string | null;
}

export function VerifyDrop(props: VerifyDropProps): ReactElement {
  const { initialCertificateJson = null } = props;
  const [raw, setRaw] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bootstrapAutoVerified = useRef<string | null>(null);

  const runVerify = useCallback((body: string) => {
    setError(null);
    setLoading(true);
    void verify({ kind: "json", raw: body, apiBaseUrl: "" })
      .then((r) => setResult(r))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (initialCertificateJson === null || initialCertificateJson.trim() === "") {
      return;
    }
    if (bootstrapAutoVerified.current === initialCertificateJson) {
      return;
    }
    bootstrapAutoVerified.current = initialCertificateJson;
    setRaw(initialCertificateJson);
    runVerify(initialCertificateJson);
  }, [initialCertificateJson, runVerify]);

  const onFile = useCallback(
    (file: File) => {
      void (async () => {
        const kind = classifyVerifyFile(file);
        if (kind === "unknown") {
          setError(
            "Dateityp nicht unterstützt. Erlaubt: JSON oder QR-Foto (PNG/JPEG/WebP). PDF-Unterstützung ist geplant.",
          );
          return;
        }
        if (kind === "json") {
          if (file.size > VERIFY_JSON_MAX_BYTES) {
            setError("Datei zu groß (maximal 64 KB).");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const text = typeof reader.result === "string" ? reader.result : "";
            setRaw(text);
            runVerify(text);
          };
          reader.readAsText(file, "UTF-8");
          return;
        }
        if (file.size > VERIFY_IMAGE_MAX_BYTES) {
          setError("Bild zu groß (maximal 10 MB).");
          return;
        }
        setError(null);
        try {
          const qr = await readQrTextFromImageFile(file);
          if (qr === null) {
            setError("Kein QR-Code im Bild erkannt.");
            return;
          }
          let text: string;
          try {
            text = rawCertificateJsonFromQrPayload(qr);
          } catch {
            setError("QR-Inhalt konnte nicht als Zertifikat gelesen werden.");
            return;
          }
          setRaw(text);
          runVerify(text);
        } catch {
          setError("Bild konnte nicht gelesen werden.");
        }
      })();
    },
    [runVerify],
  );

  return (
    <section className="mx-auto max-w-xl p-8" data-cy="verify-drop">
      <h1 className="text-xl font-semibold text-stone-900">Bescheinigung prüfen</h1>
      <p className="mt-3 text-sm text-stone-600">
        Legen Sie die Bescheinigungsdatei ab (JSON), ein Foto des Anmelde-QR-Codes (PNG/JPEG/WebP), oder fügen
        Sie den JSON-Inhalt ein. Es werden keine Daten an Dritte gesendet — nur eine Abfrage auf derselben Seite bei{" "}
        <code className="rounded bg-stone-200 px-1">/api/verify</code>.
      </p>

      <div
        className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-300 bg-white px-6 py-10 text-center text-sm text-stone-600 hover:border-sky-400"
        data-cy="drop-zone"
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) {
            onFile(f);
          }
        }}
      >
        <label className="cursor-pointer">
          <span className="font-medium text-sky-800">Datei auswählen</span>
          <input
            type="file"
            accept={VERIFY_FILE_ACCEPT_ATTR}
            className="sr-only"
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              if (f) {
                onFile(f);
              }
            }}
          />
        </label>
        <p className="mt-2 text-xs text-stone-500">oder hierher ziehen</p>
      </div>

      <div className="mt-6">
        <label className="block text-sm font-medium text-stone-800" htmlFor="verify-paste">
          JSON oder QR-Link einfügen
        </label>
        <textarea
          id="verify-paste"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={8}
          className="mt-2 w-full rounded-md border border-stone-300 p-3 font-mono text-sm text-stone-900 shadow-sm"
          spellCheck={false}
          data-cy="paste-area"
        />
        <button
          type="button"
          className="mt-3 rounded-md bg-sky-800 px-4 py-2 text-sm font-medium text-white hover:bg-sky-900"
          onClick={() => {
            try {
              const body = coerceVerifyClipboardOrQrText(raw);
              runVerify(body);
            } catch {
              setError("Eingegebener Text ist weder gültiges JSON noch ein gültiger QR-Inhalt.");
            }
          }}
          data-cy="paste-submit"
        >
          Prüfen
        </button>
      </div>

      {error ? (
        <p className="mt-4 text-sm text-red-700" data-cy="drop-error">
          {error}
        </p>
      ) : null}

      <div className="mt-8">
        <VerificationVerdict result={result} loading={loading} />
      </div>
    </section>
  );
}
