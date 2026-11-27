import { EmptyState, PageHeader } from "@/components/ui";

export function ComingSoon({ title, step, items }: { title: string; step: number; items: string[] }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title={`Coming in build step ${step}`}>
        <ul className="mx-auto mt-3 max-w-md list-disc space-y-1 pl-5 text-left">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </EmptyState>
    </>
  );
}
