import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  if (!request.cookies.has("cousp_token")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Pages publiques : connexion, mot de passe oublié, nouveau mot de passe, activation d'un compte invité.
  matcher: ["/((?!login|mot-de-passe-oublie|reinitialiser-mot-de-passe|activer-compte|api|_next|favicon.ico).*)"],
};
