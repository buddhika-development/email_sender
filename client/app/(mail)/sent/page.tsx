import { EmptyState } from "@/components/ui";

/** The reading pane before a sent conversation is picked. The list is in the layout. */
export default function SentPage() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <h1 className="sr-only">Sent</h1>
      <EmptyState icon="mail" title="Select a conversation">
        Choose an email on the left to read it and write a reply.
      </EmptyState>
    </div>
  );
}
