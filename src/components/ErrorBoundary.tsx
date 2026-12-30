import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  contextLost: boolean;
}

/**
 * Catches rendering errors and WebGL context loss so mobile GPU resets or
 * unexpected asset failures show a clean recovery screen instead of a blank page.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, contextLost: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Solar System ErrorBoundary]", error, info.componentStack);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.setState({ contextLost: true });
  };

  private onContextRestored = () => {
    this.setState({ contextLost: false, error: null });
  };

  componentDidMount() {
    window.addEventListener("webglcontextlost", this.onContextLost, true);
    window.addEventListener("webglcontextrestored", this.onContextRestored, true);
  }

  componentWillUnmount() {
    window.removeEventListener("webglcontextlost", this.onContextLost, true);
    window.removeEventListener("webglcontextrestored", this.onContextRestored, true);
  }

  render() {
    if (this.state.error || this.state.contextLost) {
      const title = this.state.contextLost ? "WebGL Graphics Context Lost" : "Display Interrupted";
      const message = this.state.contextLost
        ? "Your GPU paused or reset the 3D canvas (often due to memory pressure on mobile). Tap Retry to restore the simulation."
        : this.state.error?.message || "An unexpected rendering error occurred.";

      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black px-6 text-white">
          <div className="max-w-md border border-white/15 bg-white/[0.04] p-6 backdrop-blur-xl">
            <div className="font-mono text-[0.625rem] uppercase tracking-[0.28em] text-sky-300/80">
              Recovery Mode
            </div>
            <h1 className="font-display mt-2 text-2xl font-light tracking-[0.04em] text-white">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/65">{message}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => this.setState({ error: null, contextLost: false })}
                className="border border-sky-300/40 bg-sky-400/15 px-4 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-sky-100 transition hover:bg-sky-400/25"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="border border-white/15 bg-white/5 px-4 py-2 font-mono text-[0.625rem] uppercase tracking-[0.2em] text-white/75 transition hover:bg-white/15"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
