<?php

declare(strict_types=1);

namespace App\Pdf;

use App\Domain\Certificate;
use TCPDF;

final class CertificatePdfGenerator
{
    public function __construct(
        private readonly string $publicBaseUrl,
    ) {}

    public function generate(Certificate $cert, string $logoBase64): string
    {
        $pdf = new CertificatePdfDocument('P', 'mm', 'A4', true, 'UTF-8', false);
        $pdf->SetCreator('Teilnahmebescheinigungen');
        $pdf->SetAuthor($cert->institute['name']);
        $pdf->SetTitle('Teilnahmebescheinigung — ' . $cert->participant['name']);
        $pdf->SetSubject('Teilnahmebescheinigung');
        $pdf->SetKeywords('cert_id=' . $cert->certId . ', ' . $cert->course['title']);

        $this->applyCustomXmp($pdf, $cert);

        $pdf->SetMargins(20, 20, 20);
        $pdf->SetAutoPageBreak(true, 20);
        $pdf->AddPage();

        $this->renderLogo($pdf, $logoBase64);

        $pdf->SetFont('dejavusans', '', 10);
        $pdf->SetTextColor(100, 100, 100);
        $pdf->Cell(0, 6, 'Teilnahmebescheinigung', 0, 1, 'C');

        $pdf->SetFont('dejavusans', 'B', 22);
        $pdf->SetTextColor(30, 30, 30);
        $pdf->Ln(2);
        $pdf->MultiCell(0, 10, $cert->institute['name'], 0, 'C');

        $pdf->Ln(6);
        $pdf->SetFont('dejavusans', '', 10);
        $pdf->SetTextColor(100, 100, 100);
        $pdf->Cell(0, 6, 'Teilnehmer/in', 0, 1, 'C');

        $pdf->SetFont('dejavusans', 'B', 18);
        $pdf->SetTextColor(30, 30, 30);
        $pdf->MultiCell(0, 9, $cert->participant['name'], 0, 'C');

        $pdf->Ln(4);
        $pdf->SetFont('dejavusans', '', 10);
        $pdf->SetTextColor(100, 100, 100);
        $pdf->Cell(0, 6, 'Kurs', 0, 1, 'C');

        $pdf->SetFont('dejavusans', 'B', 14);
        $pdf->SetTextColor(30, 30, 30);
        $pdf->MultiCell(0, 8, $cert->course['title'], 0, 'C');

        $pdf->SetFont('dejavusans', '', 11);
        $pdf->SetTextColor(60, 60, 60);
        $pdf->MultiCell(0, 6, $cert->course['date'], 0, 'C');

        if ($cert->courseDescription !== '') {
            $pdf->Ln(4);
            $pdf->writeHTML($this->descriptionToHtml($cert->courseDescription), true, false, true, false, '');
        }

        $pdf->Ln(8);
        $pdf->SetDrawColor(200, 200, 200);
        $pdf->Line(20, $pdf->GetY(), 190, $pdf->GetY());
        $pdf->Ln(6);

        $footerY = $pdf->GetY();

        $pdf->SetFont('dejavusans', '', 8);
        $pdf->SetTextColor(100, 100, 100);
        $pdf->SetXY(20, $footerY);
        $pdf->MultiCell(110, 4, "Instituts-Fingerprint:\n" . $cert->institute['key_fingerprint'], 0, 'L');
        $pdf->SetXY(20, $pdf->GetY() + 2);
        $pdf->MultiCell(110, 4, 'Zertifikats-ID: ' . $cert->certId, 0, 'L');

        $verifyUrl = self::buildVerifyQrUrl($this->publicBaseUrl, $cert->toResponseJson());
        $qrSize = 32.0;
        $qrX = 190 - $qrSize;
        $qrY = $footerY;
        $pdf->write2DBarcode(
            $verifyUrl,
            'QRCODE,M',
            $qrX,
            $qrY,
            $qrSize,
            $qrSize,
            ['border' => false, 'padding' => 1, 'fgcolor' => [0, 0, 0], 'bgcolor' => false],
            'N',
        );

        $pdf->SetFont('dejavusans', '', 7);
        $pdf->SetTextColor(80, 80, 80);
        $pdf->SetXY($qrX, $qrY + $qrSize + 1);
        $pdf->MultiCell($qrSize, 3, $cert->certId, 0, 'C');

        $pdf->Ln(10);
        $pdf->SetFont('dejavusans', '', 8);
        $pdf->SetTextColor(80, 80, 80);
        $typeVerifyUrl = rtrim($this->publicBaseUrl, '/') . '/verify/' . rawurlencode($cert->certId);
        $pdf->MultiCell(
            0,
            4,
            'Diese Bescheinigung kann unter ' . $typeVerifyUrl . ' oder durch Scannen des nebenstehenden QR-Codes geprüft werden.',
            0,
            'L',
        );

        $out = $pdf->Output('', 'S');
        if ($out === '') {
            throw new \RuntimeException('TCPDF failed to produce certificate PDF bytes');
        }

        return $out;
    }

