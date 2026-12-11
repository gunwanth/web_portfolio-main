import React from "react";

function emphasis(text) {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__)/g).map((part, index) =>
    index % 2 ? <strong key={index}>{part.slice(2, -2)}</strong> : part
  );
}

export default function AssistantReply({ content }) {
  const blocks = [];
  let current;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      if (current?.type === "p") current = undefined;
      continue;
    }
    const marker = /^(?:([-*+•])|(\d+)[.)])\s+(.+)$/.exec(line);
    const type = !marker ? "p" : marker[2] ? "ol" : "ul";
    if (type !== current?.type) {
      current = { type, lines: [], start: marker?.[2] };
      blocks.push(current);
    }
    current.lines.push(marker ? marker[3] : line);
  }

  return <div className="assistant-reply">
    {blocks.map(({ type: Tag, lines, start }, index) => (
      <Tag key={index} start={Tag === "ol" ? start : undefined}>
        {Tag === "p" ? emphasis(lines.join("\n")) :
          lines.map((line, item) => <li key={item}>{emphasis(line)}</li>)}
      </Tag>
    ))}
  </div>;
}
