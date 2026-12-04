import { NextRequest, NextResponse } from "next/server";
import { API_URL, clientIpHeaders } from "@/lib/session";

/** Formulaires publics : mot de passe oublié, nouveau mot de passe, activation d'un compte invité. */
const TARGETS: Record<string, string> = {
  forgot: "auth/forgot-password",
  reset: "auth/reset-password",
  invitation: "auth/accept-invitation",
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const target = TARGETS[(await params).action];
  if (!target) return NextResponse.json({ success: false, message: "Not found" }, { status: 404 });

  const upstream = await fetch(`${API_URL}/${target}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "Accept-Language": request.headers.get("accept-language") ?? "fr",
      ...clientIpHeaders(request),
    },
    body: JSON.stringify(await request.json()),
  });

  return NextResponse.json(await upstream.json().catch(() => ({})), { status: upstream.status });
}
