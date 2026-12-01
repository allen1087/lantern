const COMMON = new Set([
  'password',
  'password1',
  'password123',
  '1234567890',
  '12345678',
  '123456789',
  'qwertyuiop',
  'qwerty123',
  'letmein123',
  'welcome123',
  'iloveyou',
  'admin123',
  'administrator',
  'philosophy',
  'lantern123',
  'msuiit123',
  'changeme',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'dragon123',
  'monkey123',
  'abc123456',
]);

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  hints: string[];
}

export function passwordStrength(password: string): PasswordStrength {
  const hints: string[] = [];
  let score = 0;

  if (password.length >= 10) score += 1;
  else hints.push('Use at least 10 characters.');
  if (password.length >= 14) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  else hints.push('Mix upper and lower case letters.');
  if (/\d/.test(password)) score += 1;
  else hints.push('Add a number.');
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  else hints.push('Add a symbol.');

  if (COMMON.has(password.toLowerCase())) {
    score = 0;
    hints.unshift('This password is too common.');
  }

  const capped = Math.min(4, score) as PasswordStrength['score'];
  const label = (['Very weak', 'Weak', 'Fair', 'Good', 'Strong'] as const)[capped];
  return { score: capped, label, hints };
}

export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10) return 'Use at least 10 characters.';
  if (password !== confirm) return 'The passwords do not match.';
  if (COMMON.has(password.toLowerCase())) return 'That password is too common. Choose something less predictable.';
  return null;
}
