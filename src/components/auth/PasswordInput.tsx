"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui";

/** A password field with a show / hide button. */
export default function PasswordInput(props: Omit<ComponentProps<typeof Input>, "type" | "dir" | "className">) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = `${visible ? "إخفاء" : "إظهار"} ${props.label ?? "كلمة المرور"}`;

  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} dir="ltr" className="ps-11 text-left" />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={toggleLabel}
        aria-pressed={visible}
        className="absolute left-2 top-[34px] rounded-md p-1.5 text-muted-foreground hover:text-foreground"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
