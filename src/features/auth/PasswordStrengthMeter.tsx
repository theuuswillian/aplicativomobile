import { assessPasswordStrength } from "../../lib/password-strength";

type PasswordStrengthMeterProps = {
  password: string;
};

/** Medidor de força da senha, exibido durante o cadastro. */
export function PasswordStrengthMeter(props: PasswordStrengthMeterProps) {
  const { password } = props;
  if (password.length === 0) return null;
  const { score, label, hint } = assessPasswordStrength(password);
  return (
    <div className="password-strength" aria-live="polite">
      <div
        className="password-strength-bar"
        data-score={score}
        role="meter"
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-label={`Força da senha: ${label}`}
      >
        {[0, 1, 2, 3].map((index) => (
          <span key={index} data-filled={index < score ? "true" : "false"} />
        ))}
      </div>
      <p>
        <strong>{label}</strong> — {hint}
      </p>
    </div>
  );
}
