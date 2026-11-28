export type MiloMood = "idle" | "happy" | "thinking" | "encouraging" | "welcome";

/**
 * Milo, the app's companion: a small sage pebble with a leaf. Deliberately quiet:
 * he only blinks (CSS `.milo-blink`, off under reduced motion), and moods change
 * the eyes and mouth, never big movements. Decorative by default; pass `label`
 * when he carries meaning on his own.
 */
export function Milo({
  mood = "idle",
  size = 48,
  label,
  className = "",
}: {
  mood?: MiloMood;
  size?: number;
  label?: string;
  className?: string;
}) {
  const closedEyes = mood === "happy";
  const lookUp = mood === "thinking";
  const eyeY = lookUp ? 41 : 44;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* leaf */}
      <path d="M40 17 Q41 12 44 9" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M44 10 C48 3 58 2 61 4 C58 12 50 14 44 10 Z" fill="var(--accent)" />
      {/* body */}
      <path
        d="M40 16 C60 16 69 32 69 49 C69 65 57 73 40 73 C23 73 11 65 11 49 C11 32 20 16 40 16 Z"
        fill="var(--sage)"
      />
      <path d="M23 34 Q28 25 37 23" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      {/* eyes */}
      {closedEyes ? (
        <g stroke="var(--foreground)" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M28 45 Q32 40 36 45" />
          <path d="M44 45 Q48 40 52 45" />
        </g>
      ) : (
        <g className="milo-blink" fill="var(--foreground)">
          <ellipse cx={lookUp ? 33 : 32} cy={eyeY} rx="3.2" ry="4" />
          <ellipse cx={lookUp ? 49 : 48} cy={eyeY} rx="3.2" ry="4" />
        </g>
      )}
      {/* brows: a touch of warmth for encouragement / welcome back */}
      {(mood === "encouraging" || mood === "welcome") && (
        <g stroke="var(--foreground)" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.8">
          <path d="M28 36 Q32 34 36 35.5" />
          <path d="M44 35.5 Q48 34 52 36" />
        </g>
      )}
      {/* cheeks */}
      <ellipse cx="25" cy="53" rx="4" ry="2.4" fill="var(--peach)" />
      <ellipse cx="55" cy="53" rx="4" ry="2.4" fill="var(--peach)" />
      {/* mouth */}
      {mood === "thinking" ? (
        <circle cx="42" cy="55" r="2" fill="var(--foreground)" />
      ) : (
        <path
          d={mood === "happy" || mood === "welcome" ? "M34 53 Q40 60 46 53" : "M35 54 Q40 58 45 54"}
          stroke="var(--foreground)"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      )}
    </svg>
  );
}
