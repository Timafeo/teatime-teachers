"use client";

import { useEffect, useRef, useState } from "react";
import "./tool-builder.css";

const TIPS = [
  ["Share it with your team:", "Once the tool is saved, it stays on your account so you can open it again whenever you need that same result."],
  ["Keep the changing details in the form:", "The fields are the parts that differ each time, such as a topic, a name, or a length."],
  ["Say what should stay the same:", "Details that never change, such as the year group or the tone, belong in the hidden instructions."],
  ["One task at a time:", "Describe the writing you want back. If two jobs are mixed together, the first clear one is the tool."],
  ["You can revise it later:", "After the tool is saved, you can ask for a change without starting over."],
  ["Examples help:", "A short example of the result you like gives the builder a clearer target."],
];

const STAGES = [
  { at: 0, caption: "Reading what you want the tool to do..." },
  { at: 22, caption: "Choosing the details that change each time..." },
  { at: 44, caption: "Writing the hidden instructions..." },
  { at: 68, caption: "Checking the tool is a written result..." },
  { at: 86, caption: "Saving the tool to your account..." },
];

const STEPS = [
  "Reading the task you described",
  "Choosing the form fields",
  "Writing the hidden instructions",
  "Checking it returns writing",
  "Saving the tool to your account",
];

function waitProgress(elapsedSec: number) {
  if (elapsedSec <= 0) return 0;
  if (elapsedSec < 4) return 25 * (1 - (1 - elapsedSec / 4) ** 2);
  if (elapsedSec < 38) {
    const t = (elapsedSec - 4) / 34;
    const eased = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
    return 25 + 60 * (0.65 * t + 0.35 * eased);
  }
  return 85 + 11.4 * (1 - Math.exp(-(elapsedSec - 38) / 11));
}

function stageIndex(percent: number) {
  let index = 0;
  for (let i = STAGES.length - 1; i >= 0; i -= 1) {
    if (percent >= STAGES[i].at) {
      index = i;
      break;
    }
  }
  return index;
}

