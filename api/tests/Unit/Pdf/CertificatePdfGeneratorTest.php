<?php

declare(strict_types=1);

use App\Domain\Certificate;
use App\Pdf\CertificatePdfGenerator;

describe('CertificatePdfGenerator', function (): void {
    /**
     * @return array{id: non-empty-string, title: string, date: non-empty-string}
     */
    function sampleCourse(): array
    {
        return [
            'id' => '208f5b2e-4b2a-7000-9000-abcdef123456',
            'title' => 'E2E Kurs',
            'date' => '2026-05-11',
        ];
    }

    function sampleCert(string $description = ''): Certificate
    {
        return new Certificate(
            certId: '058f5b2e-4b2a-7000-9000-abcdef123456',
            schemaVersion: 1,
            issuedAt: '2026-05-11T12:00:00+00:00',
            course: sampleCourse(),
            participant: ['name' => 'Erika Musterfrau', 'email' => 'erika@example.test'],
            institute: ['name' => 'Example Institute', 'key_fingerprint' => str_repeat('a', 64)],
            kMasterPublicBase64Url: sodium_bin2base64(random_bytes(32), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING),
            kCoursePublicBase64Url: sodium_bin2base64(random_bytes(32), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING),
            sessionSigBase64Url: sodium_bin2base64(random_bytes(SODIUM_CRYPTO_SIGN_BYTES), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING),
            sessionValidUntilUnix: 2_000_000_000,
            certificateSigBase64Url: sodium_bin2base64(random_bytes(SODIUM_CRYPTO_SIGN_BYTES), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING),
            courseDescription: $description,
        );
    }

    test('generate returns PDF magic bytes with cert metadata and QR payload', function (): void {
        $gen = new CertificatePdfGenerator('http://localhost:7123');
        $cert = sampleCert("Zeile 1\n\nZeile 2");
        $pdf = $gen->generate($cert, '');

        expect($pdf)->toStartWith('%PDF-')
            ->and(strlen($pdf))->toBeGreaterThan(5000)
            ->and($pdf)->toContain($cert->certId);
    });

    test('buildVerifyQrUrl matches browser payload shape', function (): void {
        $cert = sampleCert();
        $url = CertificatePdfGenerator::buildVerifyQrUrl('http://localhost:7123', $cert->toResponseJson());
        expect($url)->toStartWith('http://localhost:7123/verify/#cert=');
    });

    test('generate accepts empty logo and multiline description', function (): void {
        $gen = new CertificatePdfGenerator('http://example.test');
        $logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        $pdf = $gen->generate(sampleCert("A\n\nB"), $logo);

        expect($pdf)->toStartWith('%PDF-');
    });
});
