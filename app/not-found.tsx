import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <h1 className="text-2xl font-extrabold text-vw">Seite nicht gefunden</h1>
      <Link href="/" className="btn btn-primary mt-6">
        Zur Startseite
      </Link>
    </main>
  );
}
