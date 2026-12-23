/*
 * Prints the salted SHA-256 password hash used by the Sunfield login.
 *
 * Use this when you add a real user directly in the Supabase dashboard:
 * paste the output into public.users.password_hash.
 *
 * Usage:
 *   node scripts/hash-password.mjs "your-password"
 *
 * The algorithm matches Auth.createPasswordHash() in js/auth.js: a random
 * 16-byte salt, SHA-256 of salt + password, stored as sha256$<salt>$<hex>.
 * It is a course-demo scheme, not a slow production password KDF.
 */
const password = process.argv.slice(2).join(' ');

if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "your-password"');
  process.exit(1);
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
const data = new TextEncoder().encode(salt + password);
const digest = await crypto.subtle.digest('SHA-256', data);
console.log('sha256$' + salt + '$' + toHex(new Uint8Array(digest)));
