import Link from "next/link";
import { Monogram } from "@/components/brand/Logo";
import { buttonClass } from "@/components/ui/Button";
import { mainNav } from "@/lib/navigation";

/**
 * Addresses that match no page at all. Kept deliberately light: Next.js includes this page in every page as a
 * ready-made fallback, so wrapping it in the storefront (which carries the whole catalogue) made every admin
 * and shop page about 360 KB heavier. Missing pieces and categories inside the shop use (store)/not-found.tsx,
 * which is shown within the shop's full header and footer.
 */
export default function NotFound() {
  return (
    <>
      <header className="border-b border-line">
        <nav className="container-luxe flex h-16 items-center justify-between gap-6" aria-label="Main">
          <Link href="/" className="font-display text-lg tracking-[0.26em]" aria-label="LA Luxury Gold — home">
            LA LUXURY GOLD
          </Link>
          <ul className="hidden gap-7 text-[0.68rem] font-semibold uppercase tracking-[0.18em] md:flex">
            {mainNav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-champagne">{n.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className="container-luxe flex min-h-[70vh] flex-1 flex-col items-center justify-center py-24 text-center">
        <Monogram className="h-20 w-auto" />
        <p className="eyebrow mt-10 text-champagne">Error 404</p>
        <h1 className="display mt-5 text-5xl uppercase md:text-7xl">
          This page has <span className="script">moved on</span>
        </h1>
        <p className="mt-6 max-w-md text-[0.98rem] leading-relaxed text-stone">The page you are looking for doesn&rsquo;t exist or is no longer available.</p>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link href="/" className={buttonClass("solid", "lg")}>Return home</Link>
          <Link href="/shop" className={buttonClass("outline", "lg")}>Shop the collection</Link>
        </div>
      </main>
    </>
  );
}
