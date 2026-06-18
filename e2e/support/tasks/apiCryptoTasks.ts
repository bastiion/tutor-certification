/**
 * Node-side crypto for Cypress tasks — mirrors {@link SessionCredentialFixture} / PHP rules.
 */

import sodium from "libsodium-wrappers";
import QRCode from "qrcode";
import { writeFile } from "node:fs/promises";
import {
  base64urlEncode,
  boxSeal,
  deriveSessionSeed,
  keypairFromSeed,
  masterPublicFingerprintHex,
  ready,
  sessionEndorsementMessage,
  signDetached,
  base64urlDecode,
} from "@bastiion/crypto";

export interface MintSessionCredentialOpts {
  courseId?: string;
  validUntilUnix?: number;
  /**
   * Passed through as credential `tutor_email` — required server-side SessionCredential field.
   * Defaults to distinct `session-owner@example.test` (differs from typical `docker/php/dev.env` backup).
   */
  tutorEmail?: string;
  /**
   * Convenience: `validUntilUnix = floor(now/1000) + offset`.
   * Ignored when `validUntilUnix` is provided explicitly.
   */
  validUntilOffsetSeconds?: number;
  /** Optional course description (Markdown) — forwarded as `additional_text`. */
  additionalText?: string;
  /** Optional logo data URL — forwarded as `logo_base64`. */
  logoBase64?: string;
}

export interface MintSessionCredentialResult {
  credential: Record<string, unknown>;
  /** Base64 (standard) encoding of 64-byte Ed25519 master secret key (libsodium layout). */
  masterSecretKey64B64: string;
  /** Base64URL encoding of the 32-byte K_master seed (tutor KeyVault import). */
  masterSeedBase64Url: string;
}

export interface SignRevocationOpts {
  certId: string;
  revokedAt: string;
  masterSecretKey64B64: string;
}

export interface SignRevocationResult {
  signature: string;
}

