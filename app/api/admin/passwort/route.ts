import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/** Leitung setzt ein neues Passwort für einen Zugang */
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon) return NextResponse.json({ error: "Supabase-Schlüssel fehlen." }, { status: 500 });
  if (!service)
    return NextResponse.json(
      { error: "In Vercel fehlt SUPABASE_SERVICE_ROLE_KEY (geheimer Schlüssel). Bitte eintragen und neu veröffentlichen." },
      { status: 500 }
    );

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  // Wer fragt? Muss "Leitung" sein.
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData?.user) return NextResponse.json({ error: "Anmeldung ungültig. Bitte neu einloggen." }, { status: 401 });
  const { data: prof } = await admin.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
  if (prof?.role !== "leitung") return NextResponse.json({ error: "Nur die Leitung darf Passwörter ändern." }, { status: 403 });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }
  const userId = String(body?.userId || "");
  const password = String(body?.password || "");
  if (!userId) return NextResponse.json({ error: "Kein Benutzer gewählt." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Das Passwort muss mindestens 8 Zeichen haben." }, { status: 400 });

  const { data: target } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (!target) return NextResponse.json({ error: "Benutzer nicht gefunden." }, { status: 404 });

  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
