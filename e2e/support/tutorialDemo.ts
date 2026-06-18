/**
 * Deterministic demo data and narration beats for the tutorial-video Cypress spec.
 */

export const TUTORIAL_DEMO = {
  courseTitle: "Zeugnisse schreiben — die Kunst der menschenkundlichen Beobachtung",
  instituteName: "Freie Bildungswerkstatt Sonnenhof",
  courseDescription:
    "In diesem Kurs lernen wir, den Menschen wahrzunehmen und Zeugnisse zu formulieren, " +
    "die Entwicklung würdigen und Orientierung geben — ohne zu bewerten, sondern begleitend.",
  tutorEmail: "tutor@waldorf-coachingclass.de",
  participantName: "Rosalie Abendrot",
  participantEmail: "test@winzlieb.eu",
  validUntilOffsetDays: 7,
} as const;

export interface NarrationBeat {
  /** Stable id, used in filenames: `NN-<id>.ogg` */
  id: string;
  /** German TTS text (keep sentences short for reliable synthesis). */
  text: string;
}

/** Ordered beats — index + 1 becomes the NN prefix in fixture filenames. */
export const NARRATION_BEATS: readonly NarrationBeat[] = [
  {
    id: "intro",
    text:
      "Willkommen zu dieser kurzen Vorführung. Ich lege mit dem bereits geladenen Schlüssel einen neuen Kurs an.",
  },
  {
    id: "title",
    text:
      "Zuerst trage ich den Kurstitel ein: Zeugnisse schreiben — die Kunst der menschenkundlichen Beobachtung.",
  },
  {
    id: "institute",
    text: "Nun ergänze ich das Institut und schreibe eine kurze Kursbeschreibung.",
  },
  {
    id: "logo",
    text: "Optional wähle ich ein Logo aus, das später auf der Bescheinigung erscheint.",
  },
  {
    id: "submit",
    text:
      "Alle Angaben sind vollständig. Ich signiere die Sitzung mit dem Schlüssel und erstelle den Einschreibe-Link.",
  },
  {
    id: "enroll-link",
    text:
      "Der Kurs ist angelegt. Wir erhalten einen zeitlich begrenzten Einschreibe-Link für die Teilnehmenden.",
  },
  {
    id: "participant",
    text: "Jetzt schlüpfe ich in die Rolle einer Teilnehmerin und öffne den Einschreibe-Link.",
  },
  {
    id: "certificate",
    text:
      "Ich trage Name und E-Mail ein und stelle die Teilnahmebescheinigung aus.",
  },
  {
    id: "mailpit-inbox",
    text:
      "Im Testbetrieb landen alle E-Mails in Mailpit. Hier sehen wir die versendeten Nachrichten.",
  },
  {
    id: "mail-open",
    text:
      "Die Bescheinigung ist bei der Teilnehmerin angekommen — mit der PDF im Anhang.",
  },
  {
    id: "mail-pdf",
    text:
      "Ich öffne die PDF: Logo, Name und QR-Code zur Online-Prüfung sind enthalten.",
  },
  {
    id: "outro",
    text:
      "Damit ist der Ablauf abgeschlossen — von der Kurserstellung bis zur fälschungssicheren Bescheinigung.",
  },
] as const;

export type NarrationBeatId = (typeof NARRATION_BEATS)[number]["id"];

export function narrationOggPath(beat: NarrationBeat, index: number): string {
  const nn = String(index + 1).padStart(2, "0");
  return `e2e/fixtures/audio/${nn}-${beat.id}.ogg`;
}
