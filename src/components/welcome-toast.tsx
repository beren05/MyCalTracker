"use client";

import { useEffect } from "react";
import { useToast } from "./toast";

/** One subtle message after onboarding (or after editing personal details). */
export function WelcomeToast() {
  const toast = useToast();
  useEffect(() => {
    let flag: string | null = null;
    try {
      flag = sessionStorage.getItem("mycal.welcome");
      sessionStorage.removeItem("mycal.welcome");
    } catch {}
    if (flag === "new") toast("שמחים שהצטרפת. בואו נתחיל");
    else if (flag === "updated") toast("הפרטים עודכנו");
  }, [toast]);
  return null;
}
