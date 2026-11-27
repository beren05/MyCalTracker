"use client";

import type { ComponentProps } from "react";

/** Submit button for a server-action <form> that asks before doing something hard to undo. */
export function ConfirmButton({
  message,
  onClick,
  ...props
}: ComponentProps<"button"> & { message: string }) {
  return (
    <button
      {...props}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
        onClick?.(e);
      }}
    />
  );
}
