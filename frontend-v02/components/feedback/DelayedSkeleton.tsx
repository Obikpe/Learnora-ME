"use client";

import { useEffect, useState } from "react";

export default function DelayedSkeleton({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timeout);
  }, []);

  return visible ? <>{children}</> : null;
}
