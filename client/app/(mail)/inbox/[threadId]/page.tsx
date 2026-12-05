"use client";

import { useParams } from "next/navigation";

import { ThreadView } from "@/components/thread-view";

export default function ThreadPage() {
  const { threadId } = useParams<{ threadId: string }>();
  // the key gives every conversation its own state, so a draft never follows to another one
  return <ThreadView key={threadId} threadId={threadId} />;
}
