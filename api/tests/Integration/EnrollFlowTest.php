<?php

declare(strict_types=1);

use App\Crypto\Signer;
use App\Env;
use App\Http\SlimApplicationFactory;
use Tests\Support\AppRequest;
use Tests\Support\MailpitHttpClient;
use Tests\Support\SessionCredentialFixture;

describe('Enroll mail integration', function (): void {
    test('session enroll issues certificate and tutor email arrives', function (): void {
        $apiBase = getenv('MAILPIT_API_BASE');
        expect($apiBase)->not->toBeFalse();
        $client = new MailpitHttpClient(is_string($apiBase) ? rtrim($apiBase, '/') : '');
        $client->deleteAllMessages();

        $sqlite = tempnam(sys_get_temp_dir(), 'api-enroll-');
        putenv('API_SQLITE_PATH=' . $sqlite);
        $_ENV['API_SQLITE_PATH'] = $sqlite;

        $apiRoot = dirname(__DIR__, 2);
        $app = SlimApplicationFactory::fromApiRoot($apiRoot);

        $signer = new Signer();
        $box = Env::base64UrlDecode('SERVER_BOX_KEYPAIR_BASE64');
        $bundle = SessionCredentialFixture::validArrayWithSecrets($signer, $box, '088f5b2e-4b2a-7000-9000-abcdef123456', time() + 7200);

        $tutorBearer = Env::string('TUTOR_API_TOKEN');

        $sess = AppRequest::dispatch($app, 'POST', '/api/sessions', [
            'Authorization' => ['Bearer ' . $tutorBearer],
        ], $bundle['credential']);

        expect($sess->getStatusCode())->toBe(200);
        $sessBody = json_decode((string) $sess->getBody(), true, flags: JSON_THROW_ON_ERROR);
        $path = parse_url((string) $sessBody['enroll_url'], PHP_URL_PATH);
        expect($path)->toBeString();
        $apiEnrollPath = preg_replace('#^/enroll/#', '/api/enroll/', (string) $path, 1);

        $enroll = AppRequest::dispatch($app, 'POST', $apiEnrollPath, [], ['name' => 'Bob Tester']);
        expect($enroll->getStatusCode())->toBe(200);
        $cert = json_decode((string) $enroll->getBody(), true, flags: JSON_THROW_ON_ERROR);
        expect($cert['cert_id'] ?? null)->toBeString();

        $found = false;
        for ($i = 0; $i < 60; ++$i) {
            $list = $client->listMessagesPayload();
            $messages = $list['messages'] ?? [];
            if (is_array($messages) && $messages !== []) {
                $first = $messages[0];
                if (is_array($first) && isset($first['ID']) && is_string($first['ID'])) {
                    $detail = $client->fetchMessagePayload($first['ID']);
                    $sub = $detail['Subject'] ?? '';
                    if (is_string($sub) && str_contains($sub, 'Neue Teilnahmebescheinigung ausgestellt')) {
                        $found = true;

                        break;
                    }
                }
            }

            usleep(100_000);
        }

        expect($found)->toBeTrue();
    })->skip(
        fn (): bool => getenv('MAILPIT_INTEGRATION') !== '1',
        'Set MAILPIT_INTEGRATION=1 and run with Mailpit (docker compose).',
    );

    test('enrollment emails PDF to tutor and participant when description and logo are set', function (): void {
        $apiBase = getenv('MAILPIT_API_BASE');
        expect($apiBase)->not->toBeFalse();
        $client = new MailpitHttpClient(is_string($apiBase) ? rtrim($apiBase, '/') : '');
        $client->deleteAllMessages();

        $sqlite = tempnam(sys_get_temp_dir(), 'api-enroll-pdf-');
        putenv('API_SQLITE_PATH=' . $sqlite);
        $_ENV['API_SQLITE_PATH'] = $sqlite;
        putenv('PUBLIC_BASE_URL=http://localhost:7123');
        $_ENV['PUBLIC_BASE_URL'] = 'http://localhost:7123';

        $apiRoot = dirname(__DIR__, 2);
        $app = SlimApplicationFactory::fromApiRoot($apiRoot);

        $signer = new Signer();
        $box = Env::base64UrlDecode('SERVER_BOX_KEYPAIR_BASE64');
        $bundle = SessionCredentialFixture::validArrayWithSecrets(
            $signer,
            $box,
            '0a8f5b2e-4b2a-7000-9000-abcdef123456',
            time() + 7200,
        );
        $bundle['credential']['additional_text'] = "Zeile 1\n\nZeile 2";
        $bundle['credential']['logo_base64'] = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

        $tutorBearer = Env::string('TUTOR_API_TOKEN');

        $sess = AppRequest::dispatch($app, 'POST', '/api/sessions', [
            'Authorization' => ['Bearer ' . $tutorBearer],
        ], $bundle['credential']);
        expect($sess->getStatusCode())->toBe(200);

        $sessBody = json_decode((string) $sess->getBody(), true, flags: JSON_THROW_ON_ERROR);
        $path = parse_url((string) $sessBody['enroll_url'], PHP_URL_PATH);
        expect($path)->toBeString();
        $apiEnrollPath = preg_replace('#^/enroll/#', '/api/enroll/', (string) $path, 1);

        $enroll = AppRequest::dispatch($app, 'POST', $apiEnrollPath, [], [
            'name' => 'Bob PDF Tester',
            'email' => 'participant@example.test',
        ]);
        expect($enroll->getStatusCode())->toBe(200);
        $cert = json_decode((string) $enroll->getBody(), true, flags: JSON_THROW_ON_ERROR);
        expect($cert['course']['description'] ?? null)->toBe("Zeile 1\n\nZeile 2");

        $tutorDetail = null;
        $participantDetail = null;

        for ($i = 0; $i < 80; ++$i) {
            $list = $client->listMessagesPayload();
            $messages = $list['messages'] ?? [];
            if (! is_array($messages)) {
                usleep(100_000);
                continue;
            }

            foreach ($messages as $message) {
                if (! is_array($message) || ! isset($message['ID']) || ! is_string($message['ID'])) {
                    continue;
                }

                $detail = $client->fetchMessagePayload($message['ID']);
                $subject = $detail['Subject'] ?? '';
                $toRaw = json_encode($detail['To'] ?? [], JSON_UNESCAPED_UNICODE);
                $toHaystack = is_string($toRaw) ? strtolower($toRaw) : '';

                if (is_string($subject) && str_contains($subject, 'Neue Teilnahmebescheinigung ausgestellt')) {
                    $tutorDetail = $detail;
                }

                if (str_contains($toHaystack, 'participant@example.test')) {
                    $participantDetail = $detail;
                }
            }

            if ($tutorDetail !== null && $participantDetail !== null) {
                break;
            }

            usleep(100_000);
        }

        expect($tutorDetail)->not->toBeNull();
        expect($participantDetail)->not->toBeNull();

        $assertPdfAttachment = static function (array $detail): void {
            $attachments = $detail['Attachments'] ?? [];
            expect($attachments)->toBeArray();

            $pdfPart = null;
            foreach ($attachments as $attachment) {
                if (! is_array($attachment)) {
                    continue;
                }

                $name = $attachment['FileName'] ?? '';
                if (is_string($name) && str_ends_with($name, '.bescheinigung.pdf')) {
                    $pdfPart = $attachment;
                    break;
                }
            }

            expect($pdfPart)->not->toBeNull();
            $partId = $pdfPart['PartID'] ?? null;
            $messageId = $detail['ID'] ?? null;
            expect($partId)->toBeString()->not->toBe('');
            expect($messageId)->toBeString()->not->toBe('');

            /** @var non-empty-string $messageId */
            /** @var non-empty-string $partId */
            $client = new MailpitHttpClient(rtrim((string) getenv('MAILPIT_API_BASE'), '/'));
            $bytes = $client->fetchAttachmentContent($messageId, $partId);
            expect($bytes)->toStartWith('%PDF-')
                ->and(strlen($bytes))->toBeGreaterThan(5000);
        };

        $assertPdfAttachment($tutorDetail);
        $assertPdfAttachment($participantDetail);

        $tutorAttachments = $tutorDetail['Attachments'] ?? [];
        $hasJson = false;
        if (is_array($tutorAttachments)) {
            foreach ($tutorAttachments as $attachment) {
                if (is_array($attachment) && is_string($attachment['FileName'] ?? null) && str_ends_with($attachment['FileName'], '.cert.json')) {
                    $hasJson = true;
                    break;
                }
            }
        }
        expect($hasJson)->toBeTrue();
    })->skip(
        fn (): bool => getenv('MAILPIT_INTEGRATION') !== '1',
        'Set MAILPIT_INTEGRATION=1 and run with Mailpit (docker compose).',
    );
});
