import { Suspense } from "react";
import { ChoosePasswordForm } from "@/components/ChoosePasswordForm";

export default function ActivateAccountPage() {
  return (
    <Suspense>
      <ChoosePasswordForm mode="invitation" />
    </Suspense>
  );
}
