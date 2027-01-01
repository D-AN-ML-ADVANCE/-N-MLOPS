import type { Metadata } from "next";

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";
import Link from "next/link";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import PrivacyContent from "./PrivacyContent";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: emailOnly
    ? "How QueueLess uses email for sign-in, links visits to a pseudonymous identifier and handles older records."
    : "How QueueLess handles patient mobile numbers and visit data: purpose, retention, and your rights.",
};

const SECTIONS: { heading: string; body: string[] }[] = [
  {
    heading: "What we collect",
    body: [
      emailOnly
        ? "We use your email address, name, age, chosen department, optional priority category and any symptoms you enter. Visit records include the token number, department, status and timestamps."
        : "Your 10-digit mobile number, your name, your age, the department you choose, an optional priority category, and any symptoms you choose to describe. A visit record (token number, department, status, and timestamps) is stored alongside it.",
      "No health records, diagnoses, prescriptions, or payment data are collected. The symptoms field is optional free text meant only to help staff prepare for your visit.",
    ],
  },
  {
    heading: "Optional account profile",
    body: [
      "Your display name, date of birth, address, verified email and portrait are stored separately from visit records until you remove them. Uploaded portraits are converted to JPEG without original metadata. Anyone signed in to the same account, including a shared family mailbox, can see and change its profile.",
      "Deleting a profile removes these fields, the photo and any optional employee email login. It does not cancel visits, change the patient's sign-in mailbox, remove the underlying account or change staff permissions and MFA enrollment.",
    ],
  },
  {
    heading: "Why we collect it",
    body: [
      emailOnly
        ? "We send your email address and a one-time sign-in code to Resend for delivery. QueueLess uses a secret key to derive a stable pseudonymous identifier from your email. We store this identifier with visits so you can access your tokens after verification. Visits can be linked, so these records are not anonymous."
        : "The mobile number is your identity in the queue: it verifies you with a one-time password, opens your own token dashboard, lets staff call you at the right time, and lets you leave the queue. Your name, age, and symptoms are shown only to the staff of the department you registered with.",
    ],
  },
  {
    heading: "What the public can see",
    body: [
      emailOnly
        ? "The public OPD board shows department and doctor names, rooms, timings and queue lengths, not patient names, email addresses or symptoms."
        : "The public OPD board shows department names, doctor names, consultation rooms, timings, and queue length numbers. It never shows patient names, phone numbers, or reasons for visit. Verify your mobile number first. You can then link an email for future sign-ins. We keep a keyed fingerprint of the link and send the email address and code to Resend for delivery.",
    ],
  },
  {
    heading: "How long we keep it",
    body: [
      ...(emailOnly
        ? ["Older records may still contain phone numbers. Switching to email sign-in does not delete these records or automatically link them to your email. Ask the hospital desk for help with older visits."]
        : []),
      "Visit records are retained for 90 days by default, after which they are permanently deleted (configurable by the hospital operator via the PATIENT_RETENTION_DAYS setting). The historical dataset shown on the admin dashboard is synthetic demo data, not real patient records.",
    ],
  },
  {
    heading: "Your rights (DPDP Act, 2023)",
    body: [
      "Under India's Digital Personal Data Protection Act, 2023 you may request access to your data, ask for corrections, ask for erasure before the retention period ends, and withdraw consent by leaving the queue and asking the hospital desk to remove your record. Registration itself is your consent to the processing described on this page.",
      emailOnly
        ? "This deployment is a prototype. The hospital operator is responsible for consent notices and handling privacy complaints."
        : "This deployment is a prototype. Before real patient data is used, the hospital operating this instance is responsible for consent notices, grievance redressal, and any DLT registration required for SMS senders in India.",
    ],
  },
  {
    heading: "Security",
    body: [
      emailOnly
        ? "Patient sessions use signed tokens. Sign-in codes expire, and we limit requests and verification attempts."
        : "Sessions are short-lived signed tokens; employee portals use role-checked credentials and the API enforces them on every request, not just in the page. OTPs expire after 5 minutes, are limited to 5 verification attempts, and both sending and verifying are rate-limited per phone number and per network.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-background px-6 py-10 text-ink">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="focus-ring inline-flex min-h-11 items-center text-sm font-semibold text-ink-muted transition-colors motion-reduce:transition-none hover:text-blue-600 sm:min-h-6"
          >
            ← Back to Home
          </Link>

          <LanguageSwitcher />
        </div>

        <PrivacyContent>
        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
          QUEUELESS
        </p>

        <h1 className="mt-2 text-3xl font-black leading-[1.15] tracking-tight text-ink sm:text-4xl">
          Privacy Policy
        </h1>

        <p className="mt-3 max-w-[68ch] text-ink-muted">
          Plain-language summary of what QueueLess stores, why, and for how long.
        </p>

        {/* Hindi summary */}
        <div lang="hi" className="mt-6 rounded-2xl border border-info-border bg-info-surface p-5 text-sm leading-6 text-ink-muted">
          <p className="font-bold text-ink">सारांश (हिन्दी)</p>
          <p className="mt-2 max-w-[68ch]">
            {emailOnly ? (
              <>QueueLess आपके ईमेल पते और लॉगिन कोड को डिलीवरी के लिए Resend को भेजता है।
              आपके ईमेल से बनी एक स्थायी पहचान के साथ आपका नाम, उम्र, विभाग और बताए गए लक्षण दर्ज होते हैं।
              पुराने रिकॉर्ड में फ़ोन नंबर हो सकते हैं। वे अपने आप ईमेल से नहीं जुड़ते।
              रिकॉर्ड देखने, सुधारने या मिटाने के लिए अस्पताल के काउंटर से संपर्क करें।</>
            ) : (
              <>QueueLess आपका मोबाइल नंबर, नाम, उम्र, विभाग और (वैकल्पिक) लक्षण सुरक्षित
            रखता है ताकि कतार चल सके और आपका टोकन आपके ही नंबर से खुले। सार्वजनिक OPD
            बोर्ड पर मरीज़ों के नाम या नंबर कभी नहीं दिखते। रिकॉर्ड डिफ़ॉल्ट रूप से 90
            दिन बाद स्थायी रूप से हटा दिए जाते हैं। आप अस्पताल डेस्क से अपना डेटा देखने,
            सुधारने या मिटाने का अनुरोध कर सकते हैं (DPDP अधिनियम, 2023)।</>
            )}
          </p>
        </div>

        <div className="mt-8 space-y-4">
          {SECTIONS.map((section) => (
            <section
              key={section.heading}
              className="panel p-6"
            >
              <h2 className="text-lg font-bold leading-snug text-ink">
                {section.heading}
              </h2>

              <div className="mt-2 space-y-2">
                {section.body.map((paragraph, index) => (
                  <p key={index} className="max-w-[68ch] text-sm leading-6 text-ink-muted">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-8 text-center text-xs font-medium text-ink-subtle">
          Questions about this policy? Ask the hospital registration desk or the
          operator running this QueueLess instance.
        </p>
        </PrivacyContent>
      </div>
      </main>
    </>
  );
}
