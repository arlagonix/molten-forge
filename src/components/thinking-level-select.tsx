import { memo, useMemo } from "react";
import { ComposerOptionSelect } from "./queue-mode-select";
import { canDisplayThinkingPicker, thinkingLevelLabel } from "../core/thinking-levels";

type Props = { levels: readonly string[]; value: string | null; disabled: boolean; onChange: (level: string) => void };

export const ThinkingLevelSelect = memo(function ThinkingLevelSelect({ levels, value, disabled, onChange }: Props) {
  const modes = useMemo(() => levels.map((level) => ({ value: level, label: thinkingLevelLabel(level) })), [levels]);
  if (!canDisplayThinkingPicker(levels, value)) return null;
  return <ComposerOptionSelect value={value} modes={modes} label="Thinking level" disabled={disabled || levels.length < 2} onChange={onChange} />;
});
