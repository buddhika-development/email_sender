import { Icon, type IconName } from "@/components/icon";
import { Alert, Logo, primaryButton } from "@/components/ui";

const ERRORS: Record<string, string> = {
  not_configured: "Google sign-in is not set up on the server yet.",
  invalid_state: "The sign-in expired. Please try again.",
  access_denied: "Sign-in was cancelled.",
  missing_permissions: "Please allow both Gmail permissions to use the app.",
  failed: "Sign-in failed. Please try again.",
};

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: "mail", text: "Your Gmail inbox, clean and searchable" },
  { icon: "sparkles", text: "AI drafts in a professional, friendly or short tone" },
  { icon: "check", text: "Nothing is sent until you confirm it" },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? (ERRORS[error] ?? ERRORS.failed) : null;

  return (
    <main className="grid flex-1 lg:grid-cols-2">
      <section className="hidden flex-col justify-center gap-6 bg-primary p-20 text-white lg:flex">
        <h2 className="max-w-lg text-3xl leading-tight font-semibold">
          Reply to email in minutes, not hours.
        </h2>
        <p className="max-w-md text-sm leading-6 opacity-90">
          Read your Gmail, tell the AI what you want to say, then review and send.
        </p>
        <ul className="flex flex-col gap-4">
          {FEATURES.map((feature) => (
            <li key={feature.icon} className="flex items-center gap-3 text-sm font-medium">
              <span className="flex size-9 items-center justify-center rounded-lg bg-white/15">
                <Icon name={feature.icon} className="size-4.5" />
              </span>
              {feature.text}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center sm:rounded-2xl sm:border sm:border-line sm:bg-surface sm:p-10">
          <Logo />
          <h1 className="text-xl font-semibold">Welcome back</h1>
          <p className="text-sm leading-6 text-muted">
            Sign in with the Google account whose mail you want to work with.
          </p>
          {message && (
            <div className="w-full text-left">
              <Alert>{message}</Alert>
            </div>
          )}
          {/* A plain link on purpose: the whole page has to move to Google. */}
          <a href="/api/auth/google/login" className={`${primaryButton} h-11 w-full hover:brightness-110`}>
            <Icon name="mail" />
            Continue with Google
          </a>
          <p className="text-xs leading-5 text-muted">
            The app asks for permission to read your Gmail and send replies.
          </p>
        </div>
      </section>
    </main>
  );
}
