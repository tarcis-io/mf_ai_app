import Image from "next/image";
import { unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { LINK_SURFACE } from "@/components/ui/button-styles";
import Card from "@/components/ui/card";
import InfoRow from "@/components/ui/info-row";
import LoggedInTemplate from "@/components/shell/logged-in-template";
import {
  APP_DESCRIPTION,
  APP_NAME,
  APP_URL,
  APP_VERSION,
  DEVELOPER,
  REPOSITORY_URLS,
} from "@/lib/app-info";
import { getServiceInfo, type ServiceInfo } from "@/lib/mf-ai-service";

/** The "Developed by" contact — a name and an email (the email shown as a link). */
type Developer = { name: string; email: string };

export default function About() {
  return (
    <LoggedInTemplate title="About">
      {/* Four stacked cards: the app's identity, then three component cards
          sharing one layout — the app package, and the two backend components
          (mf_ai_service and the mf_ai_engine it wraps). */}
      <div className="flex flex-col gap-6">
        {/* The app's identity — just name and website. The package details (and
            everything else) are the "App" card below. */}
        <Card id="about-application" title="Application" icon={<LogoIcon />}>
          <dl className="flex flex-col gap-3 text-sm">
            <InfoRow label="Name">
              <Value value={APP_NAME} />
            </InfoRow>
            <InfoRow label="Website">
              <ExternalLink href={APP_URL}>
                {APP_URL.replace(/^https?:\/\//, "")}
              </ExternalLink>
            </InfoRow>
          </dl>
        </Card>

        {/* The app package itself — all from package.json (via app-info): version,
            description, and the developer (its `author`, shown "name - email"
            with the email linked). No runtime fetch, so it renders with the
            static shell. */}
        <ComponentCard
          id="about-app"
          title="App"
          name={`${APP_NAME} App`}
          version={APP_VERSION}
          developedBy={DEVELOPER}
          description={APP_DESCRIPTION}
          repoUrl={REPOSITORY_URLS.mf_ai_app}
        />

        {/* The two backend components, from one mf_ai_service /version fetch
            (per-request, uncached), streamed behind a single Suspense boundary
            to keep the page prerenderable under PPR. */}
        <Suspense fallback={<ServiceCardsFallback />}>
          <ServiceCards />
        </Suspense>
      </div>
    </LoggedInTemplate>
  );
}

/**
 * The mf_ai_service and mf_ai_engine cards, fed by one `GET /version` call
 * (server-side, so `MF_AI_SERVICE_URL` stays off the browser). The version, the
 * service's description, and the developer (`author`: name + email) come from
 * that response; the engine has no description in /version, so that row renders
 * "unknown". Name and repository are the known component identity + app-info
 * link. On a failed fetch the /version-sourced values degrade to "unknown"
 * rather than throwing, so a backend hiccup degrades just these two cards.
 * Exported for unit testing.
 */
export async function ServiceCards() {
  // Only the fetch is in the try/catch; the JSX is built afterwards. A try/catch
  // can't catch a child's render-time errors (react-hooks/error-boundaries), and
  // the fetch is the only thing that throws. On failure `info` stays null → every
  // /version-sourced value renders "unknown".
  let info: ServiceInfo | null = null;
  try {
    info = await getServiceInfo();
  } catch (error) {
    // Re-throw Next's control-flow errors first: under PPR a still-in-flight
    // `fetch()` is rejected with an internal signal when the prerender completes
    // (`HANGING_PROMISE_REJECTION`), and this try/catch would otherwise swallow
    // it (mislabelling + an unhandled rejection logged in prod). A real failure
    // falls through to the null-`info` fallback below.
    unstable_rethrow(error);
    console.error("About: failed to load mf_ai_service version", error);
  }

  return (
    <>
      <ComponentCard
        id="about-mf-ai-service"
        title="Service"
        name="mf_ai_service"
        version={info?.version ?? null}
        developedBy={info?.author ?? null}
        description={info?.description ?? null}
        repoUrl={REPOSITORY_URLS.mf_ai_service}
      />
      <ComponentCard
        id="about-mf-ai-engine"
        title="Engine"
        name="mf_ai_engine"
        version={info?.engine_version ?? null}
        // The engine shares the service's author; /version has no engine description.
        developedBy={info?.author ?? null}
        description={null}
        repoUrl={REPOSITORY_URLS.mf_ai_engine}
      />
    </>
  );
}

/** Placeholder: the two component cards with skeletons where the /version values will stream in. */
function ServiceCardsFallback() {
  return (
    <>
      <ComponentCard
        id="about-mf-ai-service"
        title="Service"
        name="mf_ai_service"
        version={null}
        developedBy={null}
        description={null}
        repoUrl={REPOSITORY_URLS.mf_ai_service}
        loading
      />
      <ComponentCard
        id="about-mf-ai-engine"
        title="Engine"
        name="mf_ai_engine"
        version={null}
        developedBy={null}
        description={null}
        repoUrl={REPOSITORY_URLS.mf_ai_engine}
        loading
      />
    </>
  );
}

/**
 * The shared component card (App / Service / Engine): one layout for the five
 * rows — Name, Version, Developed by, Description, Repository. A value that isn't
 * supplied renders {@link Unknown} ("unknown"), so a field a data source doesn't
 * carry shows as a visible gap rather than being dropped. `loading` shows a
 * {@link Skeleton} for the values that stream in from `/version` (version,
 * developer, description). The developer renders as "name - email" with the email
 * a `mailto:` link.
 */
function ComponentCard({
  id,
  title,
  name,
  version,
  developedBy,
  description,
  repoUrl,
  loading = false,
}: {
  id: string;
  title: string;
  name: string | null;
  version: string | null;
  developedBy: Developer | null;
  description: string | null;
  repoUrl: string | null;
  loading?: boolean;
}) {
  return (
    <Card id={id} title={title} icon={<ServerIcon />}>
      <dl className="flex flex-col gap-3 text-sm">
        <InfoRow label="Name">
          <Value value={name} />
        </InfoRow>
        <InfoRow label="Version">
          {loading ? (
            <Skeleton />
          ) : version ? (
            <Version value={version} />
          ) : (
            <Unknown />
          )}
        </InfoRow>
        <InfoRow label="Developed by">
          {loading ? (
            <Skeleton />
          ) : developedBy ? (
            <DevelopedBy developer={developedBy} />
          ) : (
            <Unknown />
          )}
        </InfoRow>
        <InfoRow label="Description">
          {loading ? <Skeleton /> : <Value value={description} />}
        </InfoRow>
        <InfoRow label="Repository">
          {repoUrl ? <RepoLink url={repoUrl} /> : <Unknown />}
        </InfoRow>
      </dl>
    </Card>
  );
}

/** A plain value in the standard style, or {@link Unknown} when absent/empty. */
function Value({ value }: { value: string | null }) {
  return value ? (
    <span className="font-medium text-foreground/80">{value}</span>
  ) : (
    <Unknown />
  );
}

/** The developer contact: "name - email", with the email as a `mailto:` link. */
function DevelopedBy({ developer }: { developer: Developer }) {
  return (
    <span className="font-medium text-foreground/80">
      {developer.name} - <MailLink email={developer.email} />
    </span>
  );
}

/** An email as a `mailto:` link, in the app's standard link styling. */
function MailLink({ email }: { email: string }) {
  return (
    <a
      href={`mailto:${email}`}
      className={`outline-none focus-visible:ring-2 focus-visible:ring-primary ${LINK_SURFACE}`}
    >
      {email}
    </a>
  );
}

/** Shown for a field no data source provides. */
function Unknown() {
  return <span className="text-foreground/40">unknown</span>;
}

/** A pulsing placeholder for a value still streaming in behind Suspense. */
function Skeleton() {
  return (
    <span
      className="inline-block h-4 w-10 animate-pulse rounded-full bg-foreground/[.06] align-middle"
      aria-hidden="true"
    />
  );
}

/** An external link, opening in a new tab with the app's standard link styling. */
function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`font-medium text-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-primary ${LINK_SURFACE}`}
    >
      {children}
    </a>
  );
}

/** A repository link showing the "owner/repo" slug, derived from the GitHub URL. */
function RepoLink({ url }: { url: string }) {
  return <ExternalLink href={url}>{url.replace(/^https?:\/\/github\.com\//, "")}</ExternalLink>;
}

/** A version value, e.g. `v0.1.0`. */
function Version({ value }: { value: string }) {
  return (
    <span className="font-medium tabular-nums text-foreground/80">
      v{value}
    </span>
  );
}

/** The app's brand mark as the Application card's title icon. */
function LogoIcon() {
  return (
    <Image
      src="/logo.svg"
      alt=""
      aria-hidden="true"
      width={16}
      height={16}
      className="h-4 w-4 rounded-[3px]"
    />
  );
}

/** Stacked-servers glyph for the component cards (App / Service / Engine). */
function ServerIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <rect x="3" y="4" width="18" height="7" rx="1.5" />
      <rect x="3" y="13" width="18" height="7" rx="1.5" />
      <path d="M7 7.5h.01" />
      <path d="M7 16.5h.01" />
    </svg>
  );
}
