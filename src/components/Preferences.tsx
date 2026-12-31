import { create } from "zustand";

export type DeepSpaceTarget = false | "blackhole" | "magnetar" | "pulsar";

function readSize() {
  try {
    const value = Number(localStorage.getItem("sol.font"));
    if ([90,100,115,130].includes(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return 100;
}

export const usePreferences = create(() => ({
  deepSpace: false as DeepSpaceTarget,
  size: readSize(),
}));

export function Preferences() {
  const { size } = usePreferences();
  return <div className="sol-preferences">
    <div className="sol-size" role="group" aria-label="Text size">
      <strong>Text size</strong>
      {[90,100,115,130].map(value => <button key={value} aria-pressed={size===value}
        onClick={() => {
          usePreferences.setState({size:value});
          try { localStorage.setItem("sol.font", String(value)); } catch { /* session only */ }
        }}>{value}%</button>)}
    </div>
  </div>;
}
