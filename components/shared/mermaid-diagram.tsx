"use client";

import * as React from "react";
import { AlertTriangle, Check, Code2, Copy, Eye, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MermaidDiagramProps {
  chart: string;
  title?: string;
  className?: string;
}

interface ErrorBoundaryProps {
  fallbackCode: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class MermaidErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.fallbackCode !== this.props.fallbackCode && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          dir="ltr"
          className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-left"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-amber-500">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Unable to render Mermaid SVG. Showing raw diagram definition instead.
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-200">
            <code>{this.props.fallbackCode}</code>
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function normalizeMermaidSource(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:mermaid)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return (fenced?.[1] ?? trimmed).trim();
}

function MermaidDiagramInner({ chart, title, className }: MermaidDiagramProps) {
  const { resolvedTheme } = useTheme();
  const reactId = React.useId();
  const [viewMode, setViewMode] = React.useState<"rendered" | "code">("rendered");
  const [svgMarkup, setSvgMarkup] = React.useState<string | null>(null);
  const [renderError, setRenderError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [copied, setCopied] = React.useState(false);

  const normalizedChart = React.useMemo(
    () => normalizeMermaidSource(chart),
    [chart]
  );

  React.useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      if (!normalizedChart) {
        setSvgMarkup(null);
        setRenderError("No Mermaid diagram content provided.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setRenderError(null);

      try {
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;

        const isDark = resolvedTheme !== "light";
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
          fontFamily: "var(--font-inter), system-ui, sans-serif",
          themeVariables: isDark
            ? {
                primaryColor: "#312e81",
                primaryTextColor: "#f8fafc",
                primaryBorderColor: "#6366f1",
                lineColor: "#94a3b8",
                secondaryColor: "#0f172a",
                tertiaryColor: "#1e293b",
                background: "#020617",
              }
            : undefined,
        });

        const safeId = `mmd_${reactId.replace(/[^a-zA-Z0-9]/g, "")}_${Date.now()}`;
        const { svg } = await mermaid.render(safeId, normalizedChart);

        if (!cancelled) {
          setSvgMarkup(svg);
          setRenderError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvgMarkup(null);
          setRenderError(
            err instanceof Error
              ? err.message
              : "Mermaid syntax could not be rendered."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [normalizedChart, resolvedTheme, reactId]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(normalizedChart);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div
      dir="ltr"
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-mono text-xs font-medium text-foreground">
            {title ?? "System Architecture Diagram"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("rendered")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "rendered"
                  ? "bg-primary/15 text-primary dark:text-indigo-300"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Eye className="h-3.5 w-3.5" />
              Diagram
            </button>
            <button
              type="button"
              onClick={() => setViewMode("code")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "code"
                  ? "bg-primary/15 text-primary dark:text-indigo-300"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Code2 className="h-3.5 w-3.5" />
              Code
            </button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-8 gap-1.5 px-2.5 font-mono text-xs"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="p-4">
        {viewMode === "code" ? (
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{normalizedChart}</code>
          </pre>
        ) : loading ? (
          <div className="flex min-h-[200px] items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            Rendering architecture diagram...
          </div>
        ) : renderError || !svgMarkup ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">
                  Diagram rendering failed — showing raw Mermaid syntax
                </p>
                {renderError && (
                  <p className="mt-1 font-mono opacity-80">{renderError}</p>
                )}
              </div>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
              <code>{normalizedChart}</code>
            </pre>
          </div>
        ) : (
          <div
            className="flex min-h-[180px] w-full items-center justify-center overflow-x-auto rounded-lg bg-background/60 p-3 [&_svg]:h-auto [&_svg]:max-w-full"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        )}
      </div>
    </div>
  );
}

export function MermaidDiagram(props: MermaidDiagramProps) {
  return (
    <MermaidErrorBoundary fallbackCode={normalizeMermaidSource(props.chart)}>
      <MermaidDiagramInner {...props} />
    </MermaidErrorBoundary>
  );
}
