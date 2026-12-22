import type { ReactNode } from "react";
import Image from "next/image";
import { AlertCircle } from "lucide-react";

type AuthCardProps = {
  subtitle: string;
  /** Shown above the form (e.g. a rejected login). */
  error?: string | null;
  children: ReactNode;
  /** Under the card (e.g. a link to the other auth page). */
  footer?: ReactNode;
};

/** Logo, system name and card shared by the login and registration pages. */
export default function AuthCard({ subtitle, error, children, footer }: AuthCardProps) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/logo.png" alt="شعار المكتب الفني" width={88} height={88} priority className="mb-4 rounded-full" />
          <h1 className="text-2xl font-bold text-foreground">منظومة المكتب الفني</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <div className="mb-6 h-1 w-12 rounded-full bg-accent" aria-hidden="true" />

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger"
            >
              <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p className="whitespace-pre-line">{error}</p>
            </div>
          )}

          {children}
        </div>

        {footer && <p className="mt-5 text-center text-sm text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}
