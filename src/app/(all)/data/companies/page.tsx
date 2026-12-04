"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** الشركات is merged into المشاريع والشركات: old links and bookmarks land there. */
export default function Page() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/data/projects/");
  }, [router]);
  return null;
}
