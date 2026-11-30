import Image from "next/image";

import { cn } from "@/lib/utils";

export function AppLogo({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/isima-sbhub-logo.png"
      alt="ISIMA IEEE Student Branch"
      width={951}
      height={350}
      priority={priority}
      unoptimized
      className={cn("h-auto object-contain", className)}
    />
  );
}
