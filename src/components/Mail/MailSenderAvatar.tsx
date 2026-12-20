import { memo } from "react";
import { getSenderAvatarTone, getSenderInitials } from "./mailHelpers";

export interface MailSenderAvatarProps {
  name: string;
  email: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MailSenderAvatarProps["size"]>, string> = {
  xs: "h-7 w-7 text-[11.5px]",
  sm: "h-9 w-9 text-[12px]",
  md: "h-10 w-10 text-[13px]",
};

export const MailSenderAvatar = memo(function MailSenderAvatar({
  name,
  email,
  size = "sm",
  className = "",
}: MailSenderAvatarProps) {
  const initials = getSenderInitials(name, email);
  const tone = getSenderAvatarTone(email || name);

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full border font-semibold tracking-[-0.02em] ${SIZE_CLASSES[size]} ${tone}${className ? ` ${className}` : ""}`}
    >
      {initials}
    </span>
  );
});
