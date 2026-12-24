"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, UserCheck } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

export function HeaderNav() {
  const pathname = usePathname();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) {
          setUserEmail(data.session?.user?.email ?? null);
        }
      })
      .catch(() => {
        if (active) setUserEmail(null);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) {
          setUserEmail(session?.user?.email ?? null);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const linkClass = (href: string) =>
    pathname === href
      ? "text-blue-600 dark:text-blue-400 font-semibold transition"
      : "hover:text-black dark:hover:text-white transition";

  return (
    <nav className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-400">
      <Link href="/" className={linkClass("/")}>
        ホーム
      </Link>
      <Link href="/decks" className={linkClass("/decks")}>
        演習
      </Link>
      <Link href="/dashboard" className={linkClass("/dashboard")}>
        分析
      </Link>
      <Link href="/history" className={linkClass("/history")}>
        履歴
      </Link>
      <Link href="/profile" className={linkClass("/profile")}>
        ユーザー
      </Link>
      <Link
        href="/login"
        className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border transition text-xs font-semibold ${
          userEmail
            ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
            : pathname === "/login"
            ? "bg-blue-600 border-blue-600 text-white"
            : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-blue-500"
        }`}
      >
        {userEmail ? (
          <>
            <UserCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">アカウント</span>
          </>
        ) : (
          <>
            <LogIn className="w-3.5 h-3.5" />
            <span>ログイン</span>
          </>
        )}
      </Link>
    </nav>
  );
}