    public static function buildVerifyQrUrl(string $publicBaseUrl, string $certResponseJson): string
    {
        $payload = rtrim(strtr(base64_encode($certResponseJson), '+/', '-_'), '=');

        return rtrim($publicBaseUrl, '/') . '/verify/#cert=' . $payload;
    }

    private function applyCustomXmp(TCPDF $pdf, Certificate $cert): void
    {
        $certId = htmlspecialchars($cert->certId, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $issuedAt = htmlspecialchars($cert->issuedAt, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $certSig = htmlspecialchars($cert->certificateSigBase64Url, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $kMaster = htmlspecialchars($cert->kMasterPublicBase64Url, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $kCourse = htmlspecialchars($cert->kCoursePublicBase64Url, ENT_XML1 | ENT_QUOTES, 'UTF-8');

        $rdf = <<<XML
<rdf:Description rdf:about="" xmlns:certns="https://teilnahmebescheinigungen.example/cert#">
  <certns:cert_id>{$certId}</certns:cert_id>
  <certns:issued_at>{$issuedAt}</certns:issued_at>
  <certns:certificate_sig>{$certSig}</certns:certificate_sig>
  <certns:K_master_public>{$kMaster}</certns:K_master_public>
  <certns:K_course_public>{$kCourse}</certns:K_course_public>
</rdf:Description>
XML;

        $pdf->setExtraXMPRDF($rdf);
    }

    private function renderLogo(TCPDF $pdf, string $logoBase64): void
    {
        $raw = trim($logoBase64);
        if ($raw === '') {
            return;
        }

        if (preg_match('#^data:image/[^;]+;base64,(.+)$#s', $raw, $m) === 1) {
            $raw = $m[1];
        }

        $bytes = base64_decode($raw, true);
        if ($bytes === false || $bytes === '') {
            return;
        }

        try {
            $logoWidth = 30.0;
            $margins = $pdf->getMargins();
            $contentWidth = $pdf->getPageWidth() - $margins['left'] - $margins['right'];
            $x = $margins['left'] + ($contentWidth - $logoWidth) / 2.0;
            $y = $pdf->GetY();

            $pdf->Image('@' . $bytes, $x, $y, $logoWidth, 0, '', '', 'T', false, 300);
            $pdf->SetY($pdf->getImageRBY() + 4);
        } catch (\Throwable) {
            // Skip invalid logo data — certificate body still renders.
        }
    }

    private function descriptionToHtml(string $description): string
    {
        $paragraphs = preg_split("/\r\n|\r|\n\n/", $description) ?: [];
        $parts = [];
        foreach ($paragraphs as $paragraph) {
            $trimmed = trim($paragraph);
            if ($trimmed === '') {
                continue;
            }

            $escaped = htmlspecialchars($trimmed, ENT_QUOTES | ENT_HTML5, 'UTF-8');
            $escaped = str_replace("\n", '<br>', $escaped);
            $parts[] = '<p style="text-align:center;color:#444444;font-size:11px;">' . $escaped . '</p>';
        }

        return implode("\n", $parts);
    }
}

/** @internal */
final class CertificatePdfDocument extends TCPDF
{
    public function Header(): void {}

    public function Footer(): void {}
}
