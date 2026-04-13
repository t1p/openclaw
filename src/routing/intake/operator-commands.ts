export type OperatorCommandName =
  | "go"
  | "approve"
  | "reject"
  | "hold"
  | "close"
  | "reopen"
  | "route"
  | "relay"
  | "bind"
  | "unbind"
  | "status";

export type ParsedOperatorCommand = {
  name: OperatorCommandName;
  arg: string | null;
  raw: string;
};

const COMMANDS_WITH_ARG = new Set<OperatorCommandName>(["route", "relay", "bind"]);

const KNOWN = new Set<OperatorCommandName>([
  "go",
  "approve",
  "reject",
  "hold",
  "close",
  "reopen",
  "route",
  "relay",
  "bind",
  "unbind",
  "status",
]);

export function parseOperatorCommand(text: string): ParsedOperatorCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) {
    return null;
  }

  const [token, ...rest] = trimmed.slice(1).split(/\s+/);
  const name = token.toLowerCase() as OperatorCommandName;
  if (!KNOWN.has(name)) {
    return null;
  }

  const arg = rest.join(" ").trim();
  if (COMMANDS_WITH_ARG.has(name)) {
    if (!arg) {
      return null;
    }
    return { name, arg, raw: trimmed };
  }

  if (arg) {
    return null;
  }

  return { name, arg: null, raw: trimmed };
}

