// test_env.js - Test environment variable loading
require('dotenv').config();

console.log('=== Environment Variables Test ===');
console.log('SUPABASE_URL:', process.env.SUPABASE_URL ? '✅ Set' : '❌ Not set');
console.log('SUPABASE_ANON_KEY:', process.env.SUPABASE_ANON_KEY ? '✅ Set' : '❌ Not set');
console.log('SUPABASE_SERVICE_ROLE_KEY:', process.env.SUPABASE_SERVICE_ROLE_KEY ? '✅ Set' : '❌ Not set');
console.log('ENABLE_SUPABASE_LOGGING:', process.env.ENABLE_SUPABASE_LOGGING);
console.log('DISCORD_TOKEN:', process.env.DISCORD_TOKEN ? '✅ Set' : '❌ Not set');
console.log('CLIENT_ID:', process.env.CLIENT_ID ? '✅ Set' : '❌ Not set');

console.log('\n=== First few characters of Supabase URL ===');
if (process.env.SUPABASE_URL) {
    console.log('SUPABASE_URL starts with:', process.env.SUPABASE_URL.substring(0, 20) + '...');
} else {
    console.log('SUPABASE_URL is undefined');
}
