"use client";

import * as React from "react";
import { Check, Globe, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { isPresetLanguage, PRESET_STUDY_LANGUAGES } from "./types";

const CUSTOM_SENTINEL = "__custom__";

interface LanguageSelectorProps {
  value: string;
  onChange: (language: string) => void;
  /**
   * When `"apply"`, picking a preset fires `onChange` immediately, while
   * typing a custom language waits until the user clicks Apply or presses Enter.
   * Ideal for post-ingestion language switching that triggers AI regeneration.
   */
  mode?: "immediate" | "apply";
  disabled?: boolean;
  isLoading?: boolean;
  compact?: boolean;
  id?: string;
  className?: string;
}

export function LanguageSelector({
  value,
  onChange,
  mode = "immediate",
  disabled = false,
  isLoading = false,
  compact = false,
  id,
  className,
}: LanguageSelectorProps) {
  const initialIsCustom = value.trim().length > 0 && !isPresetLanguage(value);
  const [isCustomOpen, setIsCustomOpen] = React.useState(initialIsCustom);
  const [customDraft, setCustomDraft] = React.useState(
    initialIsCustom ? value : ""
  );

  React.useEffect(() => {
    const customNow = value.trim().length > 0 && !isPresetLanguage(value);
    if (customNow) {
      setIsCustomOpen(true);
      setCustomDraft(value);
    } else if (mode === "apply") {
      setIsCustomOpen(false);
    }
  }, [value, mode]);

  const selectValue = isCustomOpen
    ? CUSTOM_SENTINEL
    : isPresetLanguage(value)
      ? value
      : CUSTOM_SENTINEL;

  const handleSelectChange = (next: string) => {
    if (next === CUSTOM_SENTINEL) {
      setIsCustomOpen(true);
      if (mode === "immediate" && customDraft.trim().length >= 2) {
        onChange(customDraft.trim());
      }
      return;
    }

    setIsCustomOpen(false);
    setCustomDraft("");
    if (next !== value) {
      onChange(next);
    }
  };

  const handleCustomInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setCustomDraft(nextVal);
    if (mode === "immediate") {
      onChange(nextVal);
    }
  };

  const handleApplyCustom = () => {
    const trimmed = customDraft.trim();
    if (trimmed.length < 2 || trimmed === value) return;
    onChange(trimmed);
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        compact ? "w-auto" : "w-full",
        className
      )}
    >
      <div className={cn("relative", compact ? "w-40" : "min-w-[180px] flex-1")}>
        <Select
          value={selectValue}
          onValueChange={handleSelectChange}
          disabled={disabled || isLoading}
        >
          <SelectTrigger
            id={id}
            aria-label="Study output language"
            className={cn(compact && "h-9 text-xs")}
          >
            <div className="flex items-center gap-2 truncate">
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400" />
              ) : (
                <Globe className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              )}
              <SelectValue placeholder="Select language" />
            </div>
          </SelectTrigger>
          <SelectContent>
            {PRESET_STUDY_LANGUAGES.map((lang) => (
              <SelectItem key={lang} value={lang}>
                {lang}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM_SENTINEL}>Custom...</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isCustomOpen && (
        <div className={cn("flex items-center gap-1.5", compact ? "w-48" : "flex-1 min-w-[200px]")}>
          <Input
            dir="auto"
            value={customDraft}
            onChange={handleCustomInputChange}
            onKeyDown={(e) => {
              if (e.key === "Enter" && mode === "apply") {
                e.preventDefault();
                handleApplyCustom();
              }
            }}
            placeholder="e.g. Japanese, Turkish, Urdu..."
            disabled={disabled || isLoading}
            maxLength={60}
            className={cn(compact && "h-9 text-xs")}
            aria-label="Custom study language"
          />
          {mode === "apply" && (
            <Button
              type="button"
              size={compact ? "sm" : "default"}
              variant="secondary"
              disabled={
                disabled ||
                isLoading ||
                customDraft.trim().length < 2 ||
                customDraft.trim() === value
              }
              onClick={handleApplyCustom}
              className="shrink-0 gap-1"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Apply
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
