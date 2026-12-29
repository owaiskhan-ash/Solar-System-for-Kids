import { create } from "zustand";

function readSize() {
  try {
    const value = Number(localStorage.getItem("sol.font"));
    if ([90,100,115,130].includes(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return 100;
}

export const usePreferences = create(() => ({ deepSpace: false, sandbox: false, size: readSize() }));

export function Preferences() {
  const { sandbox, size } = usePreferences();
  return <div className="sol-preferences">
    <button role="switch" aria-checked={sandbox} aria-label="Sandbox mode"
      onClick={() => usePreferences.setState({ sandbox: !sandbox })}>
      Sandbox mode <span>{sandbox ? "On" : "Off"}</span>
    </button>
    <p>{sandbox ? "Switch off to leave this experiment and return to Explore." :
      "Build orbits and try collisions in a separate system."}</p>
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
