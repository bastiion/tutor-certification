<?php

declare(strict_types=1);

namespace App\Repository;

use App\Crypto\Signer;
use App\Domain\SessionCredential;
use PDO;
use PDOException;

final class SessionRepository
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly Signer $signer,
    ) {}

    public function insert(SessionCredential $c): void
    {
        $sql = <<<'SQL'
            INSERT INTO sessions (
                id,
                course_title,
                course_date,
                institute_name,
                k_master_pub,
                k_course_pub,
                session_sig,
                k_course_priv_enc,
                valid_until,
                tutor_email,
                additional_text,
                logo_base64
            ) VALUES (
                :id,
                :course_title,
                :course_date,
                :institute_name,
                :k_master_pub,
                :k_course_pub,
                :session_sig,
                :k_course_priv_enc,
                :valid_until,
                :tutor_email,
                :additional_text,
                :logo_base64
            )
            SQL;

        $stmt = $this->pdo->prepare($sql);
        try {
            $stmt->execute([
                ':id' => $c->courseId,
                ':course_title' => $c->courseTitle,
                ':course_date' => $c->courseDate,
                ':institute_name' => $c->instituteName,
                ':k_master_pub' => $c->kMasterPublicBase64Url,
                ':k_course_pub' => $c->kCoursePublicBase64Url,
                ':session_sig' => $c->sessionSigBase64Url,
                ':k_course_priv_enc' => $c->kCoursePrivateEncBase64Url,
                ':valid_until' => $c->validUntilUnix,
                ':tutor_email' => $c->tutorEmail,
                ':additional_text' => $c->additionalText,
                ':logo_base64' => $c->logoBase64,
            ]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000' || str_contains($e->getMessage(), 'UNIQUE')) {
                throw new \RuntimeException('Session already exists', 0, $e);
            }

            throw $e;
        }
    }

    public function findByCourseId(string $courseId): ?SessionCredential
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, course_title, course_date, institute_name, tutor_email, k_master_pub, k_course_pub, session_sig, k_course_priv_enc, valid_until, additional_text, logo_base64
             FROM sessions WHERE id = :id LIMIT 1',
        );
        $stmt->execute([':id' => $courseId]);
        /** @var array<string, mixed>|false $row */
        $row = $stmt->fetch();
        if ($row === false) {
            return null;
        }

        try {
            $masterPk = $this->signer->base64UrlDecode((string) $row['k_master_pub']);
        } catch (\Throwable) {
            return null;
        }

        $fp = $this->signer->masterPublicFingerprintHex($masterPk);

        $tutor = (string) $row['tutor_email'];

        return new SessionCredential(
            courseId: (string) $row['id'],
            validUntilUnix: (int) $row['valid_until'],
            courseTitle: (string) $row['course_title'],
            courseDate: (string) $row['course_date'],
            instituteName: (string) $row['institute_name'],
            tutorEmail: $tutor,
            kMasterPublicBase64Url: (string) $row['k_master_pub'],
            kCoursePublicBase64Url: (string) $row['k_course_pub'],
            kMasterPublicFingerprintHex: $fp,
            sessionSigBase64Url: (string) $row['session_sig'],
            kCoursePrivateEncBase64Url: (string) $row['k_course_priv_enc'],
            additionalText: (string) ($row['additional_text'] ?? ''),
            logoBase64: (string) ($row['logo_base64'] ?? ''),
        );
    }

    /**
     * Distinct K_master_public values (Base64URL) ever stored.
     *
     * @return list<non-empty-string>
     */
    public function distinctMasterPublicKeysBase64Url(): array
    {
        $stmt = $this->pdo->query('SELECT DISTINCT k_master_pub FROM sessions');
        if ($stmt === false) {
            return [];
        }

        $out = [];
        while (($row = $stmt->fetch()) !== false) {
            $k = $row['k_master_pub'] ?? '';
            if (is_string($k) && $k !== '') {
                $out[] = $k;
            }
        }

        return $out;
    }

    /** Tutor inbox target for this course session row. */
    public function tutorEmailForCourse(string $courseId): ?string
    {
        $stmt = $this->pdo->prepare('SELECT tutor_email FROM sessions WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $courseId]);
        $email = $stmt->fetchColumn();
        if ($email === false || ! is_string($email) || $email === '') {
            return null;
        }

        return $email;
    }

    public function recordIssuedCertificate(string $certId, string $courseId): void
    {
        $sql = <<<'SQL'
            INSERT INTO issued_certs (cert_id, course_id) VALUES (:cert_id, :course_id)
            SQL;
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            ':cert_id' => $certId,
            ':course_id' => $courseId,
        ]);
    }

    /** @return non-empty-string|null */
    public function courseIdForIssuedCert(string $certId): ?string
    {
        $stmt = $this->pdo->prepare('SELECT course_id FROM issued_certs WHERE cert_id = :id LIMIT 1');
        $stmt->execute([':id' => $certId]);
        $raw = $stmt->fetchColumn();
        if ($raw === false || ! is_string($raw) || $raw === '') {
            return null;
        }

        return $raw;
    }
}