function uint8ToStdBase64(u: Uint8Array): string {
  const chunk = 0x8000;
  let bin = "";
  for (let i = 0; i < u.length; i += chunk) {
    bin += String.fromCharCode(...u.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function stdBase64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function serverBoxPublicKeyFromEnv(): Uint8Array {
  const raw = process.env.SERVER_BOX_KEYPAIR_BASE64;
  if (raw === undefined || raw.trim() === "") {
    throw new Error("SERVER_BOX_KEYPAIR_BASE64 is required for mintSessionCredential");
  }
  const bin = base64urlDecode(raw.trim());
  if (bin.length !== 64) {
    throw new Error("SERVER_BOX_KEYPAIR_BASE64 must decode to 64 bytes");
  }
  return bin.subarray(32, 64);
}

/** @public Cypress task */
export async function mintSessionCredential(
  opts: MintSessionCredentialOpts = {},
): Promise<MintSessionCredentialResult> {
  await ready();
  await sodium.ready;

  const courseId =
    typeof opts.courseId === "string" && opts.courseId.trim() !== ""
      ? opts.courseId.trim()
      : crypto.randomUUID();

  let validUntilUnix: number;
  if (typeof opts.validUntilUnix === "number" && Number.isFinite(opts.validUntilUnix)) {
    validUntilUnix = Math.floor(opts.validUntilUnix);
  } else if (typeof opts.validUntilOffsetSeconds === "number" && Number.isFinite(opts.validUntilOffsetSeconds)) {
    validUntilUnix = Math.floor(Date.now() / 1000) + Math.floor(opts.validUntilOffsetSeconds);
  } else {
    validUntilUnix = Math.floor(Date.now() / 1000) + 86400 * 30;
  }

  const masterSeed = sodium.randombytes_buf(32);
  const masterKp = sodium.crypto_sign_seed_keypair(masterSeed);
  const masterPk = masterKp.publicKey;
  const masterSk = masterKp.privateKey;

  const courseSeed = await deriveSessionSeed({
    ikm: masterSeed,
    courseId,
    validUntilUnix,
  });
  const courseKp = await keypairFromSeed(courseSeed);

  const msg = sessionEndorsementMessage(courseId, validUntilUnix, courseKp.publicKey);
  const sig = await signDetached(msg, masterSk);

  const serverPk = serverBoxPublicKeyFromEnv();
  const enc = await boxSeal(courseKp.secretKey, serverPk);

  const tutorEmail =
    typeof opts.tutorEmail === "string" && opts.tutorEmail.trim() !== ""
      ? opts.tutorEmail.trim()
      : "session-owner@example.test";

  const credential: Record<string, unknown> = {
    course_id: courseId,
    valid_until: validUntilUnix,
    course_title: "E2E Kurs",
    course_date: "2026-05-11",
    institute_name: "Example Institute",
    tutor_email: tutorEmail,
    K_master_public: base64urlEncode(masterPk),
    K_course_public: base64urlEncode(courseKp.publicKey),
    K_master_public_fingerprint: masterPublicFingerprintHex(masterPk),
    session_sig: base64urlEncode(sig),
    K_course_private_enc: base64urlEncode(enc),
  };

  if (typeof opts.additionalText === "string" && opts.additionalText !== "") {
    credential.additional_text = opts.additionalText;
  }
  if (typeof opts.logoBase64 === "string" && opts.logoBase64 !== "") {
    credential.logo_base64 = opts.logoBase64;
  }

  return {
    credential,
    masterSecretKey64B64: uint8ToStdBase64(masterSk),
    masterSeedBase64Url: base64urlEncode(masterSeed),
  };
}

/** @public Cypress task */
export async function signRevocationDocument(
  opts: SignRevocationOpts,
): Promise<SignRevocationResult> {
  await ready();
  await sodium.ready;

  const sk = stdBase64ToUint8(opts.masterSecretKey64B64);
  if (sk.length !== sodium.crypto_sign_SECRETKEYBYTES) {
    throw new RangeError("master secret key must be 64 bytes (base64-decoded)");
  }

  const messageUtf8 = opts.certId + opts.revokedAt;
  const msg = new TextEncoder().encode(messageUtf8);
  const sig = sodium.crypto_sign_detached(msg, sk);

  return { signature: base64urlEncode(sig) };
}

export interface EnrollAsOpts {
  enrollUrl: string;
  apiOrigin: string;
  name: string;
}

export interface EnrollAsResult {
  certId: string;
  certJSON: string;
}

/** @public Cypress task — POST participant enrollment for a minted session. */
export async function enrollAs(opts: EnrollAsOpts): Promise<EnrollAsResult> {
  const parsed = new URL(opts.enrollUrl, opts.apiOrigin);
  const tokenMatch = parsed.pathname.match(/\/enroll\/(.+)$/);
  if (tokenMatch?.[1] === undefined) {
    throw new Error("enroll URL must contain /enroll/<token>");
  }
  const tokenOpaque = decodeURIComponent(tokenMatch[1]);
  const enrollApiUrl = new URL(
    `/api/enroll/${encodeURIComponent(tokenOpaque)}`,
    opts.apiOrigin,
  ).toString();
  const r = await fetch(enrollApiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ name: opts.name }),
  });
  const raw = await r.text();
  if (!r.ok) {
    throw new Error(`enroll failed HTTP ${r.status}: ${raw.slice(0, 500)}`);
  }
  const body = JSON.parse(raw) as { cert_id?: unknown };
  if (typeof body.cert_id !== "string") {
    throw new Error("enroll response missing cert_id");
  }
  return { certId: body.cert_id, certJSON: raw };
}

export interface WriteEnrollmentQrPngOpts {
  rawCertJson: string;
  outPath: string;
}

/** @public — base64url(UTF‑8(cert JSON)); used for `/verify/#cert=` and legacy raw QR payloads. */
export function qrCertPayload(opts: { rawCertJson: string }): string {
  return base64urlEncode(new TextEncoder().encode(opts.rawCertJson));
}

/** @public Cypress task — PNG of the Stage-4 QR payload (base64url UTF-8 cert body). */
export async function writeEnrollmentQrPng(opts: WriteEnrollmentQrPngOpts): Promise<void> {
  const payload = qrCertPayload({ rawCertJson: opts.rawCertJson });
  const buf = await QRCode.toBuffer(payload, {
    type: "png",
    width: 600,
    margin: 2,
    errorCorrectionLevel: "L",
  });
  await writeFile(opts.outPath, buf);
}
