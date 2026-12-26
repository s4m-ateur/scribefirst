import type { ComponentProps } from "react";
import type { Counts } from "@/lib/engine";

export function Button({ primary = false, ...props }: ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-md border px-3 py-2 font-bold disabled:cursor-default sm:px-4 ${
        primary
          ? "border-action bg-action text-white hover:bg-ink"
          : "border-ink bg-surface text-ink hover:border-action hover:text-action disabled:border-line disabled:text-ink/70"
      }`}
    />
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
      <caption className="pb-1 text-left font-bold">{caption}</caption>
      <thead>
        <tr className="border-b border-ink">
          <td />
          {["No scribe", "Waiting"].map((name) => (
            <th key={name} scope="col" className="px-1 py-1 text-right font-normal">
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
            <td className="px-1 text-right text-xl">{counts.noScribe}</td>
            <td className="px-1 text-right text-xl">{counts.waiting}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
