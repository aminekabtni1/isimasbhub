const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error("Supabase environment variables are missing.");
}

const response = await fetch(`${url}/auth/v1/settings`, {
  headers: {
    apikey: publishableKey,
  },
});

if (!response.ok) {
  throw new Error(
    `Supabase API returned ${response.status} ${response.statusText}.`,
  );
}

console.log(`Supabase connection verified (${response.status} ${response.statusText}).`);
