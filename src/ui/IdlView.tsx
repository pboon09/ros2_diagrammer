import { Fragment } from "react";

/**
 * ROS 2 IDL is a line grammar, so a per-line split beats a real tokeniser:
 *   `# comment`, `type[] name`, `type NAME=value`, `---` service separator.
 */
function renderLine(line: string, key: number) {
  const commentAt = line.indexOf("#");
  const code = commentAt >= 0 ? line.slice(0, commentAt) : line;
  const comment = commentAt >= 0 ? line.slice(commentAt) : "";

  const body: React.ReactNode[] = [];
  const trimmed = code.trim();

  if (trimmed === "---") {
    body.push(
      <span key="sep" className="idl-sep">
        {code}
      </span>,
    );
  } else if (trimmed) {
    const leading = code.slice(0, code.length - code.trimStart().length);
    const [type, rest] = splitFirst(trimmed);
    const isConstant = rest.includes("=");
    body.push(leading);
    body.push(
      <span key="t" className="idl-type">
        {type}
      </span>,
    );
    if (rest) {
      body.push(" ");
      if (isConstant) {
        const eq = rest.indexOf("=");
        body.push(
          <span key="n" className="idl-const">
            {rest.slice(0, eq)}
          </span>,
          <span key="v" className="idl-sep">
            {rest.slice(eq)}
          </span>,
        );
      } else {
        body.push(
          <span key="n" className="idl-name">
            {rest}
          </span>,
        );
      }
    }
  }

  return (
    <Fragment key={key}>
      {body}
      {comment && <span className="idl-comment">{comment}</span>}
      {"\n"}
    </Fragment>
  );
}

function splitFirst(text: string): [string, string] {
  const space = text.search(/\s/);
  if (space < 0) return [text, ""];
  return [text.slice(0, space), text.slice(space + 1).trim()];
}

export function IdlView({
  definition,
  style,
}: {
  definition: string;
  style?: React.CSSProperties;
}) {
  // Blank lines are preserved: split keeps the empty strings between them.
  return (
    <pre className="idl inset" style={{ borderRadius: 6, padding: 8, ...style }}>
      {definition.split("\n").map(renderLine)}
    </pre>
  );
}
