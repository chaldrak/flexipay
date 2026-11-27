/** Logo FlexiPay : trois couches empilées (les échéances). Propre à FlexiPay. */
export function Logo({ taille = 32 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 64 64" role="img" aria-label="FlexiPay">
      <rect width="64" height="64" rx="16" fill="#461168" />
      <path d="M32 12 52 22 32 32 12 22Z" fill="#FF8D5D" />
      <path
        d="M12 30 32 40 52 30"
        fill="none"
        stroke="#FF5C16"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M12 38 32 48 52 38"
        fill="none"
        stroke="#E1A9FF"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
