export type ModelSelection = {
  provider: string;
  model: string;
  reasoningLevel?: string;
};

export type StreamEvent =
  | { type: "text"; delta: string }
  | { type: "image"; mimeType: string; dataUrl: string }
  | { type: "audio"; mimeType: string; dataUrl: string }
  | { type: "error"; message: string }
  | { type: "done" };

export type PageField = {
  id: string;
  label: string;
  value: string;
};

export type PageContext = {
  url: string;
  title: string;
  selection?: string;
  summary: string;
  fields: PageField[];
};
