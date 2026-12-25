"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pager } from "@/components/ui";

/** The kit Pager, driven by ?page= and ?size= so server-paginated lists keep their place in the URL. */
export function UrlPager({ page, size, total }: { page: number; size: number; total: number }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / size));
  const go = (patch: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) sp.delete(k);
      else sp.set(k, v);
    }
    const qs = sp.toString();
    router.push(qs ? `${path}?${qs}` : path, { scroll: false });
  };
  return (
    <Pager
      page={Math.min(page, pages)}
      pages={pages}
      size={size}
      total={total}
      setPage={((n: number) => go({ page: n > 1 ? String(n) : null })) as never}
      setSize={(n: number) => go({ size: n !== 10 ? String(n) : null, page: null })}
    />
  );
}
