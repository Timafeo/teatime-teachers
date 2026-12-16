"use client";

export function ModelInfo({ model }: { model: string | null | undefined }) {
  if (!model) return null;
  return (
    <span className="model-info">
      <button type="button" className="quiet" aria-label={`Made with ${model}`}>
        i
      </button>
      <span role="tooltip">Made with {model}</span>
    </span>
  );
}
