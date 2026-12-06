import { useEffect, useState } from "react";
import { localToday } from "./dates";

export function useToday(): string {
  const [today, setToday] = useState(() => localToday());

  useEffect(() => {
    const refresh = () => setToday(localToday());
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return today;
}
