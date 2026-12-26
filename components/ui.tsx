import type { ComponentProps, ReactNode } from "react";
import type { Counts } from "@/lib/engine";

export function Button({ primary = false, ...props }: ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-md border px-4 py-2 font-bold disabled:cursor-default ${
        primary
          ? "border-action bg-action text-white hover:bg-ink"
          : "border-ink bg-surface text-ink hover:border-action hover:text-action"
      }`}
    />
  );
}

export function Panel({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <section aria-labelledby={labelledBy} className="rounded-md border border-line bg-surface p-4">
      {children}
    </section>
  );
}

export function CountsTable({
  caption,
  rows,
}: {
  caption: string;
  rows: { name: string; counts: Counts; strong?: boolean }[];
}) {
  return (
    <table className="w-full border-collapse tabular-nums">
      <caption className="pb-1 text-left">{caption}</caption>
      <thead>
        <tr className="border-b border-ink">
          <td />
          {["No scribe", "Waiting for reply", "Covered"].map((name) => (
            <th key={name} scope="col" className="px-1 py-1 text-right align-bottom font-normal leading-tight">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, counts, strong }) => (
          <tr key={name} className={`border-b border-line ${strong ? "font-bold" : ""}`}>
            <th scope="row" className="py-1.5 pr-1 text-left font-[inherit]">
              {name}
            </th>
            <td className="px-1 text-right">{counts.noScribe}</td>
            <td className="px-1 text-right">{counts.waiting}</td>
            <td className="px-1 text-right">{counts.covered}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
