"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ApplicationEntry } from "@/components/field-entry/ApplicationEntry";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Field Mode scholarship application, filled by staff with the student (also
 * offline). The student comes from ?studentId= so the page has one fixed URL
 * the service worker can cache; returns to Field Mode after submitting.
 */
function FieldPage() {
  const studentId = useSearchParams().get("studentId");
  if (!studentId) return <p className="text-sm text-muted-foreground">No student selected.</p>;
  return <ApplicationEntry key={studentId} studentId={studentId} doneHref="/field" />;
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full max-w-2xl" />}>
      <FieldPage />
    </Suspense>
  );
}
