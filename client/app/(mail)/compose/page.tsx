import type { Metadata } from "next";

import { EmailComposer } from "@/components/email-composer";

export const metadata: Metadata = { title: "New email" };

export default function ComposePage() {
  return <EmailComposer />;
}
