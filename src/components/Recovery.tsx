import { Component, type ReactNode } from "react";
import { useStore } from "@/store";
import { useAssets } from "@/lib/assets";
import { usePreferences } from "./Preferences";

export class Recovery extends Component<{children: ReactNode}> {
  state = { error: "", session: 0 };
  static getDerivedStateFromError() {
    return { error: "The scene could not be displayed." };
  }
  lost = (event: Event) => {
    event.preventDefault();
    this.setState({ error: "The graphics connection was lost." });
  };
  componentDidMount() {
    document.addEventListener("webglcontextlost", this.lost, true);
    document.addEventListener("webglcontextcreationerror", this.lost, true);
  }
  componentWillUnmount() {
    document.removeEventListener("webglcontextlost", this.lost, true);
    document.removeEventListener("webglcontextcreationerror", this.lost, true);
  }
  restart = () => {
    useStore.setState({quality: "balanced", showEffects:false, showAsteroids:false});
    usePreferences.setState({deepSpace:false});
    useAssets.setState({pending:new Set(), failed:new Set(), total:0, ready:false});
    this.setState({error:"", session:this.state.session+1});
  };
  render() {
    if (!this.state.error) return <div key={this.state.session}>{this.props.children}</div>;
    return <main role="alert" className="fixed inset-0 grid place-content-center gap-5 bg-black p-6 text-center text-white">
      <h1 className="text-xl">{this.state.error}</h1>
      <p>Check that WebGL 2 and hardware acceleration are enabled.</p>
      <button className="border border-amber-200 p-3" onClick={this.restart}>Restart with reduced graphics</button>
      <button onClick={() => location.reload()}>Reload app</button>
    </main>;
  }
}
