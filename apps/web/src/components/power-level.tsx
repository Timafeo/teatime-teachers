"use client";

import { powerLevelLabel, powerLevels, type PowerLevel } from "@teatime/client-ai";

export function PowerLevelPicker({
  value,
  onChange,
  disabled,
}: {
  value: PowerLevel;
  onChange: (level: PowerLevel) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="power-levels" disabled={disabled}>
      <legend>Power</legend>
      {powerLevels.map((level) => (
        <label key={level} className={value === level ? "checked" : undefined}>
          <input
            type="radio"
            name="power"
            value={level}
            checked={value === level}
            onChange={() => onChange(level)}
          />
          {powerLevelLabel[level]}
        </label>
      ))}
    </fieldset>
  );
}
