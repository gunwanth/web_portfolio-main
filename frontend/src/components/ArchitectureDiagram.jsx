import React, { useState } from "react";
import { ArrowRight } from "lucide-react";

export default function ArchitectureDiagram({ nodes }) {
  const [index, setIndex] = useState(0);
  const node = nodes[index];
  return <section className="pipeline-view" aria-label="Interactive architecture diagram">
    <h2>System architecture</h2>
    <ol>{nodes.map((stage, i) => <li key={stage.id}>
      <button aria-pressed={i === index} aria-controls="pipeline-detail" onClick={() => setIndex(i)}>{stage.label}</button>
      {i < nodes.length - 1 && <ArrowRight aria-hidden="true" size={16}/>}
    </li>)}</ol>
    <div id="pipeline-detail" aria-live="polite"><h3>{node.tech}</h3>
      <p>Example payload</p><pre>{JSON.stringify(JSON.parse(node.payload), null, 2)}</pre>
    </div>
  </section>;
}
