import { SignInPage } from "@/features/auth/pages/sign-in";
import { getText } from "@/i18n/get-text";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getText("auth.signIn");

  return {
    robots: { follow: false, index: false },
    title: t("title"),
  };
}

export default SignInPage;
