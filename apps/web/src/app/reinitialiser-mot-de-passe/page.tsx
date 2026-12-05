import { Suspense } from "react";
import { ChoosePasswordForm } from "@/components/ChoosePasswordForm";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ChoosePasswordForm mode="reset" />
    </Suspense>
  );
}
