import * as React from "react";
import {
  Award,
  BookOpen,
  Code2,
  FolderGit2,
  Github,
  Globe,
  Linkedin,
  Mic,
  Milestone,
  ShieldCheck,
  Sparkles,
  Youtube,
} from "lucide-react";
import { cn, isSafeHttpUrl } from "@/lib/utils";
import type {
  AchievementCategory,
  AchievementPlatform,
} from "@/types/database";

export const ACHIEVEMENT_CATEGORIES: AchievementCategory[] = [
  "Project",
  "Open Source",
  "Milestone",
  "Certification",
  "Award",
  "Publication",
  "Talk",
  "Other",
];

export const ACHIEVEMENT_PLATFORMS: AchievementPlatform[] = [
  "github",
  "linkedin",
  "x",
  "youtube",
  "manual",
  "other",
];

export function XLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-3.5 w-3.5", className)}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export interface PlatformBadgeMeta {
  label: string;
  className: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLATFORM_META: Record<AchievementPlatform, PlatformBadgeMeta> = {
  github: {
    label: "GitHub",
    className:
      "border-slate-500/35 bg-slate-500/10 text-slate-700 dark:border-slate-600/60 dark:bg-slate-800/80 dark:text-slate-200",
    icon: Github,
  },
  linkedin: {
    label: "LinkedIn",
    className:
      "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300",
    icon: Linkedin,
  },
  x: {
    label: "X",
    className:
      "border-zinc-500/35 bg-zinc-500/10 text-zinc-800 dark:border-zinc-500/40 dark:bg-zinc-800/90 dark:text-zinc-100",
    icon: XLogoIcon,
  },
  youtube: {
    label: "YouTube",
    className:
      "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
    icon: Youtube,
  },
  manual: {
    label: "Manual",
    className:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: Sparkles,
  },
  other: {
    label: "Web",
    className:
      "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300",
    icon: Globe,
  },
};

export function getPlatformMeta(platform: string): PlatformBadgeMeta {
  const normalized = platform.toLowerCase() as AchievementPlatform;
  return PLATFORM_META[normalized] ?? PLATFORM_META.other;
}

export function PlatformBadge({
  platform,
  className,
}: {
  platform: string;
  className?: string;
}) {
  const meta = getPlatformMeta(platform);
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight",
        meta.className,
        className
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{meta.label}</span>
    </span>
  );
}

const CATEGORY_ICON_MAP: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  Project: FolderGit2,
  "Open Source": Code2,
  Milestone: Milestone,
  Certification: ShieldCheck,
  Award: Award,
  Publication: BookOpen,
  Talk: Mic,
  Other: Sparkles,
};

export function CategoryBadge({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICON_MAP[category] ?? Sparkles;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300",
        className
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{category}</span>
    </span>
  );
}

export function getInitials(name: string | null | undefined): string {
  if (!name || !name.trim()) return "DS";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function buildGitHubProfileUrl(
  username: string | null | undefined
): string | null {
  if (!username) return null;
  const clean = username.trim();
  if (!/^[a-zA-Z0-9-]+$/.test(clean)) return null;
  const url = `https://github.com/${clean}`;
  return isSafeHttpUrl(url) ? url : null;
}

export function buildXProfileUrl(
  handle: string | null | undefined
): string | null {
  if (!handle) return null;
  const clean = handle.trim().replace(/^@+/, "");
  if (!clean || !/^[a-zA-Z0-9_]+$/.test(clean)) return null;
  const url = `https://x.com/${clean}`;
  return isSafeHttpUrl(url) ? url : null;
}

export function buildLinkedInProfileUrl(
  linkedinUrl: string | null | undefined
): string | null {
  if (!linkedinUrl) return null;
  const trimmed = linkedinUrl.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}
