export interface SeedAccount {
  email: string;
  name: string;
  role: string;
}

export const DEMO_ACCOUNTS: SeedAccount[] = [
  { email: "student@campus.test", name: "Demo Student", role: "student" },
  { email: "staff@campus.test", name: "Canteen Staff", role: "staff" },
];

export async function runSeed(): Promise<void> {
  // Extended by the Data/Infra agent once schema models are finalized.
  console.log(`[seed] loaded ${DEMO_ACCOUNTS.length} E0 demo accounts`);
}

runSeed().catch((err) => {
  console.error(err);
  process.exit(1);
});
