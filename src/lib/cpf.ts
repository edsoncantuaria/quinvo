/** Mantém só os dígitos. */
export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

function checkDigit(digits: number[], weightStart: number): number {
  const sum = digits.reduce((total, digit, i) => total + digit * (weightStart - i), 0);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

/** CPF válido: 11 dígitos, não repetidos, com os dois dígitos verificadores corretos. */
export function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value).split('').map(Number);
  if (digits.length !== 11 || new Set(digits).size === 1) return false;
  return (
    checkDigit(digits.slice(0, 9), 10) === digits[9] &&
    checkDigit(digits.slice(0, 10), 11) === digits[10]
  );
}
