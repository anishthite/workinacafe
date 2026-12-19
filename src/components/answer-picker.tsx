"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ANSWERS, QUESTIONS, type Answers } from "@/lib/cafes";

export function AnswerPicker({ value, onChange }: { value: Answers; onChange: (value: Answers) => void }) {
  return (
    <div className="grid gap-4">
      {QUESTIONS.map((question) => (
        <div className="grid gap-1.5" key={question}>
          <span className="text-sm font-semibold" id={`question-${question}`}>
            {ANSWERS[question].label}
          </span>
          <ToggleGroup
            aria-labelledby={`question-${question}`}
            className="flex w-full"
            onValueChange={(next) => onChange({ ...value, [question]: next[0] })}
            spacing={1}
            value={value[question] ? [value[question]] : []}
            variant="outline"
          >
            {Object.entries(ANSWERS[question].options).map(([id, label]) => (
              <ToggleGroupItem
                className="h-10 min-w-0 flex-1 bg-card px-1 text-[13px] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                key={id}
                value={id}
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ))}
    </div>
  );
}
