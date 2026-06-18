<?php

declare(strict_types=1);

namespace App\Domain;

use OpenApi\Attributes as OA;

#[OA\Schema(
    schema: 'SessionCredential',
    required: [
        'course_id',
        'valid_until',
        'course_title',
        'course_date',
        'institute_name',
        'tutor_email',
        'K_master_public',
        'K_course_public',
        'K_master_public_fingerprint',
        'session_sig',
        'K_course_private_enc',
    ]
)]
final readonly class SessionCredential
{
    /** @param non-empty-string $courseId */
    public function __construct(
        #[OA\Property(example: '018f5b2e-4b2a-7000-9000-abcdef123456')]
        public string $courseId,
        public int $validUntilUnix,
        public string $courseTitle,
        public string $courseDate,
        public string $instituteName,
        #[OA\Property(description: 'Tutor:in delivery address for issuance / revocation mails (To:); env TUTOR_EMAIL is BCC backup when distinct.')]
        public string $tutorEmail,
        #[OA\Property(description: 'Ed25519 K_master_public, Base64URL no padding')]
        public string $kMasterPublicBase64Url,
        #[OA\Property(description: 'Ed25519 K_course_public, Base64URL no padding')]
        public string $kCoursePublicBase64Url,
        #[OA\Property(description: 'BLAKE2b-256 (libsodium generichash), lowercase hex of K_master_public raw bytes')]
        public string $kMasterPublicFingerprintHex,
        #[OA\Property(description: 'Detached Ed25519 signature (Base64URL)')]
        public string $sessionSigBase64Url,
        #[OA\Property(description: 'NaCl sealed box ciphertext (Base64URL)')]
        public string $kCoursePrivateEncBase64Url,
        #[OA\Property(description: 'Optional course description (Markdown from tutor editor).')]
        public string $additionalText = '',
        #[OA\Property(description: 'Optional institute logo as data URL or raw Base64.')]
        public string $logoBase64 = '',
    ) {}

    /** @param array<string, mixed> $data */
    public static function fromArray(array $data): self
    {
        $requiredKeys = [
            'course_id' => true,
            'valid_until' => true,
            'course_title' => true,
            'course_date' => true,
            'institute_name' => true,
            'tutor_email' => true,
            'K_master_public' => true,
            'K_course_public' => true,
            'K_master_public_fingerprint' => true,
            'session_sig' => true,
            'K_course_private_enc' => true,
        ];

        $optionalKeys = [
            'additional_text' => true,
            'logo_base64' => true,
        ];

        $allowedKeys = $requiredKeys + $optionalKeys;

        foreach (array_diff_key($data, $allowedKeys) as $k => $_) {
            throw new \InvalidArgumentException('Unexpected field in session credential: ' . (string) $k);
        }

        foreach (array_diff_key($requiredKeys, $data) as $k => $_) {
            throw new \InvalidArgumentException('Missing session credential field: ' . $k);
        }

        $courseId = $data['course_id'];
        if (! is_string($courseId) || trim($courseId, " \t\n\r") === '') {
            throw new \InvalidArgumentException('course_id must be non-empty string');
        }

        $validUntilRaw = $data['valid_until'] ?? null;
        if (! is_int($validUntilRaw) && ! is_float($validUntilRaw)) {
            throw new \InvalidArgumentException('valid_until must be a number');
        }

        $validUntilInt = (int) $validUntilRaw;
        if ($validUntilInt < 0 || (float) $validUntilInt !== (float) $validUntilRaw) {
            throw new \InvalidArgumentException('valid_until must be a non-negative integer');
        }

        foreach (['course_title', 'course_date', 'institute_name'] as $key) {
            $v = $data[$key] ?? null;
            if (! is_string($v)) {
                throw new \InvalidArgumentException($key . ' must be string');
            }
        }

        $tutorEmailRaw = $data['tutor_email'] ?? null;
        if (! is_string($tutorEmailRaw)) {
            throw new \InvalidArgumentException('tutor_email must be string');
        }

        $tutorMail = trim($tutorEmailRaw);
        self::ensureValidTutorEmail($tutorMail);

        foreach ([
            'K_master_public' => $data['K_master_public'] ?? null,
            'K_course_public' => $data['K_course_public'] ?? null,
            'session_sig' => $data['session_sig'] ?? null,
            'K_course_private_enc' => $data['K_course_private_enc'] ?? null,
        ] as $key => $v) {
            if (! is_string($v) || $v === '') {
                throw new \InvalidArgumentException($key . ' must be non-empty string');
            }
        }

        $fpRaw = $data['K_master_public_fingerprint'];
        if (! is_string($fpRaw)) {
            throw new \InvalidArgumentException('K_master_public_fingerprint must be string');
        }

        $fp = strtolower($fpRaw);
        if (! preg_match('/^[a-f0-9]{64}$/', $fp)) {
            throw new \InvalidArgumentException('K_master_public_fingerprint must be 64 hex chars');
        }

        $additionalText = self::optionalStringField($data, 'additional_text');
        $logoBase64 = self::optionalStringField($data, 'logo_base64');

        return new self(
            courseId: $courseId,
            validUntilUnix: $validUntilInt,
            courseTitle: (string) $data['course_title'],
            courseDate: (string) $data['course_date'],
            instituteName: (string) $data['institute_name'],
            tutorEmail: $tutorMail,
            kMasterPublicBase64Url: (string) $data['K_master_public'],
            kCoursePublicBase64Url: (string) $data['K_course_public'],
            kMasterPublicFingerprintHex: $fp,
            sessionSigBase64Url: (string) $data['session_sig'],
            kCoursePrivateEncBase64Url: (string) $data['K_course_private_enc'],
            additionalText: $additionalText,
            logoBase64: $logoBase64,
        );
    }

    /** @param array<string, mixed> $data */
    private static function optionalStringField(array $data, string $key): string
    {
        if (! array_key_exists($key, $data)) {
            return '';
        }

        $v = $data[$key];
        if (! is_string($v)) {
            throw new \InvalidArgumentException($key . ' must be string');
        }

        return $v;
    }

    private static function ensureValidTutorEmail(string $email): void
    {
        if ($email === '') {
            throw new \InvalidArgumentException('Bitte gültige E-Mail eingeben.');
        }

        if (! str_contains($email, '@')) {
            throw new \InvalidArgumentException('Bitte gültige E-Mail eingeben.');
        }

        if (strlen($email) > 254) {
            throw new \InvalidArgumentException('Die E-Adresse darf höchstens 254 Zeichen lang sein.');
        }
    }
}