export function ToolBuilderLoader({
  open,
  done,
  prompt,
  onOpenTool,
  onBuildAnother,
}: {
  open: boolean;
  done: boolean;
  prompt: string;
  onOpenTool: () => void;
  onBuildAnother: () => void;
}) {
  const fillRef = useRef<HTMLDivElement>(null);
  const percentRef = useRef<HTMLSpanElement>(null);
  const captionRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  const [tip, setTip] = useState(0);
  const [fading, setFading] = useState(false);
  const confettiRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || done) return;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const percent = waitProgress((now - started) / 1000);
      const rounded = Math.round(percent);
      if (fillRef.current) fillRef.current.style.width = `${percent.toFixed(2)}%`;
      if (percentRef.current) percentRef.current.textContent = `${rounded}%`;
      if (barRef.current) barRef.current.setAttribute("aria-valuenow", String(rounded));
      const next = stageIndex(percent);
      const caption = percent >= 92 ? "Waiting for the finished tool..." : STAGES[next].caption;
      if (captionRef.current) captionRef.current.textContent = caption;
      setStage((current) => (current === next ? current : next));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [open, done]);

  useEffect(() => {
    if (!done) return;
    if (fillRef.current) fillRef.current.style.width = "100%";
    if (percentRef.current) percentRef.current.textContent = "100%";
    if (captionRef.current) captionRef.current.textContent = "Saved. The tool is ready.";
    if (barRef.current) barRef.current.setAttribute("aria-valuenow", "100");
    const layer = confettiRef.current;
    if (!layer) return;
    layer.replaceChildren();
    const colors = ["#F97316", "#EA580C", "#FB923C", "#7C3AED", "#A78BFA", "#FBBF24"];
    for (let i = 0; i < 28; i += 1) {
      const piece = document.createElement("span");
      piece.className = "tb-confetti-piece";
      const angle = (Math.PI * 2 * i) / 28;
      const distance = 90 + (i % 5) * 18;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.setProperty("--tx", `${Math.cos(angle) * distance}px`);
      piece.style.setProperty("--ty", `${Math.sin(angle) * distance - 24}px`);
      piece.style.setProperty("--rot", `${(i % 2 === 0 ? 1 : -1) * 180}deg`);
      piece.style.setProperty("--dur", "1.2s");
      layer.appendChild(piece);
    }
  }, [done]);

  useEffect(() => {
    if (!open || done) return;
    const timer = window.setInterval(() => {
      setFading(true);
      window.setTimeout(() => {
        setTip((current) => (current + 1) % TIPS.length);
        setFading(false);
      }, 180);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [open, done]);

  useEffect(() => {
    if (!open || done) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open, done]);

  function showTip(next: number) {
    setFading(true);
    window.setTimeout(() => {
      setTip((next + TIPS.length) % TIPS.length);
      setFading(false);
    }, 180);
  }

  return (
    <div className={open ? "tb-loader-overlay is-open" : "tb-loader-overlay"} role="dialog" aria-modal="true" aria-labelledby="tbLoaderTitle" hidden={!open}>
      <div className={done ? "tb-loader-card is-complete" : "tb-loader-card"}>
        <div className="tb-confetti-layer" ref={confettiRef} aria-hidden="true" />
        <header className="tb-header">
          <div className="tb-status-pill">
            <span className="tb-live-dot" aria-hidden="true" />
            <span>{done ? "Saved" : "Please keep this tab open"}</span>
          </div>
          <h2 className="tb-title" id="tbLoaderTitle">
            {done ? "Your tool is ready" : "Building your tool"}
          </h2>
          <div className="tb-prompt-badge" title={prompt}>
            <span className="tb-prompt-text">{prompt}</span>
          </div>
        </header>
        <div className="tb-stage" aria-hidden="true">
          <div className="tb-orbit-ring outer"><span className="tb-orbit-node" /></div>
          <div className="tb-orbit-ring inner"><span className="tb-orbit-node" /></div>
          <div className="tb-blueprint-wrap">
            <div className="tb-mini-app">
              <div className="mini-header">
                <div className="mini-dots"><span /><span /><span /></div>
                <div className="mini-title-bar" />
                <div className="mini-sparkle-badge" />
              </div>
              <div className="mini-workspace-mid">
                <div className="mini-inputs">
                  <div className="mini-input-bar" />
                  <div className="mini-input-bar" />
                </div>
                <div className="mini-ai-core" />
                <div className="mini-toggles">
                  <div className="mini-pill" />
                  <div className="mini-pill orange" />
                </div>
              </div>
              <div className="mini-outputs">
                <div className="mini-output-card"><div className="mini-line accent-o" /><div className="mini-line" /></div>
                <div className="mini-output-card purple-tint"><div className="mini-line accent-p" /><div className="mini-line" /></div>
              </div>
              <div className="mini-scan-beam" />
            </div>
          </div>
          <div className="tb-complete-emblem">
            <div className="tb-check-circle">
              <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline className="tb-check-path" points="4 12.5 9.5 18 20 7" />
              </svg>
            </div>
            <span className="tb-complete-caption">Saved to your tools</span>
          </div>
        </div>
        <div className="tb-progress-meta">
          <span className="tb-progress-caption" ref={captionRef}>Reading what you want the tool to do...</span>
          <span className="tb-progress-percent" ref={percentRef}>0%</span>
        </div>
        <div className="tb-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} ref={barRef}>
          <div className="tb-progress-fill" ref={fillRef} />
        </div>
        <ol className="tb-steps-grid">
          {STEPS.map((label, index) => {
            const status = done || index < stage ? "done" : index === stage ? "active" : "pending";
            return (
              <li className="tb-step-item" data-status={status} key={label}>
                <span className="tb-step-indicator" aria-hidden="true">
                  <svg className="tb-step-check-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>
        <section className="tb-tip-card" aria-label="While the tool is built">
          <div className="tb-tip-top">
            <span className="tb-tip-label">While we build · Tip {tip + 1} of {TIPS.length}</span>
            <div className="tb-tip-controls">
              {TIPS.map((_, index) => (
                <button className={index === tip ? "tb-tip-dot active" : "tb-tip-dot"} type="button" aria-label={`Tip ${index + 1}`} key={index} onClick={() => showTip(index)} />
              ))}
              <button className="tb-tip-nav-btn" type="button" aria-label="Previous tip" onClick={() => showTip(tip - 1)}>‹</button>
              <button className="tb-tip-nav-btn" type="button" aria-label="Next tip" onClick={() => showTip(tip + 1)}>›</button>
            </div>
          </div>
          <p className={fading ? "tb-tip-body is-fading" : "tb-tip-body"}>
            <strong>{TIPS[tip][0]} </strong>
            {TIPS[tip][1]}
          </p>
        </section>
        <p className="tb-protection-note">Leave this tab open until the tool is saved.</p>
        <div className="tb-complete-actions">
          <button className="tb-ready-btn" type="button" onClick={onOpenTool}>Open the tool</button>
          <button className="tb-secondary-btn" type="button" onClick={onBuildAnother}>Build another</button>
        </div>
      </div>
    </div>
  );
}
