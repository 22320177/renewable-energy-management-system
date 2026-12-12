/*
 * Prints the password hash used by the Sunfield login.
 *
 * Use this when you add a real user directly in the Supabase dashboard:
 * paste the output into public.users.password_hash.
 *
 * Usage:
 *   node scripts/hash-password.mjs "your-password"
 *
 * The algorithm matches SEED.demoHash() in js/seed.js. It is a demo checksum,
 * not real password hashing. It exists only so the course project never stores
 * plain-text passwords in the users table.
 */
const password = process.argv.slice(2).join(' ');

if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "your-password"');
  process.exit(1);
}

function demoHash(value) {
  let h = 0x811c9dc5;
  const text = 'sunfield:' + String(value);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 'rms1$' + (h >>> 0).toString(16).padStart(8, '0');
}

console.log(demoHash(password));
