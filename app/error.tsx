"use client";

import { Button } from "@/components/ui";
import { DRAFT, setState } from "@/lib/store";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="my-3">The timetable could not be shown. Resetting the demo usually fixes this.</p>
      <Button
        primary
        onClick={() => {
          setState(DRAFT);
          reset();
        }}
      >
        Reset demo
      </Button>
    </main>
  );
}
